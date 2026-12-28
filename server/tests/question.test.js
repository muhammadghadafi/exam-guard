process.env.NODE_ENV = 'test'

const fs = require('fs')
const JSZip = require('jszip')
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

describe('POST /exams/:id/questions/import/preview', () => {
    const wordFile = fs.readFileSync(`${__dirname}/files/soal-contoh.docx`)
    const wordOptions = { filename: 'soal.docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
    let previewImages = []

    afterAll(() => {
        previewImages.forEach((el) => fs.rmSync(`.${el}`, { force: true }))
    })

    test('read Word file → 200, questions not saved yet', async () => {
        const before = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)
        const response = await request(app).post(`/exams/${examId}/questions/import/preview`).set('Authorization', guruToken).attach('document', wordFile, wordOptions)
        const after = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)

        previewImages = response.body.questions.map((el) => el.imgUrl).filter(Boolean)

        expect(response.status).toBe(200)
        expect(response.body.questions).toHaveLength(4)
        expect(response.body.questions[0]).toMatchObject({ type: 'pg', text: 'Hasil dari 2 + 3 adalah ...', optionB: '5', correctAnswer: 'B', point: 3 })
        expect(response.body.questions[0]).toMatchObject({ skippedImages: 0, isImageChanged: false })
        expect(response.body.questions[0].image).toBeUndefined()
        expect(imageExists(response.body.questions[0].imgUrl)).toBe(true)
        expect(response.body.questions[1]).toMatchObject({ text: 'Perhatikan data berikut.\nNilai rata-rata dari 4, 6, 8 adalah ...', optionE: '9', imgUrl: null })
        expect(response.body.questions[2]).toMatchObject({ type: 'essay', point: 5 })
        expect(response.body.questions[3]).toMatchObject({ type: 'essay', optionA: '' })
        expect(response.body.skippedImages).toBe(0)
        expect(response.body.skippedLines).toContain('Ulangan Harian Matematika Kelas X')
        expect(after.body.questions).toHaveLength(before.body.questions.length)
    })

    test('without file → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions/import/preview`).set('Authorization', guruToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Please upload a Word file')
    })

    test('not a .docx file → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions/import/preview`).set('Authorization', guruToken).attach('document', Buffer.from('halo'), { filename: 'soal.txt', contentType: 'text/plain' })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Only .docx files are allowed')
    })

    test('broken .docx file → 400', async () => {
        const response = await request(app).post(`/exams/${examId}/questions/import/preview`).set('Authorization', guruToken).attach('document', Buffer.from('bukan word'), wordOptions)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Word file cannot be read')
    })

    test('too long .docx file → 400', async () => {
        const longFile = await new JSZip()
            .file('word/document.xml', `<w:document xmlns:w="w"><w:body>${'<w:p/>'.repeat(6000)}</w:body></w:document>`)
            .generateAsync({ type: 'nodebuffer' })
        const response = await request(app).post(`/exams/${examId}/questions/import/preview`).set('Authorization', guruToken).attach('document', longFile, wordOptions)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Word file is too long, maximum 100 questions per file')
    })

    test('other guru exam → 403', async () => {
        const response = await request(app).post('/exams/2/questions/import/preview').set('Authorization', guruToken).attach('document', wordFile, wordOptions)

        expect(response.status).toBe(403)
    })
})

describe('POST /exams/:id/questions/import/image', () => {
    const uploadTo = (id, token = guruToken) => request(app).post(`/exams/${id}/questions/import/image`).set('Authorization', token)

    test('upload image → 201, image is saved with the imported question', async () => {
        const response = await uploadTo(examId).attach('image', imageBuffer, imageOptions)

        expect(response.status).toBe(201)
        expect(imageExists(response.body.imgUrl)).toBe(true)

        await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({
            questions: [{ type: 'essay', text: 'Perhatikan grafik berikut!', point: 5, imgUrl: response.body.imgUrl }]
        })
        const { body } = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)
        const question = body.questions.at(-1)

        expect(question).toMatchObject({ text: 'Perhatikan grafik berikut!', imgUrl: response.body.imgUrl })

        await request(app).delete(`/questions/${question.id}`).set('Authorization', guruToken)
    })

    test('without image, not an image, or larger than 2MB → 400', async () => {
        const filesBefore = fs.readdirSync('uploads').length
        const empty = await uploadTo(examId)
        const notImage = await uploadTo(examId).attach('image', Buffer.from('<script>alert(1)</script>'), { filename: 'evil.html', contentType: 'text/html' })
        const tooLarge = await uploadTo(examId).attach('image', Buffer.alloc(3 * 1024 * 1024), imageOptions)

        expect([empty.status, notImage.status, tooLarge.status]).toEqual([400, 400, 400])
        expect(empty.body.message).toBe('Please upload an image')
        expect(notImage.body.message).toBe('Only jpg, png, or webp images are allowed')
        expect(tooLarge.body.message).toBe('File size must be less than 2MB')
        expect(fs.readdirSync('uploads').length).toBe(filesBefore)
    })

    test('after a student started → 400 and uploaded image removed', async () => {
        const attempt = await Attempt.create({ examId, studentId: userIds.dimas, startedAt: new Date() })
        const filesBefore = fs.readdirSync('uploads').length
        const response = await uploadTo(examId).attach('image', imageBuffer, imageOptions)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Exam already has attempts, questions cannot be changed')
        expect(fs.readdirSync('uploads').length).toBe(filesBefore)

        await attempt.destroy()
    })

    test('other guru or siswa → 403, nothing uploaded', async () => {
        const filesBefore = fs.readdirSync('uploads').length
        const otherGuru = await uploadTo(examId, otherGuruToken).attach('image', imageBuffer, imageOptions)
        const siswa = await uploadTo(examId, siswaToken).attach('image', imageBuffer, imageOptions)

        expect([otherGuru.status, siswa.status]).toEqual([403, 403])
        expect(fs.readdirSync('uploads').length).toBe(filesBefore)
    })
})

describe('POST /exams/:id/questions/import', () => {
    const essayBody = { type: 'essay', text: 'Jelaskan hukum Newton 1!', point: 5 }

    test('save all questions → 201', async () => {
        const before = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)
        const response = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({ questions: [pgBody, essayBody] })
        const after = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)

        expect(response.status).toBe(201)
        expect(response.body.totalImported).toBe(2)
        expect(after.body.questions).toHaveLength(before.body.questions.length + 2)
        expect(after.body.questions.at(-1)).toMatchObject({ type: 'essay', correctAnswer: null, point: 5 })
    })

    test('one invalid question → 400 with its number, nothing saved', async () => {
        const before = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)
        const response = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({
            questions: [pgBody, { ...pgBody, correctAnswer: 'E' }]
        })
        const after = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Question number 2: Correct answer option is empty')
        expect(after.body.questions).toHaveLength(before.body.questions.length)
    })

    test('image path not from preview → ignored', async () => {
        const response = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({
            questions: [{ ...essayBody, imgUrl: '/uploads/../app.js' }]
        })
        const after = await request(app).get(`/exams/${examId}/questions`).set('Authorization', guruToken)

        expect(response.status).toBe(201)
        expect(after.body.questions.at(-1).imgUrl).toBe(null)
    })

    test('empty or too many questions → 400', async () => {
        const empty = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({ questions: [] })
        const tooMany = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({ questions: Array(101).fill(essayBody) })

        expect(empty.status).toBe(400)
        expect(empty.body.message).toBe('Questions are required')
        expect(tooMany.status).toBe(400)
        expect(tooMany.body.message).toBe('Maximum 100 questions per import')
    })

    test('after a student started → 400', async () => {
        const attempt = await Attempt.create({ examId, studentId: userIds.dimas, startedAt: new Date() })

        const response = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', guruToken).send({ questions: [essayBody] })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Exam already has attempts, questions cannot be changed')

        await attempt.destroy()
    })

    test('other guru exam → 403', async () => {
        const response = await request(app).post(`/exams/${examId}/questions/import`).set('Authorization', otherGuruToken).send({ questions: [essayBody] })

        expect(response.status).toBe(403)
    })
})
