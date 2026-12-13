const { Subject, Exam } = require('../models')

class SubjectController {
    static async readSubject(req, res, next) {
        try {
            const subjects = await Subject.findAll({
                order: [['name', 'ASC']],
                attributes: {
                    exclude: ['createdAt', 'updatedAt']
                }
            })

            res.status(200).json({
                message: 'Success read subjects',
                subjects
            })
        } catch (err) {
            next(err)
        }
    }

    static async createSubject(req, res, next) {
        try {
            const { name } = req.body

            const subject = await Subject.create({ name })

            delete subject.dataValues.createdAt
            delete subject.dataValues.updatedAt

            res.status(201).json({
                message: 'Success create new subject',
                subject
            })
        } catch (err) {
            next(err)
        }
    }

    static async updateSubject(req, res, next) {
        try {
            const { id } = req.params
            const { name } = req.body

            const subject = await Subject.findByPk(id)

            if (!subject) {
                throw { name: "NotFound" }
            }

            await subject.update({ name })

            delete subject.dataValues.createdAt
            delete subject.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit subject with id ${id}`,
                subject
            })
        } catch (err) {
            next(err)
        }
    }

    static async deleteSubject(req, res, next) {
        try {
            const { id } = req.params

            const subject = await Subject.findByPk(id)

            if (!subject) {
                throw { name: "NotFound" }
            }

            const totalExams = await Exam.count({ where: { subjectId: id } })

            if (totalExams > 0) {
                throw { name: "BadRequest", message: 'Subject still has exams' }
            }

            await subject.destroy()

            res.status(200).json({
                message: `Success delete subject with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = SubjectController
