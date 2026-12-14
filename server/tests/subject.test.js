process.env.NODE_ENV = 'test'

const request = require('supertest')
const app = require('../app')
const { sequelize } = require('../models')
const { resetDatabase, userIds, tokenOf } = require('./seedTest')

const adminToken = tokenOf(userIds.admin)
const guruToken = tokenOf(userIds.guruSiti)
const siswaToken = tokenOf(userIds.aisyah)

beforeAll(async () => {
    await resetDatabase()
})

afterAll(async () => {
    await sequelize.close()
})

describe('GET /subjects', () => {
    test('guru can read subjects sorted by name', async () => {
        const response = await request(app).get('/subjects').set('Authorization', guruToken)

        expect(response.status).toBe(200)
        expect(response.body.subjects).toHaveLength(4)
        expect(response.body.subjects[0].name).toBe('Bahasa Indonesia')
    })

    test('siswa → 403', async () => {
        const response = await request(app).get('/subjects').set('Authorization', siswaToken)

        expect(response.status).toBe(403)
    })
})

describe('POST, PUT, DELETE /subjects', () => {
    let subjectId

    test('create → 201', async () => {
        const response = await request(app).post('/subjects').set('Authorization', adminToken).send({ name: 'Kimia' })

        expect(response.status).toBe(201)
        subjectId = response.body.subject.id
    })

    test('guru create → 403', async () => {
        const response = await request(app).post('/subjects').set('Authorization', guruToken).send({ name: 'Biologi' })

        expect(response.status).toBe(403)
    })

    test('empty name → 400', async () => {
        const response = await request(app).post('/subjects').set('Authorization', adminToken).send({})

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Subject name is required')
    })

    test('duplicate name → 400', async () => {
        const response = await request(app).post('/subjects').set('Authorization', adminToken).send({ name: 'Kimia' })

        expect(response.status).toBe(400)
    })

    test('update → 200', async () => {
        const response = await request(app).put(`/subjects/${subjectId}`).set('Authorization', adminToken).send({ name: 'Kimia Dasar' })

        expect(response.status).toBe(200)
        expect(response.body.subject.name).toBe('Kimia Dasar')
    })

    test('update not found → 404', async () => {
        const response = await request(app).put('/subjects/999').set('Authorization', adminToken).send({ name: 'a' })

        expect(response.status).toBe(404)
    })

    test('delete subject that has exams → 400', async () => {
        const response = await request(app).delete('/subjects/1').set('Authorization', adminToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Subject still has exams')
    })

    test('delete → 200', async () => {
        const response = await request(app).delete(`/subjects/${subjectId}`).set('Authorization', adminToken)

        expect(response.status).toBe(200)
    })
})
