const fs = require('fs')
const path = require('path')
const { Question, Exam, Attempt } = require('../models')

// hapus file gambar di folder uploads (dipakai saat gagal simpan / ganti gambar / hapus soal)
const removeImage = (imgUrl) => {
    if (imgUrl) {
        fs.rmSync(path.join(__dirname, '..', imgUrl), { force: true })
    }
}

// soal tidak boleh diubah kalau sudah ada siswa yang mulai mengerjakan
const checkNoAttempts = async (examId) => {
    const totalAttempts = await Attempt.count({ where: { examId } })

    if (totalAttempts > 0) {
        throw { name: "BadRequest", message: 'Exam already has attempts, questions cannot be changed' }
    }
}

class QuestionController {
    static async readQuestion(req, res, next) {
        try {
            const { id } = req.params
            const questions = await Question.findAll({
                where: { examId: id },
                order: [['id', 'ASC']],
                attributes: {
                    exclude: ['createdAt', 'updatedAt']
                }
            })

            res.status(200).json({
                message: `Success read questions for exam with id ${id}`,
                questions
            })
        } catch (err) {
            next(err)
        }
    }

    static async createQuestion(req, res, next) {
        const imgUrl = req.file ? `/uploads/${req.file.filename}` : null

        try {
            const { id } = req.params
            const { type, text, optionA, optionB, optionC, optionD, optionE, correctAnswer, point } = req.body

            await checkNoAttempts(id)

            const isEssay = type === 'essay'

            const question = await Question.create({
                examId: id,
                type,
                text,
                imgUrl,
                optionA: isEssay ? null : optionA,
                optionB: isEssay ? null : optionB,
                optionC: isEssay ? null : optionC,
                optionD: isEssay ? null : optionD,
                optionE: isEssay ? null : optionE || null,
                correctAnswer: isEssay ? null : correctAnswer,
                point
            })

            delete question.dataValues.createdAt
            delete question.dataValues.updatedAt

            res.status(201).json({
                message: 'Success create new question',
                question
            })
        } catch (err) {
            removeImage(imgUrl)
            next(err)
        }
    }

    static async updateQuestion(req, res, next) {
        const newImgUrl = req.file ? `/uploads/${req.file.filename}` : null

        try {
            const { id } = req.params
            const { userId, role } = req.loginInfo
            const { type, text, optionA, optionB, optionC, optionD, optionE, correctAnswer, point } = req.body

            const question = await Question.findByPk(id, { include: Exam })

            if (!question) {
                throw { name: "NotFound" }
            }

            if (role !== 'Admin' && question.Exam.teacherId !== userId) {
                throw { name: "Forbidden" }
            }

            await checkNoAttempts(question.examId)

            const oldImgUrl = question.imgUrl
            const isEssay = type === 'essay'

            await question.update({
                type,
                text,
                imgUrl: newImgUrl || oldImgUrl,
                optionA: isEssay ? null : optionA,
                optionB: isEssay ? null : optionB,
                optionC: isEssay ? null : optionC,
                optionD: isEssay ? null : optionD,
                optionE: isEssay ? null : optionE || null,
                correctAnswer: isEssay ? null : correctAnswer,
                point
            })

            // gambar lama dihapus kalau diganti gambar baru
            if (newImgUrl) {
                removeImage(oldImgUrl)
            }

            delete question.dataValues.Exam
            delete question.dataValues.createdAt
            delete question.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit question with id ${id}`,
                question
            })
        } catch (err) {
            removeImage(newImgUrl)
            next(err)
        }
    }

    static async deleteQuestion(req, res, next) {
        try {
            const { id } = req.params
            const { userId, role } = req.loginInfo

            const question = await Question.findByPk(id, { include: Exam })

            if (!question) {
                throw { name: "NotFound" }
            }

            if (role !== 'Admin' && question.Exam.teacherId !== userId) {
                throw { name: "Forbidden" }
            }

            await checkNoAttempts(question.examId)

            await question.destroy()
            removeImage(question.imgUrl)

            res.status(200).json({
                message: `Success delete question with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = QuestionController
