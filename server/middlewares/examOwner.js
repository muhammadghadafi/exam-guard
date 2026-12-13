const { Exam } = require('../models')

// dipakai di route /exams/:id. Admin boleh semua, Guru hanya ujian miliknya
const examOwner = async (req, res, next) => {
    try {
        const { id } = req.params
        const { userId, role } = req.loginInfo

        const exam = await Exam.findByPk(id)

        if (!exam) {
            throw { name: "NotFound" }
        }

        if (role !== 'Admin' && exam.teacherId !== userId) {
            throw { name: "Forbidden" }
        }

        next()
    } catch (err) {
        next(err)
    }
}

module.exports = examOwner
