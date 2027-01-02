process.env.NODE_ENV = 'test'

const request = require('supertest')
const jwt = require('jsonwebtoken')
const app = require('../app')
const { sequelize, Exam, Attempt, Violation } = require('../models')
const { resetDatabase, userIds, tokenOf } = require('./seedTest')

const guruToken = tokenOf(userIds.guruSiti)
const aisyahToken = tokenOf(userIds.aisyah)
const bagasToken = tokenOf(userIds.bagas)
const citraToken = tokenOf(userIds.citra)
const dimasToken = tokenOf(userIds.dimas)

let examToken

const getExamToken = async () => {
    const response = await request(app).get('/exams/1/token').set('Authorization', guruToken)
    return response.body.token
}

const startExam = (token, studentToken, examId = 1) => {
    return request(app).post(`/student/exams/${examId}/start`).set('Authorization', studentToken).send({ token })
}

beforeAll(async () => {
    await resetDatabase()
    examToken = await getExamToken()
})

afterAll(async () => {
    delete process.env.ALLOWED_IP
    await sequelize.close()
})

describe('GET /student/exams', () => {
    test('siswa only sees exams for own class', async () => {
        const response = await request(app).get('/student/exams').set('Authorization', aisyahToken)

        expect(response.status).toBe(200)
        expect(response.body.exams).toHaveLength(1)
        expect(response.body.exams[0]).toMatchObject({ id: 1, examStatus: 'open', attempt: null })
    })

    test('guru → 403', async () => {
        const response = await request(app).get('/student/exams').set('Authorization', guruToken)

        expect(response.status).toBe(403)
    })

    test('outside school WiFi → 403', async () => {
        process.env.ALLOWED_IP = '192.168.1.'
        const response = await request(app).get('/student/exams').set('Authorization', aisyahToken)
        delete process.env.ALLOWED_IP

        expect(response.status).toBe(403)
        expect(response.body.message).toBe('Please connect to the school WiFi')
    })
})

describe('POST /student/exams/:id/start', () => {
    test('wrong token → 400', async () => {
        const response = await startExam('ZZZZZZ', aisyahToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Invalid or expired token')
    })

    test('token not text → 400', async () => {
        const response = await startExam({ a: 1 }, aisyahToken)

        expect(response.status).toBe(400)
    })

    test('exam for other class → 404', async () => {
        const response = await startExam(examToken, aisyahToken, 2)

        expect(response.status).toBe(404)
    })

    test('success (lowercase token accepted) → 201', async () => {
        const response = await startExam(examToken.toLowerCase(), aisyahToken)

        expect(response.status).toBe(201)
        expect(response.body.attempt.status).toBe('ongoing')
    })

    test('start again → continue same attempt (200)', async () => {
        const first = await Attempt.findOne({ where: { examId: 1, studentId: userIds.aisyah } })
        const response = await startExam(examToken, aisyahToken)

        expect(response.status).toBe(200)
        expect(response.body.attempt.id).toBe(first.id)
    })

    test('login almost expired → start gives a new login token for the whole exam', async () => {
        const oldToken = jwt.sign({ id: userIds.aisyah }, process.env.SECRET_KEY, { expiresIn: 60 })
        const response = await startExam(examToken, `Bearer ${oldToken}`)

        expect(response.status).toBe(200)

        const payload = jwt.verify(response.body.access_token, process.env.SECRET_KEY)

        expect(payload.id).toBe(userIds.aisyah)
        expect(payload.exp - payload.iat).toBe(24 * 60 * 60)
    })

    test('expired token → 400', async () => {
        await Exam.update({ tokenUpdatedAt: new Date(Date.now() - 16 * 60 * 1000) }, { where: { id: 1 } })
        const response = await startExam(examToken, citraToken)

        expect(response.status).toBe(400)

        examToken = await getExamToken()
    })

    test('exam not started yet → 400', async () => {
        await Exam.update({ startTime: new Date(Date.now() + 60 * 60 * 1000) }, { where: { id: 2 } })
        const response = await startExam('ABCDEF', dimasToken, 2)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Exam has not started yet')
    })
})

describe('Doing the exam', () => {
    let attemptId
    let questions

    beforeAll(async () => {
        const attempt = await Attempt.findOne({ where: { examId: 1, studentId: userIds.aisyah } })
        attemptId = attempt.id
    })

    test('read attempt → questions without answer key', async () => {
        const response = await request(app).get(`/student/attempts/${attemptId}`).set('Authorization', aisyahToken)

        expect(response.status).toBe(200)
        expect(response.body.questions).toHaveLength(6)
        expect(response.body.attempt).toHaveProperty('deadline')
        expect(response.body.attempt).toHaveProperty('serverTime')
        expect(JSON.stringify(response.body)).not.toContain('correctAnswer')
        questions = response.body.questions
    })

    test('question & option order stays the same when reopened', async () => {
        const response = await request(app).get(`/student/attempts/${attemptId}`).set('Authorization', aisyahToken)

        const order = (list) => list.map((el) => [el.id, el.options.map((option) => option.key)])
        expect(order(response.body.questions)).toEqual(order(questions))
    })

    test('other student attempt → 404', async () => {
        const response = await request(app).get(`/student/attempts/${attemptId}`).set('Authorization', bagasToken)

        expect(response.status).toBe(404)
    })

    test('save & change answer', async () => {
        const answers = [[1, 'A'], [1, 'B'], [2, 'C'], [3, 'B'], [4, 'A'], [6, 'Lebar 8 cm, luas 96 cm2']]

        for (const [questionId, answer] of answers) {
            const response = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', aisyahToken)
                .send({ questionId, answer })
            expect(response.status).toBe(200)
        }

        const attempt = await request(app).get(`/student/attempts/${attemptId}`).set('Authorization', aisyahToken)
        expect(attempt.body.questions.find((el) => el.id === 1).answer).toBe('B')
    })

    test('answer not in options → 400', async () => {
        const response = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', aisyahToken)
            .send({ questionId: 2, answer: 'Z' })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Invalid answer')
    })

    test('question from other exam → 400', async () => {
        const response = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', aisyahToken)
            .send({ questionId: 7, answer: 'A' })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Invalid question')
    })

    test('invalid violation type → 400', async () => {
        const response = await request(app).post(`/student/attempts/${attemptId}/violations`).set('Authorization', aisyahToken)
            .send({ type: 'hack' })

        expect(response.status).toBe(400)
    })

    test('record violation → 201', async () => {
        const response = await request(app).post(`/student/attempts/${attemptId}/violations`).set('Authorization', aisyahToken)
            .send({ type: 'tab' })

        expect(response.status).toBe(201)
        expect(response.body).toMatchObject({ violationCount: 1, maxViolation: 3, status: 'ongoing' })
    })

    test('finish → score calculated (6 of 20 points = 30)', async () => {
        const response = await request(app).post(`/student/attempts/${attemptId}/finish`).set('Authorization', aisyahToken)

        expect(response.status).toBe(200)
        expect(response.body.attempt.status).toBe('finished')
        expect(response.body.attempt).not.toHaveProperty('score')

        const attempt = await Attempt.findByPk(attemptId)
        expect(attempt.score).toBe(30)
    })

    test('after finish: cannot answer, read, or start again', async () => {
        const answer = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', aisyahToken)
            .send({ questionId: 5, answer: 'C' })
        const read = await request(app).get(`/student/attempts/${attemptId}`).set('Authorization', aisyahToken)
        const start = await startExam(examToken, aisyahToken)

        expect(answer.status).toBe(400)
        expect(read.status).toBe(400)
        expect(start.status).toBe(400)
        expect(start.body.message).toBe('You have finished this exam')
    })
})

describe('Locked & time up', () => {
    test('3 violations → locked, cannot continue', async () => {
        const start = await startExam(examToken, bagasToken)
        const attemptId = start.body.attempt.id

        let response
        for (const type of ['tab', 'fullscreen', 'blur']) {
            response = await request(app).post(`/student/attempts/${attemptId}/violations`).set('Authorization', bagasToken).send({ type })
        }

        expect(response.body.status).toBe('locked')
        expect(await Violation.count({ where: { attemptId } })).toBe(3)

        const answer = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', bagasToken)
            .send({ questionId: 1, answer: 'B' })
        expect(answer.status).toBe(403)
        expect(answer.body.message).toBe('Your exam is locked, please contact your teacher')
    })

    test('violations sent at the same time are all counted', async () => {
        await Exam.update({ maxViolation: 10 }, { where: { id: 1 } })
        const start = await startExam(examToken, tokenOf(userIds.gita))
        const attemptId = start.body.attempt.id

        await Promise.all(Array.from({ length: 5 }, () => {
            return request(app).post(`/student/attempts/${attemptId}/violations`).set('Authorization', tokenOf(userIds.gita)).send({ type: 'blur' })
        }))

        const attempt = await Attempt.findByPk(attemptId)
        expect(attempt.violationCount).toBe(5)

        await Exam.update({ maxViolation: 3 }, { where: { id: 1 } })
    })

    test('guru adds time → new deadline is sent with the next saved answer', async () => {
        const start = await startExam(examToken, citraToken)
        const attempt = start.body.attempt
        await Exam.update({ duration: 100 }, { where: { id: 1 } })

        const response = await request(app).put(`/student/attempts/${attempt.id}/answers`).set('Authorization', citraToken)
            .send({ questionId: 1, answer: 'A' })
        await Exam.update({ duration: 90 }, { where: { id: 1 } })

        expect(response.status).toBe(200)
        expect(new Date(response.body.deadline) - new Date(attempt.startedAt)).toBe(100 * 60 * 1000)
    })

    test('answer sent 10 seconds after time up is still saved', async () => {
        const start = await startExam(examToken, citraToken)
        const attemptId = start.body.attempt.id
        await Attempt.update({ startedAt: new Date(Date.now() - (90 * 60 + 10) * 1000) }, { where: { id: attemptId } })

        const response = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', citraToken)
            .send({ questionId: 1, answer: 'B' })

        expect(response.status).toBe(200)
    })

    test('time up → 400 and attempt finished automatically', async () => {
        const start = await startExam(examToken, citraToken)
        const attemptId = start.body.attempt.id
        const startedAt = new Date(Date.now() - 91 * 60 * 1000)
        await Attempt.update({ startedAt }, { where: { id: attemptId } })

        const response = await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', citraToken)
            .send({ questionId: 1, answer: 'B' })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Time is up')

        const attempt = await Attempt.findByPk(attemptId)
        expect(attempt.status).toBe('finished')
        expect(attempt.finishedAt - startedAt).toBe(90 * 60 * 1000)
    })

    test('guru opens results after time up → attempt finished at the deadline', async () => {
        const startedAt = new Date(Date.now() - 5 * 60 * 60 * 1000)
        await Attempt.update({ startedAt }, { where: { examId: 1, studentId: userIds.gita } })

        const response = await request(app).get('/exams/1/results').set('Authorization', guruToken)
        const result = response.body.results.find((el) => el.Student.id === userIds.gita)

        expect(result.status).toBe('finished')
        expect(new Date(result.finishedAt) - startedAt).toBe(90 * 60 * 1000)
    })
})
