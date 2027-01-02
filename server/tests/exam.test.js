process.env.NODE_ENV = 'test'

const request = require('supertest')
const app = require('../app')
const { sequelize, Exam, Attempt } = require('../models')
const { resetDatabase, userIds, tokenOf } = require('./seedTest')

const adminToken = tokenOf(userIds.admin)
const guruToken = tokenOf(userIds.guruSiti)
const otherGuruToken = tokenOf(userIds.guruAndi)
const siswaToken = tokenOf(userIds.aisyah)

const examBody = {
    title: 'Ulangan Harian Fisika',
    subjectId: 3,
    duration: 45,
    startTime: '2026-12-20T07:00:00+07:00',
    endTime: '2026-12-20T12:00:00+07:00',
    classIds: [1, 3, 3]
}

beforeAll(async () => {
    await resetDatabase()
})

afterAll(async () => {
    await sequelize.close()
})

describe('GET /exams', () => {
    test('guru only sees own exams, token hidden', async () => {
        const response = await request(app).get('/exams').set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(response.body.totalExams).toBe(1)
        expect(response.body.exams[0].Classes).toHaveLength(2)
        expect(response.body.exams[0]).not.toHaveProperty('token')
    })

    test('admin sees all exams', async () => {
        const response = await request(app).get('/exams').set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.totalExams).toBe(2)
    })

    test('search by title', async () => {
        const response = await request(app).get('/exams?search=bahasa').set('Authorization', adminToken)

        expect(response.body.totalExams).toBe(1)
    })

    test('siswa → 403', async () => {
        const response = await request(app).get('/exams').set('Authorization', siswaToken)

        expect(response.status).toBe(403)
    })
})

describe('GET /exams/:id', () => {
    test('own exam → 200 with total questions', async () => {
        const response = await request(app).get('/exams/1').set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(response.body.totalQuestions).toBe(6)
        expect(response.body.exam.Subject.name).toBe('Matematika')
    })

    test('total attempts tells whether students have started', async () => {
        const before = await request(app).get('/exams/1').set('Authorization', guruToken)
        const attempt = await Attempt.create({ examId: 1, studentId: userIds.aisyah, startedAt: new Date() })
        const after = await request(app).get('/exams/1').set('Authorization', guruToken)
        await attempt.destroy()

        expect(before.body.totalAttempts).toBe(0)
        expect(after.body.totalAttempts).toBe(1)
    })

    test('other guru exam → 403', async () => {
        const response = await request(app).get('/exams/2').set('Authorization', guruToken)

        expect(response.status).toBe(403)
    })

    test('not found → 404', async () => {
        const response = await request(app).get('/exams/999').set('Authorization', adminToken)

        expect(response.status).toBe(404)
    })

    test('invalid id → 400', async () => {
        const response = await request(app).get('/exams/abc').set('Authorization', adminToken)

        expect(response.status).toBe(400)
    })
})

describe('POST, PUT, DELETE /exams', () => {
    let examId

    test('create → 201, teacherId from login (not body)', async () => {
        const response = await request(app).post('/exams').set('Authorization', guruToken)
            .send({ ...examBody, teacherId: userIds.guruAndi })

        expect(response.status).toBe(201)
        expect(response.body.exam).toMatchObject({ teacherId: userIds.guruSiti, maxViolation: 3, classIds: [1, 3] })
        examId = response.body.exam.id
    })

    test('no class → 400', async () => {
        const response = await request(app).post('/exams').set('Authorization', guruToken).send({ ...examBody, classIds: [] })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Please choose at least one class')
    })

    test('class not found → 400', async () => {
        const response = await request(app).post('/exams').set('Authorization', guruToken).send({ ...examBody, classIds: [99] })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Invalid class')
    })

    test('end time before start time → 400', async () => {
        const response = await request(app).post('/exams').set('Authorization', guruToken)
            .send({ ...examBody, endTime: '2026-12-19T07:00:00+07:00' })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('End time must be after start time')
    })

    test('empty fields → 400, nothing saved', async () => {
        const totalBefore = await Exam.count()
        const response = await request(app).post('/exams').set('Authorization', guruToken).send({ classIds: [1] })

        expect(response.status).toBe(400)
        expect(await Exam.count()).toBe(totalBefore)
    })

    test('subject not found → 400', async () => {
        const response = await request(app).post('/exams').set('Authorization', guruToken).send({ ...examBody, subjectId: 99 })

        expect(response.status).toBe(400)
    })

    test('update → 200, classes replaced', async () => {
        const response = await request(app).put(`/exams/${examId}`).set('Authorization', guruToken)
            .send({ ...examBody, title: 'UH Fisika Bab 2', isShuffle: false, maxViolation: 5, classIds: [2] })

        expect(response.status).toBe(200)
        expect(response.body.exam).toMatchObject({ title: 'UH Fisika Bab 2', isShuffle: false, maxViolation: 5 })

        const detail = await request(app).get(`/exams/${examId}`).set('Authorization', guruToken)
        expect(detail.body.exam.Classes).toEqual([{ id: 2, name: 'XI IPS 1' }])
    })

    test('update by other guru → 403', async () => {
        const response = await request(app).put(`/exams/${examId}`).set('Authorization', otherGuruToken).send(examBody)

        expect(response.status).toBe(403)
    })

    test('delete exam that has attempts → 400', async () => {
        const attempt = await Attempt.create({ examId, studentId: userIds.dimas, startedAt: new Date() })
        const response = await request(app).delete(`/exams/${examId}`).set('Authorization', guruToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Exam already has attempts')

        await attempt.destroy()
    })

    test('delete → 200, then 404', async () => {
        const response = await request(app).delete(`/exams/${examId}`).set('Authorization', guruToken)
        expect(response.status).toBe(200)

        const again = await request(app).delete(`/exams/${examId}`).set('Authorization', guruToken)
        expect(again.status).toBe(404)
    })
})

describe('GET /exams/:id/token', () => {
    test('return 6 character token, same within 15 minutes', async () => {
        const first = await request(app).get('/exams/1/token').set('Authorization', guruToken)
        const second = await request(app).get('/exams/1/token').set('Authorization', guruToken)

        expect(first.status).toBe(200)
        expect(first.body.token).toMatch(/^[A-Z2-9]{6}$/)
        expect(first.body).toHaveProperty('expiredAt')
        expect(second.body.token).toBe(first.body.token)
    })

    test('token changes after 15 minutes', async () => {
        const first = await request(app).get('/exams/1/token').set('Authorization', guruToken)
        await Exam.update({ tokenUpdatedAt: new Date(Date.now() - 16 * 60 * 1000) }, { where: { id: 1 } })
        const second = await request(app).get('/exams/1/token').set('Authorization', guruToken)

        expect(second.body.token).not.toBe(first.body.token)
    })

    test('other guru → 403', async () => {
        const response = await request(app).get('/exams/1/token').set('Authorization', otherGuruToken)

        expect(response.status).toBe(403)
    })
})
