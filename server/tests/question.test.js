process.env.NODE_ENV = 'test'

const fs = require('fs')
const JSZip = require('jszip')
const request = require('supertest')
const app = require('../app')
const { sequelize, Question, Attempt, Answer } = require('../models')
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

describe('PATCH /questions/:id/answer-key', () => {
    const bagasToken = tokenOf(userIds.bagas)
    const citraToken = tokenOf(userIds.citra)

    let keyExamId
    let questionIds
    let aisyahAttemptId
    let bagasAttemptId
    let citraAttemptId

    const fixKey = (questionId, correctAnswer) => {
        return request(app).patch(`/questions/${questionId}/answer-key`).set('Authorization', guruToken).send({ correctAnswer })
    }

    const finishExam = (attemptId, token) => {
        return request(app).post(`/student/attempts/${attemptId}/finish`).set('Authorization', token)
    }

    const doExam = async (token, answers) => {
        const examToken = (await request(app).get(`/exams/${keyExamId}/token`).set('Authorization', guruToken)).body.token
        const start = await request(app).post(`/student/exams/${keyExamId}/start`).set('Authorization', token).send({ token: examToken })
        const attemptId = start.body.attempt.id

        for (let i = 0; i < answers.length; i++) {
            await request(app).put(`/student/attempts/${attemptId}/answers`).set('Authorization', token).send({ questionId: questionIds[i], answer: answers[i] })
        }

        return attemptId
    }

    const scoreOf = async (attemptId) => (await Attempt.findByPk(attemptId)).score
    const keyOf = async (questionId) => (await Question.findByPk(questionId)).correctAnswer

    // request dikirim saat transaksi lain belum selesai, lalu transaksi itu disimpan
    const sendDuring = async (transaction, pendingRequest) => {
        const response = pendingRequest.then((res) => res)

        await new Promise((resolve) => setTimeout(resolve, 300))
        await transaction.commit()

        return response
    }

    // kunci soal 1 salah: tertulis A, seharusnya B. Total 10 poin: PG 2 + PG 2 + essay 6
    beforeAll(async () => {
        const exam = await request(app).post('/exams').set('Authorization', guruToken).send({
            title: 'Ujian dengan kunci salah',
            subjectId: 3,
            duration: 45,
            startTime: new Date(Date.now() - 60 * 1000),
            endTime: new Date(Date.now() + 60 * 60 * 1000),
            classIds: [1]
        })
        keyExamId = exam.body.exam.id

        await request(app).post(`/exams/${keyExamId}/questions/import`).set('Authorization', guruToken).send({
            questions: [{ ...pgBody, correctAnswer: 'A' }, { ...pgBody, correctAnswer: 'C' }, { type: 'essay', text: 'Jelaskan', point: 6 }]
        })
        const response = await request(app).get(`/exams/${keyExamId}/questions`).set('Authorization', guruToken)
        questionIds = response.body.questions.map((el) => el.id)

        aisyahAttemptId = await doExam(siswaToken, ['B', 'C', 'Jawaban essay'])
        bagasAttemptId = await doExam(bagasToken, ['A', 'C'])
        citraAttemptId = await doExam(citraToken, ['B'])

        await finishExam(aisyahAttemptId, siswaToken)
        await finishExam(bagasAttemptId, bagasToken)

        const essay = await Answer.findOne({ where: { attemptId: aisyahAttemptId, questionId: questionIds[2] } })
        await request(app).patch(`/answers/${essay.id}/score`).set('Authorization', guruToken).send({ score: 6 })
    })

    test.each([['E'], ['Z'], [''], [null], [undefined], [{ a: 1 }]])('invalid key %p → 400, nothing changed', async (correctAnswer) => {
        const response = await fixKey(questionIds[0], correctAnswer)

        expect(response.status).toBe(400)
        expect(await keyOf(questionIds[0])).toBe('A')
        expect(await scoreOf(aisyahAttemptId)).toBe(80)
    })

    test('essay question → 400', async () => {
        const response = await fixKey(questionIds[2], 'B')

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Essay question has no answer key')
    })

    test('other guru or siswa → 403, without login → 401, not found → 404', async () => {
        const url = `/questions/${questionIds[0]}/answer-key`
        const otherGuru = await request(app).patch(url).set('Authorization', otherGuruToken).send({ correctAnswer: 'B' })
        const siswa = await request(app).patch(url).set('Authorization', siswaToken).send({ correctAnswer: 'B' })
        const noLogin = await request(app).patch(url).send({ correctAnswer: 'B' })
        const notFound = await fixKey(99999, 'B')

        expect(otherGuru.status).toBe(403)
        expect(siswa.status).toBe(403)
        expect(noLogin.status).toBe(401)
        expect(notFound.status).toBe(404)
        expect(await keyOf(questionIds[0])).toBe('A')
    })

    test('recalculation fails halfway → key and scores stay the same', async () => {
        const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => { })
        const originalBulkCreate = Answer.bulkCreate.bind(Answer)
        const bulkCreate = jest.spyOn(Answer, 'bulkCreate')
            .mockImplementationOnce(originalBulkCreate)
            .mockRejectedValueOnce(new Error('database down'))

        const response = await fixKey(questionIds[0], 'B')

        consoleLog.mockRestore()
        bulkCreate.mockRestore()

        expect(response.status).toBe(500)
        expect(await keyOf(questionIds[0])).toBe('A')
        expect(await scoreOf(aisyahAttemptId)).toBe(80)
        expect(await scoreOf(bagasAttemptId)).toBe(40)
    })

    test('wrong key fixed → finished scores recalculated, essay score and finish time kept', async () => {
        const before = await Attempt.findByPk(aisyahAttemptId)
        const response = await fixKey(questionIds[0], 'B')
        const after = await Attempt.findByPk(aisyahAttemptId)

        expect(response.status).toBe(200)
        expect(response.body.question).toMatchObject({ id: questionIds[0], correctAnswer: 'B' })
        expect(response.body.question).not.toHaveProperty('Exam')
        expect(response.body.totalRecalculated).toBe(2)
        expect(after.score).toBe(100)
        expect(after.finishedAt).toEqual(before.finishedAt)
        expect(await scoreOf(bagasAttemptId)).toBe(20)

        // poin per soal di halaman detail siswa ikut berubah
        const answer = await Answer.findOne({ where: { attemptId: bagasAttemptId, questionId: questionIds[0] } })
        expect(answer.score).toBe(0)
    })

    test('student still doing the exam → new key is used when finished', async () => {
        expect((await Attempt.findByPk(citraAttemptId)).status).toBe('ongoing')

        await finishExam(citraAttemptId, citraToken)

        expect(await scoreOf(citraAttemptId)).toBe(20)
    })

    describe('at the same moment', () => {
        beforeEach(async () => {
            await fixKey(questionIds[0], 'A')
            await Attempt.update({ status: 'ongoing', finishedAt: null, score: null }, { where: { id: citraAttemptId } })
        })

        // kunci soal 1 sedang diganti ke B, belum tersimpan
        const startFixing = async () => {
            const transaction = await sequelize.transaction()
            const question = await Question.findByPk(questionIds[0])

            await question.update({ correctAnswer: 'B' }, { transaction })
            await Attempt.findAll({ where: { examId: keyExamId }, lock: transaction.LOCK.NO_KEY_UPDATE, transaction })

            return transaction
        }

        test('student is being graded with the old key → recalculated too', async () => {
            const transaction = await sequelize.transaction()
            await Attempt.update({ status: 'finished', finishedAt: new Date(), score: 0 }, { where: { id: citraAttemptId }, transaction })

            const response = await sendDuring(transaction, fixKey(questionIds[0], 'B'))

            expect(response.body.totalRecalculated).toBe(3)
            expect(await scoreOf(citraAttemptId)).toBe(20)
        })

        test('student finishes while the key is being changed → graded with the new key', async () => {
            const transaction = await startFixing()
            const response = await sendDuring(transaction, finishExam(citraAttemptId, citraToken))

            expect(response.status).toBe(200)
            expect(await scoreOf(citraAttemptId)).toBe(20)
        })

        test('essay is scored while the key is being changed → new key is used', async () => {
            const essay = await Answer.findOne({ where: { attemptId: aisyahAttemptId, questionId: questionIds[2] } })
            const transaction = await startFixing()
            const response = await sendDuring(transaction, request(app).patch(`/answers/${essay.id}/score`).set('Authorization', guruToken).send({ score: 6 }))

            expect(response.body.attemptScore).toBe(100)
            expect(await scoreOf(aisyahAttemptId)).toBe(100)
        })
    })
})
