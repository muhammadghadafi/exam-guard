process.env.NODE_ENV = 'test'

const http = require('http')
const request = require('supertest')
const ExcelJS = require('exceljs')
const { io: ioClient } = require('socket.io-client')
const app = require('../app')
const { sequelize, Attempt, Answer } = require('../models')
const { initSocket } = require('../utils/socket')
const { signToken } = require('../helpers/jwt')
const { resetDatabase, userIds, tokenOf } = require('./seedTest')

const adminToken = tokenOf(userIds.admin)
const guruToken = tokenOf(userIds.guruSiti)
const otherGuruToken = tokenOf(userIds.guruAndi)
const aisyahToken = tokenOf(userIds.aisyah)
const bagasToken = tokenOf(userIds.bagas)

const binaryParser = (res, cb) => {
    const data = []
    res.on('data', (chunk) => data.push(chunk))
    res.on('end', () => cb(null, Buffer.concat(data)))
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let server
let serverUrl
let guruSocket
const socketEvents = []

let aisyahAttemptId
let bagasAttemptId

beforeAll(async () => {
    await resetDatabase()

    server = http.createServer(app)
    initSocket(server)
    await new Promise((resolve) => server.listen(0, resolve))
    serverUrl = `http://localhost:${server.address().port}`

    guruSocket = ioClient(serverUrl, { auth: { access_token: signToken({ id: userIds.guruSiti }) } })
    await new Promise((resolve) => guruSocket.on('connect', resolve))
    guruSocket.emit('monitor:join', 1)
    await new Promise((resolve) => guruSocket.on('monitor:joined', resolve))
    guruSocket.on('attempt:update', (data) => socketEvents.push(`${data.studentId}:${data.status}:${data.violationCount}`))

    // Aisyah: jawab 2 PG benar + essay lalu selesai. Bagas: 3x pelanggaran → terkunci
    const examToken = (await request(app).get('/exams/1/token').set('Authorization', guruToken)).body.token

    const aisyah = await request(app).post('/student/exams/1/start').set('Authorization', aisyahToken).send({ token: examToken })
    aisyahAttemptId = aisyah.body.attempt.id

    for (const [questionId, answer] of [[1, 'B'], [2, 'C'], [6, 'Lebar 8 cm, luas 96 cm2']]) {
        await request(app).put(`/student/attempts/${aisyahAttemptId}/answers`).set('Authorization', aisyahToken).send({ questionId, answer })
    }

    const bagas = await request(app).post('/student/exams/1/start').set('Authorization', bagasToken).send({ token: examToken })
    bagasAttemptId = bagas.body.attempt.id

    await request(app).put(`/student/attempts/${bagasAttemptId}/answers`).set('Authorization', bagasToken).send({ questionId: 6, answer: 'tidak tahu' })

    for (let i = 0; i < 3; i++) {
        await request(app).post(`/student/attempts/${bagasAttemptId}/violations`).set('Authorization', bagasToken).send({ type: 'tab' })
    }

    await request(app).post(`/student/attempts/${aisyahAttemptId}/finish`).set('Authorization', aisyahToken)
    await wait(300)
})

afterAll(async () => {
    guruSocket.close()
    server.close()
    await sequelize.close()
})

describe('Socket monitor', () => {
    test('guru receives attempt:update in order', () => {
        expect(socketEvents).toEqual([
            `${userIds.aisyah}:ongoing:0`,
            `${userIds.bagas}:ongoing:0`,
            `${userIds.bagas}:ongoing:1`,
            `${userIds.bagas}:ongoing:2`,
            `${userIds.bagas}:locked:3`,
            `${userIds.aisyah}:finished:0`
        ])
    })

    test('siswa cannot connect', async () => {
        const socket = ioClient(serverUrl, { auth: { access_token: signToken({ id: userIds.aisyah }) } })
        const message = await new Promise((resolve) => socket.on('connect_error', (err) => resolve(err.message)))
        socket.close()

        expect(message).toBe('Unauthorized')
    })

    test('other guru cannot join the exam room', async () => {
        const socket = ioClient(serverUrl, { auth: { access_token: signToken({ id: userIds.guruAndi }) } })
        await new Promise((resolve) => socket.on('connect', resolve))
        socket.emit('monitor:join', 1)
        const error = await new Promise((resolve) => socket.on('monitor:error', resolve))
        socket.close()

        expect(error.message).toBe('You dont have any access')
    })
})

describe('GET /exams/:id/monitor', () => {
    test('all students in exam classes with summary', async () => {
        const response = await request(app).get('/exams/1/monitor').set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(response.body.students).toHaveLength(6)
        expect(response.body.summary).toEqual({ notStarted: 4, ongoing: 0, locked: 1, finished: 1 })
        expect(JSON.stringify(response.body)).not.toContain('password')
    })

    test('other guru → 403', async () => {
        const response = await request(app).get('/exams/1/monitor').set('Authorization', otherGuruToken)

        expect(response.status).toBe(403)
    })
})

describe('GET /exams/:id/results & GET /attempts/:id', () => {
    test('results with pending essay & summary', async () => {
        const response = await request(app).get('/exams/1/results').set('Authorization', guruToken)
        const aisyah = response.body.results.find((el) => el.Student.id === userIds.aisyah)

        expect(response.status).toBe(200)
        expect(aisyah).toMatchObject({ status: 'finished', score: 20, pendingEssay: 1 })
        expect(response.body.summary).toMatchObject({ totalFinished: 1, average: 20 })
    })

    test('attempt detail with answer key, score per answer, violations', async () => {
        const response = await request(app).get(`/attempts/${bagasAttemptId}`).set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.questions[0]).toHaveProperty('correctAnswer')
        expect(response.body.violations).toHaveLength(3)
    })

    test('other guru → 403', async () => {
        const response = await request(app).get(`/attempts/${aisyahAttemptId}`).set('Authorization', otherGuruToken)

        expect(response.status).toBe(403)
    })

    test('not found → 404', async () => {
        const response = await request(app).get('/attempts/999').set('Authorization', guruToken)

        expect(response.status).toBe(404)
    })
})

describe('PATCH /answers/:id/score', () => {
    let essayAnswerId
    let pgAnswerId

    beforeAll(async () => {
        essayAnswerId = (await Answer.findOne({ where: { attemptId: aisyahAttemptId, questionId: 6 } })).id
        pgAnswerId = (await Answer.findOne({ where: { attemptId: aisyahAttemptId, questionId: 1 } })).id
    })

    test('pg answer → 400', async () => {
        const response = await request(app).patch(`/answers/${pgAnswerId}/score`).set('Authorization', guruToken).send({ score: 1 })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Only essay answers can be scored manually')
    })

    test.each([[11], [-1], ['abc'], [null]])('invalid score %p → 400', async (score) => {
        const response = await request(app).patch(`/answers/${essayAnswerId}/score`).set('Authorization', guruToken).send({ score })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Score must be between 0 and 10')
    })

    test('other guru → 403', async () => {
        const response = await request(app).patch(`/answers/${essayAnswerId}/score`).set('Authorization', otherGuruToken).send({ score: 5 })

        expect(response.status).toBe(403)
    })

    test('attempt not finished → 400', async () => {
        const bagasEssay = await Answer.findOne({ where: { attemptId: bagasAttemptId, questionId: 6 } })
        const response = await request(app).patch(`/answers/${bagasEssay.id}/score`).set('Authorization', guruToken).send({ score: 2 })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Attempt is not finished yet')
    })

    test('score essay → final score recalculated (20 → 70)', async () => {
        const response = await request(app).patch(`/answers/${essayAnswerId}/score`).set('Authorization', guruToken).send({ score: 10 })

        expect(response.status).toBe(200)
        expect(response.body.attemptScore).toBe(70)

        const results = await request(app).get('/exams/1/results').set('Authorization', guruToken)
        const aisyah = results.body.results.find((el) => el.Student.id === userIds.aisyah)
        expect(aisyah).toMatchObject({ score: 70, pendingEssay: 0 })
    })
})

describe('PATCH /attempts/:id/unlock', () => {
    test('attempt not locked → 400', async () => {
        const response = await request(app).patch(`/attempts/${aisyahAttemptId}/unlock`).set('Authorization', guruToken)

        expect(response.status).toBe(400)
    })

    test('other guru → 403', async () => {
        const response = await request(app).patch(`/attempts/${bagasAttemptId}/unlock`).set('Authorization', otherGuruToken)

        expect(response.status).toBe(403)
    })

    test('unlock → student can continue, next violation locks again', async () => {
        const response = await request(app).patch(`/attempts/${bagasAttemptId}/unlock`).set('Authorization', guruToken)
        expect(response.status).toBe(200)
        expect(response.body.attempt.status).toBe('ongoing')

        const answer = await request(app).put(`/student/attempts/${bagasAttemptId}/answers`).set('Authorization', bagasToken)
            .send({ questionId: 1, answer: 'B' })
        expect(answer.status).toBe(200)

        const violation = await request(app).post(`/student/attempts/${bagasAttemptId}/violations`).set('Authorization', bagasToken)
            .send({ type: 'tab' })
        expect(violation.body.status).toBe('locked')
    })

    test('unlock after time is up → finished', async () => {
        await Attempt.update({ startedAt: new Date(Date.now() - 91 * 60 * 1000) }, { where: { id: bagasAttemptId } })
        const response = await request(app).patch(`/attempts/${bagasAttemptId}/unlock`).set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(response.body.attempt.status).toBe('finished')
    })
})

describe('GET /exams/:id/results/export', () => {
    test('download Excel with all students', async () => {
        const response = await request(app).get('/exams/1/results/export').set('Authorization', guruToken)
            .buffer(true).parse(binaryParser)

        expect(response.status).toBe(200)
        expect(response.headers['content-disposition']).toContain('nilai-penilaian-akhir-semester-ganjil-matematika.xlsx')

        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.load(response.body)
        const sheet = workbook.worksheets[0]

        expect(sheet.getRow(1).getCell(1).text).toBe('Penilaian Akhir Semester Ganjil Matematika')
        expect(sheet.getRow(3).getCell(2).text).toBe('NIS')

        const statuses = []
        sheet.eachRow((row, rowNumber) => {
            if (rowNumber > 3) {
                statuses.push(row.getCell(5).text)
            }
        })
        expect(statuses).toHaveLength(6)
        expect(statuses.filter((el) => el === 'Belum mulai')).toHaveLength(4)
    })

    test('other guru → 403', async () => {
        const response = await request(app).get('/exams/1/results/export').set('Authorization', otherGuruToken)

        expect(response.status).toBe(403)
    })
})
