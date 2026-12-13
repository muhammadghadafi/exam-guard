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

describe('GET /classes', () => {
    test('admin & guru can read classes', async () => {
        const admin = await request(app).get('/classes').set('Authorization', adminToken)
        const guru = await request(app).get('/classes').set('Authorization', guruToken)

        expect(admin.status).toBe(200)
        expect(guru.status).toBe(200)
        expect(guru.body.classes).toHaveLength(3)
        expect(guru.body.classes[0]).not.toHaveProperty('createdAt')
    })

    test('siswa → 403', async () => {
        const response = await request(app).get('/classes').set('Authorization', siswaToken)

        expect(response.status).toBe(403)
    })

    test('no token → 401', async () => {
        const response = await request(app).get('/classes')

        expect(response.status).toBe(401)
    })
})

describe('POST, PUT, DELETE /classes', () => {
    let classId

    test('create → 201', async () => {
        const response = await request(app).post('/classes').set('Authorization', adminToken).send({ name: 'X IPS 2' })

        expect(response.status).toBe(201)
        expect(response.body.class.name).toBe('X IPS 2')
        classId = response.body.class.id
    })

    test('guru create → 403', async () => {
        const response = await request(app).post('/classes').set('Authorization', guruToken).send({ name: 'X IPS 9' })

        expect(response.status).toBe(403)
    })

    test('empty name → 400', async () => {
        const response = await request(app).post('/classes').set('Authorization', adminToken).send({ name: '' })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Class name is required')
    })

    test('duplicate name → 400', async () => {
        const response = await request(app).post('/classes').set('Authorization', adminToken).send({ name: 'X IPS 2' })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Class name already exists')
    })

    test('update → 200', async () => {
        const response = await request(app).put(`/classes/${classId}`).set('Authorization', adminToken).send({ name: 'X IPS 3' })

        expect(response.status).toBe(200)
        expect(response.body.class.name).toBe('X IPS 3')
    })

    test('update not found → 404', async () => {
        const response = await request(app).put('/classes/999').set('Authorization', adminToken).send({ name: 'a' })

        expect(response.status).toBe(404)
    })

    test('delete class that has students → 400', async () => {
        const response = await request(app).delete('/classes/1').set('Authorization', adminToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Class still has students')
    })

    test('delete invalid id → 400', async () => {
        const response = await request(app).delete('/classes/abc').set('Authorization', adminToken)

        expect(response.status).toBe(400)
    })

    test('delete → 200', async () => {
        const response = await request(app).delete(`/classes/${classId}`).set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.message).toBe(`Success delete class with id ${classId}`)
    })
})
