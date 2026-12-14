const { Op } = require('sequelize')
const { sequelize, Exam, ExamClass, Class, Subject, User, Question, Attempt } = require('../models')
const { getPagination } = require('../helpers/pagination')
const { generateToken, isTokenExpired, tokenDuration } = require('../helpers/examToken')

// cek classIds dari body: wajib array, tidak kosong, dan semua kelasnya ada
const checkClassIds = async (classIds) => {
    if (!Array.isArray(classIds) || classIds.length === 0) {
        throw { name: "BadRequest", message: 'Please choose at least one class' }
    }

    const uniqueClassIds = [...new Set(classIds.map(Number))]

    if (uniqueClassIds.some((el) => !Number.isInteger(el))) {
        throw { name: "BadRequest", message: 'Invalid class' }
    }

    const totalClasses = await Class.count({ where: { id: uniqueClassIds } })

    if (totalClasses !== uniqueClassIds.length) {
        throw { name: "BadRequest", message: 'Invalid class' }
    }

    return uniqueClassIds
}

const examInclude = [
    { model: Subject, attributes: ['id', 'name'] },
    { model: User, as: 'Teacher', attributes: ['id', 'name'] },
    { model: Class, attributes: ['id', 'name'], through: { attributes: [] } }
]

class ExamController {
    static async readExam(req, res, next) {
        try {
            const { userId, role } = req.loginInfo
            const { search, subjectId } = req.query
            const { limit, offset, currentPage } = getPagination(req.query)

            const where = {}

            // Guru hanya melihat ujian miliknya
            if (role === 'Guru') {
                where.teacherId = userId
            }

            if (search) {
                where.title = { [Op.iLike]: `%${search}%` }
            }

            if (subjectId) {
                where.subjectId = subjectId
            }

            const { count, rows } = await Exam.findAndCountAll({
                where,
                limit,
                offset,
                distinct: true,
                order: [['startTime', 'DESC']],
                attributes: {
                    exclude: ['token', 'tokenUpdatedAt', 'createdAt', 'updatedAt']
                },
                include: examInclude
            })

            res.status(200).json({
                message: 'Success read exams',
                exams: rows,
                totalExams: count,
                totalPages: Math.ceil(count / limit),
                currentPage
            })
        } catch (err) {
            next(err)
        }
    }

    static async readExamById(req, res, next) {
        try {
            const { id } = req.params
            const exam = await Exam.findByPk(id, {
                attributes: {
                    exclude: ['token', 'tokenUpdatedAt', 'createdAt', 'updatedAt']
                },
                include: examInclude
            })

            const totalQuestions = await Question.count({ where: { examId: id } })

            res.status(200).json({
                message: `Success read exam with id ${id}`,
                exam,
                totalQuestions
            })
        } catch (err) {
            next(err)
        }
    }

    static async createExam(req, res, next) {
        try {
            const { userId } = req.loginInfo
            const { title, subjectId, duration, startTime, endTime, maxViolation, isShuffle, classIds } = req.body

            const uniqueClassIds = await checkClassIds(classIds)

            const exam = await sequelize.transaction(async (t) => {
                const newExam = await Exam.create({
                    title,
                    subjectId,
                    teacherId: userId,
                    duration,
                    startTime,
                    endTime,
                    maxViolation,
                    isShuffle
                }, { transaction: t })

                await ExamClass.bulkCreate(
                    uniqueClassIds.map((classId) => ({ examId: newExam.id, classId })),
                    { transaction: t }
                )

                return newExam
            })

            delete exam.dataValues.token
            delete exam.dataValues.tokenUpdatedAt
            delete exam.dataValues.createdAt
            delete exam.dataValues.updatedAt

            res.status(201).json({
                message: 'Success create new exam',
                exam: { ...exam.dataValues, classIds: uniqueClassIds }
            })
        } catch (err) {
            next(err)
        }
    }

    static async updateExam(req, res, next) {
        try {
            const { id } = req.params
            const { title, subjectId, duration, startTime, endTime, maxViolation, isShuffle, classIds } = req.body

            const uniqueClassIds = await checkClassIds(classIds)
            const exam = await Exam.findByPk(id)

            await sequelize.transaction(async (t) => {
                await exam.update({
                    title,
                    subjectId,
                    duration,
                    startTime,
                    endTime,
                    maxViolation,
                    isShuffle
                }, { transaction: t })

                await ExamClass.destroy({ where: { examId: id }, transaction: t })
                await ExamClass.bulkCreate(
                    uniqueClassIds.map((classId) => ({ examId: exam.id, classId })),
                    { transaction: t }
                )
            })

            delete exam.dataValues.token
            delete exam.dataValues.tokenUpdatedAt
            delete exam.dataValues.createdAt
            delete exam.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit exam with id ${id}`,
                exam: { ...exam.dataValues, classIds: uniqueClassIds }
            })
        } catch (err) {
            next(err)
        }
    }

    static async deleteExam(req, res, next) {
        try {
            const { id } = req.params

            const totalAttempts = await Attempt.count({ where: { examId: id } })

            // supaya nilai siswa tidak ikut terhapus
            if (totalAttempts > 0) {
                throw { name: "BadRequest", message: 'Exam already has attempts' }
            }

            await Exam.destroy({ where: { id } })

            res.status(200).json({
                message: `Success delete exam with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }

    static async readExamToken(req, res, next) {
        try {
            const { id } = req.params
            const exam = await Exam.findByPk(id)

            // token dibuat ulang otomatis kalau sudah lewat 15 menit
            if (isTokenExpired(exam)) {
                await exam.update({
                    token: generateToken(),
                    tokenUpdatedAt: new Date()
                })
            }

            res.status(200).json({
                message: `Success read token for exam with id ${id}`,
                token: exam.token,
                expiredAt: new Date(new Date(exam.tokenUpdatedAt).getTime() + tokenDuration)
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = ExamController
