const { sequelize, Exam, Class, Subject, User, Question, Attempt, Answer, Violation } = require('../models')
const { isTokenExpired, refreshToken } = require('../helpers/examToken')
const { shuffleArray } = require('../helpers/shuffle')
const { signToken } = require('../helpers/jwt')
const { lateTolerance, getDeadline, finishAttempt } = require('../services/scoreService')
const { emitAttemptUpdate } = require('../utils/socket')

const optionKeys = ['A', 'B', 'C', 'D', 'E']

// ambil attempt milik siswa yang login, attempt orang lain dianggap tidak ada
const findOwnAttempt = async (id, userId) => {
    const attempt = await Attempt.findOne({
        where: { id, studentId: userId },
        include: Exam
    })

    if (!attempt) {
        throw { name: "NotFound" }
    }

    return attempt
}

// attempt harus masih berjalan. Kalau waktu habis, langsung diselesaikan
const checkOngoing = async (attempt) => {
    if (attempt.status === 'locked') {
        throw { name: "Forbidden", message: 'Your exam is locked, please contact your teacher' }
    }

    if (attempt.status === 'finished') {
        throw { name: "BadRequest", message: 'You have finished this exam' }
    }

    if (new Date() > getDeadline(attempt, attempt.Exam, lateTolerance)) {
        await finishAttempt(attempt, getDeadline(attempt, attempt.Exam))
        throw { name: "BadRequest", message: 'Time is up' }
    }
}

class StudentController {
    static async readStudentExam(req, res, next) {
        try {
            const { userId, classId } = req.loginInfo

            const exams = await Exam.findAll({
                order: [['startTime', 'ASC']],
                attributes: ['id', 'title', 'duration', 'startTime', 'endTime'],
                include: [
                    { model: Class, where: { id: classId }, attributes: [], through: { attributes: [] } },
                    { model: Subject, attributes: ['id', 'name'] },
                    { model: User, as: 'Teacher', attributes: ['id', 'name'] },
                    { model: Attempt, where: { studentId: userId }, required: false, attributes: ['id', 'status'] }
                ]
            })

            const now = new Date()
            const result = exams.map((el) => {
                let examStatus = 'open'

                if (now < el.startTime) {
                    examStatus = 'upcoming'
                }

                if (now > el.endTime) {
                    examStatus = 'closed'
                }

                return {
                    id: el.id,
                    title: el.title,
                    duration: el.duration,
                    startTime: el.startTime,
                    endTime: el.endTime,
                    Subject: el.Subject,
                    Teacher: el.Teacher,
                    examStatus,
                    attempt: el.Attempts[0] || null
                }
            })

            // versi demo: tidak ada pengawas yang membagikan token, jadi token ikut dikirim ke siswa
            if (process.env.DEMO_MODE === 'true') {
                for (const el of result.filter((exam) => exam.examStatus === 'open' && !exam.attempt)) {
                    const exam = await Exam.findByPk(el.id)
                    el.token = await refreshToken(exam)
                }
            }

            res.status(200).json({
                message: 'Success read exams',
                exams: result
            })
        } catch (err) {
            next(err)
        }
    }

    static async startExam(req, res, next) {
        try {
            const { id } = req.params
            const { userId, classId } = req.loginInfo
            const { token } = req.body

            // ujian harus untuk kelas siswa ini
            const exam = await Exam.findByPk(id, {
                include: { model: Class, where: { id: classId }, attributes: [] }
            })

            if (!exam) {
                throw { name: "NotFound" }
            }

            const now = new Date()

            if (now < exam.startTime) {
                throw { name: "BadRequest", message: 'Exam has not started yet' }
            }

            if (now > exam.endTime) {
                throw { name: "BadRequest", message: 'Exam is closed' }
            }

            if (typeof token !== 'string' || isTokenExpired(exam) || token.trim().toUpperCase() !== exam.token) {
                throw { name: "BadRequest", message: 'Invalid or expired token' }
            }

            // login diperpanjang setiap mulai ujian, supaya tidak habis di tengah ujian (misalnya siswa login kemarin)
            const access_token = signToken({ id: userId })

            // sudah pernah mulai: lanjutkan (misalnya HP mati / halaman ter-refresh)
            const existingAttempt = await Attempt.findOne({
                where: { examId: id, studentId: userId },
                include: Exam
            })

            if (existingAttempt) {
                await checkOngoing(existingAttempt)

                return res.status(200).json({
                    message: 'Success continue exam',
                    access_token,
                    attempt: {
                        id: existingAttempt.id,
                        status: existingAttempt.status,
                        startedAt: existingAttempt.startedAt
                    }
                })
            }

            const questions = await Question.findAll({
                where: { examId: id },
                order: [['id', 'ASC']]
            })

            if (questions.length === 0) {
                throw { name: "BadRequest", message: 'Exam has no questions' }
            }

            // urutan soal & opsi disimpan per siswa supaya tetap sama saat dibuka ulang
            const orderedQuestions = exam.isShuffle ? shuffleArray(questions) : questions
            const questionOrder = orderedQuestions.map((el) => {
                const options = el.type === 'pg' ? optionKeys.filter((key) => el[`option${key}`]) : []

                return {
                    questionId: el.id,
                    options: exam.isShuffle ? shuffleArray(options) : options
                }
            })

            const attempt = await Attempt.create({
                examId: id,
                studentId: userId,
                startedAt: now,
                questionOrder
            })

            emitAttemptUpdate(attempt)

            res.status(201).json({
                message: 'Success start exam',
                access_token,
                attempt: {
                    id: attempt.id,
                    status: attempt.status,
                    startedAt: attempt.startedAt
                }
            })
        } catch (err) {
            next(err)
        }
    }

    static async readAttempt(req, res, next) {
        try {
            const { id } = req.params
            const { userId } = req.loginInfo

            const attempt = await findOwnAttempt(id, userId)
            await checkOngoing(attempt)

            const questions = await Question.findAll({ where: { examId: attempt.examId } })
            const answers = await Answer.findAll({ where: { attemptId: attempt.id } })
            const subject = await Subject.findByPk(attempt.Exam.subjectId, { attributes: ['id', 'name'] })

            // kunci jawaban tidak pernah dikirim ke siswa
            const result = attempt.questionOrder.map((el, index) => {
                const question = questions.find((q) => q.id === el.questionId)
                const answer = answers.find((a) => a.questionId === el.questionId)

                return {
                    id: question.id,
                    number: index + 1,
                    type: question.type,
                    text: question.text,
                    imgUrl: question.imgUrl,
                    options: el.options.map((key) => ({ key, text: question[`option${key}`] })),
                    answer: answer ? answer.answer : null
                }
            })

            res.status(200).json({
                message: `Success read attempt with id ${id}`,
                attempt: {
                    id: attempt.id,
                    status: attempt.status,
                    startedAt: attempt.startedAt,
                    deadline: getDeadline(attempt, attempt.Exam),
                    // jam server, supaya timer di HP tetap benar walaupun jam HP salah
                    serverTime: new Date(),
                    violationCount: attempt.violationCount,
                    maxViolation: attempt.Exam.maxViolation
                },
                exam: {
                    id: attempt.Exam.id,
                    title: attempt.Exam.title,
                    Subject: subject
                },
                questions: result
            })
        } catch (err) {
            next(err)
        }
    }

    static async saveAnswer(req, res, next) {
        try {
            const { id } = req.params
            const { userId } = req.loginInfo
            const { questionId, answer } = req.body

            const attempt = await findOwnAttempt(id, userId)
            await checkOngoing(attempt)

            const orderItem = attempt.questionOrder.find((el) => el.questionId === Number(questionId))

            if (!orderItem) {
                throw { name: "BadRequest", message: 'Invalid question' }
            }

            const question = await Question.findByPk(orderItem.questionId)

            // jawaban kosong (null / '') berarti menghapus jawaban
            if (answer !== null && answer !== undefined && typeof answer !== 'string') {
                throw { name: "BadRequest", message: 'Invalid answer' }
            }

            if (question.type === 'pg' && answer && !orderItem.options.includes(answer)) {
                throw { name: "BadRequest", message: 'Invalid answer' }
            }

            if (question.type === 'essay' && answer && answer.length > 5000) {
                throw { name: "BadRequest", message: 'Answer is too long (max 5000 characters)' }
            }

            const savedAnswer = await Answer.findOne({
                where: { attemptId: attempt.id, questionId: question.id }
            })

            if (savedAnswer) {
                await savedAnswer.update({ answer: answer || null })
            } else {
                await Answer.create({ attemptId: attempt.id, questionId: question.id, answer: answer || null })
            }

            res.status(200).json({
                message: 'Success save answer',
                answer: {
                    questionId: question.id,
                    answer: answer || null
                },
                // ikut dikirim supaya timer siswa berubah kalau guru menambah waktu
                deadline: getDeadline(attempt, attempt.Exam)
            })
        } catch (err) {
            next(err)
        }
    }

    static async createViolation(req, res, next) {
        try {
            const { id } = req.params
            const { userId } = req.loginInfo
            const { type } = req.body

            const attempt = await findOwnAttempt(id, userId)
            await checkOngoing(attempt)

            // baris attempt dikunci supaya laporan yang datang bersamaan (blur + pindah tab) tetap terhitung benar
            const updatedAttempt = await sequelize.transaction(async (t) => {
                const lockedAttempt = await Attempt.findByPk(attempt.id, { lock: t.LOCK.UPDATE, transaction: t })

                if (lockedAttempt.status !== 'ongoing') {
                    return lockedAttempt
                }

                await Violation.create({ attemptId: attempt.id, type }, { transaction: t })

                const violationCount = lockedAttempt.violationCount + 1
                const status = violationCount >= attempt.Exam.maxViolation ? 'locked' : 'ongoing'

                await lockedAttempt.update({ violationCount, status }, { transaction: t })

                return lockedAttempt
            })

            emitAttemptUpdate(updatedAttempt)

            res.status(201).json({
                message: updatedAttempt.status === 'locked' ? 'Your exam is locked, please contact your teacher' : 'Violation recorded',
                violationCount: updatedAttempt.violationCount,
                maxViolation: attempt.Exam.maxViolation,
                status: updatedAttempt.status
            })
        } catch (err) {
            next(err)
        }
    }

    static async finishExam(req, res, next) {
        try {
            const { id } = req.params
            const { userId } = req.loginInfo

            const attempt = await findOwnAttempt(id, userId)
            await checkOngoing(attempt)

            await finishAttempt(attempt)

            res.status(200).json({
                message: 'Success finish exam',
                attempt: {
                    id: attempt.id,
                    status: attempt.status,
                    finishedAt: attempt.finishedAt
                }
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = StudentController
