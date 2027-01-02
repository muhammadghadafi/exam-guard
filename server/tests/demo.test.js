process.env.NODE_ENV = 'test'

const fs = require('fs')
const request = require('supertest')
const app = require('../app')
const { sequelize, Class, User, Attempt, Image } = require('../models')
const { resetDemo } = require('../services/demoService')
const { userIds, tokenOf } = require('./seedTest')

const adminToken = tokenOf(userIds.admin)
const guruToken = tokenOf(userIds.guruSiti)
const sampleMessage = 'Sample data cannot be changed in demo mode'

const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

const demoLogin = (role) => request(app).post('/users/demo-login').send({ role })

// ujian milik pengunjung, supaya soalnya boleh ditambah dan dihapus
const createVisitorExam = async () => {
    const response = await request(app).post('/exams').set('Authorization', guruToken).send({
        title: 'Ujian Pengunjung',
        subjectId: 1,
        duration: 30,
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        endTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
        classIds: [2]
    })

    return response.body.exam.id
}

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

    test('pictures are not read from the database', async () => {
        await Image.create({ fileName: 'contoh.png', data: image })

        const response = await request(app).get('/uploads/contoh.png')

        expect(response.status).toBe(401)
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

    test('answer key of a sample question cannot be changed', async () => {
        const response = await request(app).patch('/questions/1/answer-key').set('Authorization', adminToken).send({ correctAnswer: 'A' })

        expect(response.status).toBe(403)
        expect(response.body.message).toBe(sampleMessage)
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
        const examId = await createVisitorExam()
        const question = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken).send({ type: 'essay', text: 'Soal pengunjung', point: 5 })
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

describe('Pictures in demo mode', () => {
    let examId = null
    let filesBefore = 0

    beforeAll(async () => {
        examId = await createVisitorExam()
        filesBefore = fs.readdirSync('uploads').length
    })

    afterAll(() => {
        expect(fs.readdirSync('uploads').length).toBe(filesBefore)
    })

    test('saved in the database, replaced, then deleted with the question', async () => {
        const created = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'Soal bergambar').field('point', 5)
            .attach('image', image, { filename: 'gambar.png', contentType: 'image/png' })
        const { id, imgUrl } = created.body.question

        const opened = await request(app).get(imgUrl)
        expect(opened.status).toBe(200)
        expect(opened.headers['content-type']).toBe('image/png')
        expect(opened.body.equals(image)).toBe(true)

        const edited = await request(app).put(`/questions/${id}`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'Soal bergambar').field('point', 5)
            .attach('image', image, { filename: 'baru.webp', contentType: 'image/webp' })
        const newImgUrl = edited.body.question.imgUrl
        expect((await request(app).get(imgUrl)).status).toBe(404)
        expect((await request(app).get(newImgUrl)).headers['content-type']).toBe('image/webp')

        await request(app).delete(`/questions/${id}`).set('Authorization', guruToken)
        expect((await request(app).get(newImgUrl)).status).toBe(404)
    })

    test('failed save leaves no picture behind', async () => {
        const totalBefore = await Image.count()
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', '').field('point', 5)
            .attach('image', image, { filename: 'gambar.png', contentType: 'image/png' })

        expect(response.status).toBe(400)
        expect(await Image.count()).toBe(totalBefore)
    })

    test('pictures from Word and from the preview page can be imported', async () => {
        const word = fs.readFileSync(`${__dirname}/files/soal-contoh.docx`)
        const preview = await request(app).post(`/exams/${examId}/questions/import/preview`).set('Authorization', guruToken).attach('document', word, 'soal.docx')
        const upload = await request(app).post(`/exams/${examId}/questions/import/image`).set('Authorization', guruToken).attach('image', image, { filename: 'grafik.png', contentType: 'image/png' })
        const fromWord = preview.body.questions.find((el) => el.imgUrl)

        expect((await request(app).get(fromWord.imgUrl)).status).toBe(200)

        const saved = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({
            questions: [fromWord, { type: 'essay', text: 'Perhatikan grafik!', point: 5, imgUrl: upload.body.imgUrl }]
        })
        const list = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)

        expect(saved.status).toBe(201)
        expect(list.body.questions.map((el) => el.imgUrl)).toEqual([fromWord.imgUrl, upload.body.imgUrl])
    })
})

describe('Sample data is refilled when a visitor comes in', () => {
    // buat kelas contoh pertama seolah-olah diisi & terakhir dikunjungi sekian menit lalu
    const setAge = (createdMinutes, visitedMinutes) => sequelize.query('UPDATE "Classes" SET "createdAt" = :createdAt, "updatedAt" = :updatedAt WHERE id = 1', {
        replacements: {
            createdAt: new Date(Date.now() - createdMinutes * 60 * 1000),
            updatedAt: new Date(Date.now() - visitedMinutes * 60 * 1000)
        }
    })

    const isStillLoggedIn = async (login) => {
        const response = await request(app).get('/student/exams').set('Authorization', `Bearer ${login.body.access_token}`)

        return response.status === 200
    }

    test('kept while visitors keep coming', async () => {
        const visitor = await demoLogin('Siswa')
        await setAge(23 * 60, 29)
        await demoLogin('Guru')

        expect(await isStillLoggedIn(visitor)).toBe(true)

        // kunjungan barusan dicatat, jadi hitungan 30 menitnya mulai lagi
        const sample = await Class.findByPk(1)
        expect(Date.now() - sample.updatedAt).toBeLessThan(60 * 1000)
    })

    test.each([['30 quiet minutes', 40, 31], ['24 hours', 25 * 60, 1]])('refilled after %s', async (name, createdMinutes, visitedMinutes) => {
        const visitor = await demoLogin('Siswa')
        await setAge(createdMinutes, visitedMinutes)
        const guru = await demoLogin('Guru')

        expect(guru.status).toBe(200)
        expect(await isStillLoggedIn(visitor)).toBe(false)
        expect(await User.count()).toBe(22)
        expect(await Image.count()).toBe(0)
    })

    test('empty database, visitors at the same time → everyone can use it', async () => {
        await sequelize.query('TRUNCATE "Classes", "Users", "Subjects" RESTART IDENTITY CASCADE')

        const logins = await Promise.all([demoLogin('Siswa'), demoLogin('Siswa'), demoLogin('Siswa'), demoLogin('Guru')])

        expect(logins.map((el) => el.status)).toEqual([200, 200, 200, 200])
        expect(await isStillLoggedIn(logins[0])).toBe(true)
        expect(await isStillLoggedIn(logins[1])).toBe(true)
        expect(await isStillLoggedIn(logins[2])).toBe(true)
        expect(await User.count()).toBe(25)
    })

    test('login is refused when the database is not for demo', async () => {
        const { database } = sequelize.config
        sequelize.config.database = 'ujian_db'
        const log = jest.spyOn(console, 'log').mockImplementation(() => {})

        const response = await demoLogin('Admin')

        log.mockRestore()
        sequelize.config.database = database
        expect(response.status).toBe(500)
        expect(response.body).not.toHaveProperty('access_token')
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
