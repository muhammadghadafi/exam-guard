process.env.NODE_ENV = 'test'

const fs = require('fs')
const request = require('supertest')
const app = require('../app')
const { sequelize, Attempt } = require('../models')
const { resetDatabase, userIds, tokenOf } = require('./seedTest')

const guruToken = tokenOf(userIds.guruSiti)
const otherGuruToken = tokenOf(userIds.guruAndi)
const siswaToken = tokenOf(userIds.aisyah)

// gambar png 1x1 pixel
const imageBuffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const imageOptions = { filename: 'soal.png', contentType: 'image/png' }

const pgBody = {
    type: 'pg',
    text: 'Satuan gaya adalah ...',
    optionA: 'Joule',
    optionB: 'Newton',
    optionC: 'Watt',
    optionD: 'Pascal',
    correctAnswer: 'B',
    point: 2
}

const imageExists = (imgUrl) => fs.existsSync(`.${imgUrl}`)

let examId

beforeAll(async () => {
    await resetDatabase()

    const response = await request(app).post('/exams').set('Authorization', guruToken).send({
        title: 'Ulangan Harian Fisika',
        subjectId: 3,
        duration: 45,
        startTime: '2026-12-20T07:00:00+07:00',
        endTime: '2026-12-20T12:00:00+07:00',
        classIds: [2]
    })
    examId = response.body.exam.id
})

afterAll(async () => {
    await sequelize.close()
})

describe('GET /exams/:id/questions', () => {
    test('guru reads own questions with answer key', async () => {
        const response = await request(app).get('/exams/1/questions').set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(response.body.questions).toHaveLength(6)
        expect(response.body.questions[0]).toHaveProperty('correctAnswer', 'B')
    })

    test('other guru → 403', async () => {
        const response = await request(app).get('/exams/2/questions').set('Authorization', guruToken)

        expect(response.status).toBe(403)
    })

    test('siswa → 403', async () => {
        const response = await request(app).get('/exams/1/questions').set('Authorization', siswaToken)

        expect(response.status).toBe(403)
    })
})

describe('POST /exams/:id/questions', () => {
    test('create pg (json) → 201', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken).send(pgBody)

        expect(response.status).toBe(201)
        expect(response.body.question).toMatchObject({ type: 'pg', correctAnswer: 'B', imgUrl: null })
    })

    test('create essay → options & answer key cleared', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .send({ type: 'essay', text: 'Jelaskan hukum Newton 1', optionA: 'x', correctAnswer: 'A', point: 10 })

        expect(response.status).toBe(201)
        expect(response.body.question).toMatchObject({ optionA: null, correctAnswer: null, point: 10 })
    })

    test('create with image → 201, image can be opened', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'Perhatikan gambar berikut')
            .attach('image', imageBuffer, imageOptions)

        expect(response.status).toBe(201)
        expect(response.body.question.imgUrl).toMatch(/^\/uploads\/.+\.png$/)

        const image = await request(app).get(response.body.question.imgUrl)
        expect(image.status).toBe(200)

        await request(app).delete(`/questions/${response.body.question.id}`).set('Authorization', guruToken)
    })

    test('pg without options → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .send({ type: 'pg', text: 'x', optionA: 'a', correctAnswer: 'A' })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Option A to D are required for multiple choice')
    })

    test('answer key points to empty option → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .send({ ...pgBody, correctAnswer: 'E' })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Correct answer option is empty')
    })

    test('invalid type → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .send({ type: 'quiz', text: 'x' })

        expect(response.status).toBe(400)
    })

    test('invalid data with image → 400 and uploaded image removed', async () => {
        const filesBefore = fs.readdirSync('uploads').length
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'pg').field('text', 'x')
            .attach('image', imageBuffer, imageOptions)

        expect(response.status).toBe(400)
        expect(fs.readdirSync('uploads').length).toBe(filesBefore)
    })

    test('upload non image → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'x')
            .attach('image', Buffer.from('<script>alert(1)</script>'), { filename: 'evil.html', contentType: 'text/html' })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Only jpg, png, or webp images are allowed')
    })

    test('image larger than 2MB → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'x')
            .attach('image', Buffer.alloc(3 * 1024 * 1024), imageOptions)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('File size must be less than 2MB')
    })

    test('other guru exam → 403', async () => {
        const response = await request(app).post('/exams/2/questions').set('Authorization', guruToken).send(pgBody)

        expect(response.status).toBe(403)
    })
})

describe('PUT, DELETE /questions/:id', () => {
    let questionId

    beforeAll(async () => {
        const response = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'Soal bergambar')
            .attach('image', imageBuffer, imageOptions)
        questionId = response.body.question.id
    })

    test('update → 200', async () => {
        const response = await request(app).put(`/questions/${questionId}`).set('Authorization', guruToken)
            .send({ ...pgBody, text: 'Satuan gaya SI adalah ...', point: 3 })

        expect(response.status).toBe(200)
        expect(response.body.question).toMatchObject({ point: 3, type: 'pg' })
        expect(response.body.question).not.toHaveProperty('Exam')
    })

    test('replace image → old image deleted', async () => {
        const before = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)
        const oldImgUrl = before.body.questions.find((el) => el.id === questionId).imgUrl

        const response = await request(app).put(`/questions/${questionId}`).set('Authorization', guruToken)
            .field('type', 'essay').field('text', 'Gambar baru')
            .attach('image', imageBuffer, imageOptions)

        expect(response.status).toBe(200)
        expect(response.body.question.imgUrl).not.toBe(oldImgUrl)
        expect(imageExists(oldImgUrl)).toBe(false)
        expect(imageExists(response.body.question.imgUrl)).toBe(true)
    })

    test('other guru → 403', async () => {
        const response = await request(app).put(`/questions/${questionId}`).set('Authorization', otherGuruToken)
            .send({ type: 'essay', text: 'x' })

        expect(response.status).toBe(403)
    })

    test('not found → 404', async () => {
        const response = await request(app).put('/questions/999').set('Authorization', guruToken).send({ type: 'essay', text: 'x' })

        expect(response.status).toBe(404)
    })

    test('cannot change questions after a student started', async () => {
        const attempt = await Attempt.create({ examId, studentId: userIds.dimas, startedAt: new Date() })

        const create = await request(app).post(`/exams/${examId}/questions`).set('Authorization', guruToken).send(pgBody)
        const remove = await request(app).delete(`/questions/${questionId}`).set('Authorization', guruToken)

        expect(create.status).toBe(400)
        expect(remove.status).toBe(400)
        expect(remove.body.message).toBe('Exam already has attempts, questions cannot be changed')

        await attempt.destroy()
    })

    test('delete → 200, image deleted', async () => {
        const before = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)
        const imgUrl = before.body.questions.find((el) => el.id === questionId).imgUrl

        const response = await request(app).delete(`/questions/${questionId}`).set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(imageExists(imgUrl)).toBe(false)
    })
})
