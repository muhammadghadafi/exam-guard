process.env.NODE_ENV = 'test'

const request = require('supertest')
const app = require('../app')
const { sequelize, User, Attempt } = require('../models')
const { resetDemo } = require('../services/demoService')
const { userIds, tokenOf } = require('./seedTest')

const adminToken = tokenOf(userIds.admin)
const guruToken = tokenOf(userIds.guruSiti)
const sampleMessage = 'Sample data cannot be changed in demo mode'

const demoLogin = (role) => request(app).post('/users/demo-login').send({ role })

beforeAll(async () => {
    process.env.DEMO_MODE = 'true'
    await resetDemo()
})

afterAll(async () => {
    delete process.env.DEMO_MODE
    await sequelize.close()
})

describe('DEMO_MODE off', () => {
    beforeAll(() => {
        delete process.env.DEMO_MODE
    })

    afterAll(async () => {
        process.env.DEMO_MODE = 'true'
        await resetDemo()
    })

    test('demo login is closed → 404', async () => {
        const response = await demoLogin('Admin')

        expect(response.status).toBe(404)
        expect(response.body).not.toHaveProperty('access_token')
    })

    test('exam token is not sent to siswa', async () => {
        const response = await request(app).get('/student/exams').set('Authorization', tokenOf(userIds.aisyah))

        expect(response.status).toBe(200)
        expect(response.body.exams[0]).not.toHaveProperty('token')
    })

    test('sample data can be changed', async () => {
        const response = await request(app).put('/classes/1').set('Authorization', adminToken).send({ name: 'X IPA 9' })

        expect(response.status).toBe(200)
    })
})

describe('POST /users/demo-login', () => {
    test('siswa → new account every time', async () => {
        const first = await demoLogin('Siswa')
        const second = await demoLogin('Siswa')

        expect(first.status).toBe(200)
        expect(first.body.user).toMatchObject({ role: 'Siswa', classId: 1 })
        expect(first.body.user).not.toHaveProperty('password')
        expect(second.body.user.id).not.toBe(first.body.user.id)
    })

    test('guru & admin → sample account', async () => {
        const guru = await demoLogin('Guru')
        const admin = await demoLogin('Admin')

        expect(guru.body.user.username).toBe('siti.rahmawati')
        expect(admin.body.user.username).toBe('admin')
    })

    test('unknown role → 400', async () => {
        const empty = await demoLogin()
        const wrong = await demoLogin('Kepala Sekolah')
        const notText = await demoLogin({ ne: 'Siswa' })

        expect(empty.status).toBe(400)
        expect(wrong.status).toBe(400)
        expect(notText.status).toBe(400)
    })
})

describe('Siswa in demo mode', () => {
    test('gets the exam token and can start right away', async () => {
        const login = await demoLogin('Siswa')
        const siswaToken = `Bearer ${login.body.access_token}`

        const list = await request(app).get('/student/exams').set('Authorization', siswaToken)
        expect(list.body.exams[0]).toMatchObject({ id: 1, examStatus: 'open', attempt: null })
        expect(list.body.exams[0].token).toMatch(/^[A-Z2-9]{6}$/)

        const guru = await request(app).get('/exams/1/token').set('Authorization', guruToken)
        expect(guru.body.token).toBe(list.body.exams[0].token)

        const start = await request(app).post('/student/exams/1/start').set('Authorization', siswaToken).send({ token: list.body.exams[0].token })
        expect(start.status).toBe(201)

        // sudah mulai: token tidak dikirim lagi
        const after = await request(app).get('/student/exams').set('Authorization', siswaToken)
        expect(after.body.exams[0].attempt.status).toBe('ongoing')
        expect(after.body.exams[0]).not.toHaveProperty('token')
    })
})

describe('Sample data is protected', () => {
    const sampleUrls = ['/users/1', '/users/22', '/classes/1', '/subjects/1', '/exams/1', '/questions/1']

    test.each(sampleUrls)('PUT & DELETE %s → 403', async (url) => {
        const edit = await request(app).put(url).set('Authorization', adminToken).send({ name: 'Diubah', title: 'Diubah' })
        const remove = await request(app).delete(url).set('Authorization', adminToken)

        expect(edit.status).toBe(403)
        expect(edit.body.message).toBe(sampleMessage)
        expect(remove.status).toBe(403)
    })

    test('strange id cannot pass the guard', async () => {
        const encoded = await request(app).delete('/users/%31').set('Authorization', adminToken)
        const underscore = await request(app).delete('/users/0_2').set('Authorization', adminToken)
        const text = await request(app).delete('/users/abc').set('Authorization', adminToken)

        expect(encoded.status).toBe(403)
        expect(underscore.status).toBe(403)
        expect(text.status).toBe(403)
        expect(await User.count({ where: { id: [1, 2] } })).toBe(2)
    })

    test('question cannot be added to sample exam', async () => {
        const add = await request(app).post('/exams/2/questions').set('Authorization', adminToken).send({ type: 'essay', text: 'Soal baru', point: 5 })
        const save = await request(app).post('/exams/2/questions/import').set('Authorization', adminToken).send({ questions: [{ type: 'essay', text: 'Soal baru', point: 5 }] })

        expect(add.status).toBe(403)
        expect(save.status).toBe(403)
    })

    test('no login → still 401', async () => {
        const response = await request(app).delete('/classes/1')

        expect(response.status).toBe(401)
    })
})

describe('Visitor can use the features', () => {
    test('own data can be edited and deleted', async () => {
        const created = await request(app).post('/classes').set('Authorization', adminToken).send({ name: 'Kelas Pengunjung' })
        const url = `/classes/${created.body.class.id}`

        const edit = await request(app).put(url).set('Authorization', adminToken).send({ name: 'Kelas Pengunjung 2' })
        const remove = await request(app).delete(url).set('Authorization', adminToken)

        expect(edit.status).toBe(200)
        expect(remove.status).toBe(200)
    })

    test('guru can create an exam and add a question', async () => {
        const created = await request(app).post('/exams').set('Authorization', guruToken).send({
            title: 'Ujian Pengunjung',
            subjectId: 1,
            duration: 30,
            startTime: new Date(Date.now() + 60 * 60 * 1000),
            endTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
            classIds: [2]
        })
        const question = await request(app).post(`/exams/${created.body.exam.id}/questions`).set('Authorization', guruToken).send({ type: 'essay', text: 'Soal pengunjung', point: 5 })
        const remove = await request(app).delete(`/questions/${question.body.question.id}`).set('Authorization', guruToken)

        expect(question.status).toBe(201)
        expect(remove.status).toBe(200)
    })

    test('guru can unlock and score sample attempts', async () => {
        const results = await request(app).get('/exams/1/results').set('Authorization', guruToken)
        const locked = results.body.results.find((el) => el.status === 'locked')
        const pending = results.body.results.find((el) => el.pendingEssay > 0)

        const unlock = await request(app).patch(`/attempts/${locked.id}/unlock`).set('Authorization', guruToken)
        expect(unlock.body.attempt.status).toBe('ongoing')

        const detail = await request(app).get(`/attempts/${pending.id}`).set('Authorization', guruToken)
        const essay = detail.body.questions.find((el) => el.type === 'essay')
        const score = await request(app).patch(`/answers/${essay.answer.id}/score`).set('Authorization', guruToken).send({ score: 10 })

        expect(score.status).toBe(200)
        expect(score.body.attemptScore).toBeGreaterThan(pending.score)
    })
})

describe('resetDemo', () => {
    test('visitor data is removed, sample data is back', async () => {
        const login = await demoLogin('Siswa')

        await resetDemo()

        const oldLogin = await request(app).get('/student/exams').set('Authorization', `Bearer ${login.body.access_token}`)
        const exams = await request(app).get('/exams').set('Authorization', adminToken)

        expect(oldLogin.status).toBe(401)
        expect(exams.body.totalExams).toBe(2)
        expect(await User.count()).toBe(22)
    })

    test('monitor & results already have data', async () => {
        const monitor = await request(app).get('/exams/1/monitor').set('Authorization', guruToken)
        const results = await request(app).get('/exams/1/results').set('Authorization', guruToken)
        const totalPending = results.body.results.reduce((total, el) => total + el.pendingEssay, 0)

        expect(monitor.body.summary).toEqual({ notStarted: 6, ongoing: 2, locked: 1, finished: 7 })
        expect(results.body.summary).toMatchObject({ totalFinished: 7, highest: 100, lowest: 35 })
        expect(totalPending).toBe(2)
    })

    test('sample attempt has answers and violations', async () => {
        const results = await request(app).get('/exams/1/results').set('Authorization', guruToken)
        const locked = results.body.results.find((el) => el.status === 'locked')
        const response = await request(app).get(`/attempts/${locked.id}`).set('Authorization', guruToken)

        expect(response.body.questions).toHaveLength(6)
        expect(response.body.questions.filter((el) => el.answer)).toHaveLength(2)
        expect(response.body.violations.map((el) => el.type)).toEqual(['tab', 'fullscreen', 'tab'])
        expect(new Date(response.body.violations[0].createdAt) > new Date(response.body.attempt.startedAt)).toBe(true)
    })

    test('refuses a database that is not for demo', async () => {
        const { database } = sequelize.config
        sequelize.config.database = 'ujian_db'

        await expect(resetDemo()).rejects.toThrow('DEMO_MODE')

        sequelize.config.database = database
        expect(await Attempt.count()).toBe(10)
    })
})
