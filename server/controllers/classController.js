const { Class, User } = require('../models')

class ClassController {
    static async readClass(req, res, next) {
        try {
            const classes = await Class.findAll({
                order: [['name', 'ASC']],
                attributes: {
                    exclude: ['createdAt', 'updatedAt']
                }
            })

            res.status(200).json({
                message: 'Success read classes',
                classes
            })
        } catch (err) {
            next(err)
        }
    }

    static async createClass(req, res, next) {
        try {
            const { name } = req.body

            const newClass = await Class.create({ name })

            delete newClass.dataValues.createdAt
            delete newClass.dataValues.updatedAt

            res.status(201).json({
                message: 'Success create new class',
                class: newClass
            })
        } catch (err) {
            next(err)
        }
    }

    static async updateClass(req, res, next) {
        try {
            const { id } = req.params
            const { name } = req.body

            const foundClass = await Class.findByPk(id)

            if (!foundClass) {
                throw { name: "NotFound" }
            }

            await foundClass.update({ name })

            delete foundClass.dataValues.createdAt
            delete foundClass.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit class with id ${id}`,
                class: foundClass
            })
        } catch (err) {
            next(err)
        }
    }

    static async deleteClass(req, res, next) {
        try {
            const { id } = req.params

            const foundClass = await Class.findByPk(id)

            if (!foundClass) {
                throw { name: "NotFound" }
            }

            const totalStudents = await User.count({ where: { classId: id } })

            if (totalStudents > 0) {
                throw { name: "BadRequest", message: 'Class still has students' }
            }

            await foundClass.destroy()

            res.status(200).json({
                message: `Success delete class with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = ClassController
