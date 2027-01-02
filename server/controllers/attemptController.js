const { Exam, Class, User, Question, Attempt, Answer, Violation } = require('../models')
const { getDeadline, finishAttempt, finishExpiredAttempts } = require('../services/scoreService')
const { emitAttemptUpdate } = require('../utils/socket')
const { exportResults } = require('../services/excelService')

// ambil attempt + cek Guru pemilik ujian (Admin boleh semua)
const findAttemptForTeacher = async (id, loginInfo) => {
    const attempt = await Attempt.findByPk(id, { include: Exam })

    if (!attempt) {
        throw { name: "NotFound" }
    }

    if (loginInfo.role !== 'Admin' && attempt.Exam.teacherId !== loginInfo.userId) {
        throw { name: "Forbidden" }
    }

    return attempt
}

class AttemptController {
    static async readMonitor(req, res, next) {
        try {
            const { id } = req.params

            const exam = await Exam.findByPk(id, {
                attributes: ['id', 'title', 'duration', 'startTime', 'endTime', 'maxViolation'],
                include: { model: Class, attributes: ['id', 'name'], through: { attributes: [] } }
            })

            const attempts = await Attempt.findAll({ where: { examId: id } })
            await finishExpiredAttempts(attempts, exam)

            // semua siswa di kelas peserta, termasuk yang belum mulai
            const students = await User.findAll({
                where: { role: 'Siswa', classId: exam.Classes.map((el) => el.id) },
                attributes: ['id', 'name', 'username'],
                include: { model: Class, attributes: ['id', 'name'] },
                order: [[Class, 'name', 'ASC'], ['name', 'ASC']]
            })

            const summary = { notStarted: 0, ongoing: 0, locked: 0, finished: 0 }

            const result = students.map((student) => {
                const attempt = attempts.find((el) => el.studentId === student.id)

                if (attempt) {
                    summary[attempt.status]++
                } else {
                    summary.notStarted++
                }

                return {
                    id: student.id,
                    name: student.name,
                    username: student.username,
                    Class: student.Class,
                    attempt: attempt ? {
                        id: attempt.id,
                        status: attempt.status,
                        violationCount: attempt.violationCount,
                        startedAt: attempt.startedAt,
                        finishedAt: attempt.finishedAt,
                        deadline: getDeadline(attempt, exam)
                    } : null
                }
            })

            res.status(200).json({
                message: `Success read monitor for exam with id ${id}`,
                exam,
                summary,
                students: result
            })
        } catch (err) {
            next(err)
        }
    }

    static async readResult(req, res, next) {
        try {
            const { id } = req.params

            const exam = await Exam.findByPk(id, {
                attributes: ['id', 'title', 'duration', 'startTime', 'endTime']
            })

            const attempts = await Attempt.findAll({
                where: { examId: id },
                include: {
                    model: User,
                    as: 'Student',
                    attributes: ['id', 'name', 'username'],
                    include: { model: Class, attributes: ['id', 'name'] }
                },
                order: [[{ model: User, as: 'Student' }, 'name', 'ASC']]
            })

            await finishExpiredAttempts(attempts, exam)

            // jawaban essay yang belum dinilai guru
            const pendingEssays = await Answer.findAll({
                where: { attemptId: attempts.map((el) => el.id), score: null },
                attributes: ['attemptId'],
                include: { model: Question, where: { type: 'essay' }, attributes: [] }
            })

            const results = attempts.map((el) => ({
                id: el.id,
                Student: el.Student,
                status: el.status,
                score: el.score,
                violationCount: el.violationCount,
                startedAt: el.startedAt,
                finishedAt: el.finishedAt,
                pendingEssay: pendingEssays.filter((answer) => answer.attemptId === el.id).length
            }))

            const scores = results.filter((el) => el.status === 'finished').map((el) => el.score)
            const summary = {
                totalFinished: scores.length,
                average: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : 0,
                highest: scores.length ? Math.max(...scores) : 0,
                lowest: scores.length ? Math.min(...scores) : 0
            }

            res.status(200).json({
                message: `Success read results for exam with id ${id}`,
                exam,
                summary,
                results
            })
        } catch (err) {
            next(err)
        }
    }

    // download nilai semua siswa peserta (termasuk yang belum mulai)
    static async exportResult(req, res, next) {
        try {
            const { id } = req.params

            const exam = await Exam.findByPk(id, {
                include: { model: Class, attributes: ['id'], through: { attributes: [] } }
            })

            const attempts = await Attempt.findAll({ where: { examId: id } })
            await finishExpiredAttempts(attempts, exam)

            const students = await User.findAll({
                where: { role: 'Siswa', classId: exam.Classes.map((el) => el.id) },
                attributes: ['id', 'name', 'username'],
                include: { model: Class, attributes: ['name'] },
                order: [[Class, 'name', 'ASC'], ['name', 'ASC']]
            })

            const pendingEssays = await Answer.findAll({
                where: { attemptId: attempts.map((el) => el.id), score: null },
                attributes: ['attemptId'],
                include: { model: Question, where: { type: 'essay' }, attributes: [] }
            })

            const rows = students.map((student) => {
                const attempt = attempts.find((el) => el.studentId === student.id)

                return {
                    username: student.username,
                    name: student.name,
                    className: student.Class ? student.Class.name : '-',
                    attempt,
                    pendingEssay: attempt ? pendingEssays.filter((el) => el.attemptId === attempt.id).length : 0
                }
            })

            const buffer = await exportResults(exam, rows)
            const fileName = `nilai-${exam.title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}.xlsx`

            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
            res.status(200).send(Buffer.from(buffer))
        } catch (err) {
            next(err)
        }
    }

    static async readAttemptById(req, res, next) {
        try {
            const { id } = req.params

            const attempt = await findAttemptForTeacher(id, req.loginInfo)
            await finishExpiredAttempts([attempt], attempt.Exam)

            const student = await User.findByPk(attempt.studentId, {
                attributes: ['id', 'name', 'username'],
                include: { model: Class, attributes: ['id', 'name'] }
            })
            const questions = await Question.findAll({ where: { examId: attempt.examId } })
            const answers = await Answer.findAll({ where: { attemptId: attempt.id } })
            const violations = await Violation.findAll({
                where: { attemptId: attempt.id },
                attributes: ['id', 'type', 'createdAt'],
                order: [['createdAt', 'ASC']]
            })

            // ditampilkan sesuai urutan yang dilihat siswa, opsi asli A-E + kunci jawaban
            const result = attempt.questionOrder.map((el, index) => {
                const question = questions.find((q) => q.id === el.questionId)
                const answer = answers.find((a) => a.questionId === el.questionId)

                return {
                    number: index + 1,
                    questionId: question.id,
                    type: question.type,
                    text: question.text,
                    imgUrl: question.imgUrl,
                    optionA: question.optionA,
                    optionB: question.optionB,
                    optionC: question.optionC,
                    optionD: question.optionD,
                    optionE: question.optionE,
                    correctAnswer: question.correctAnswer,
                    point: question.point,
                    answer: answer ? { id: answer.id, answer: answer.answer, score: answer.score } : null
                }
            })

            res.status(200).json({
                message: `Success read attempt with id ${id}`,
                attempt: {
                    id: attempt.id,
                    status: attempt.status,
                    score: attempt.score,
                    violationCount: attempt.violationCount,
                    startedAt: attempt.startedAt,
                    finishedAt: attempt.finishedAt
                },
                exam: {
                    id: attempt.Exam.id,
                    title: attempt.Exam.title
                },
                student,
                questions: result,
                violations
            })
        } catch (err) {
            next(err)
        }
    }

    static async unlockAttempt(req, res, next) {
        try {
            const { id } = req.params

            const attempt = await findAttemptForTeacher(id, req.loginInfo)

            if (attempt.status !== 'locked') {
                throw { name: "BadRequest", message: 'Attempt is not locked' }
            }

            // waktu siswa sudah habis → langsung ditutup & dinilai
            if (new Date() > getDeadline(attempt, attempt.Exam)) {
                await finishAttempt(attempt, getDeadline(attempt, attempt.Exam))

                return res.status(200).json({
                    message: 'Time is up, exam has been finished',
                    attempt: { id: attempt.id, status: attempt.status }
                })
            }

            await attempt.update({ status: 'ongoing' })
            emitAttemptUpdate(attempt)

            res.status(200).json({
                message: `Success unlock attempt with id ${id}`,
                attempt: { id: attempt.id, status: attempt.status }
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = AttemptController
