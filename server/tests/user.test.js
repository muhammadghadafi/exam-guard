process.env.NODE_ENV = 'test'

const request = require('supertest')
const ExcelJS = require('exceljs')
const jwt = require('jsonwebtoken')
const app = require('../app')
const { sequelize, User } = require('../models')
const { resetDatabase, userIds, tokenOf } = require('./seedTest')

const adminToken = tokenOf(userIds.admin)
const guruToken = tokenOf(userIds.guruSiti)
const siswaToken = tokenOf(userIds.aisyah)

// baca response file (Excel) sebagai buffer
const binaryParser = (res, cb) => {
    const data = []
    res.on('data', (chunk) => data.push(chunk))
    res.on('end', () => cb(null, Buffer.concat(data)))
}

const createExcel = async (rows) => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Siswa')
    sheet.addRow(['NIS', 'Nama', 'Kelas', 'Password'])
    rows.forEach((row) => sheet.addRow(row))
    return Buffer.from(await workbook.xlsx.writeBuffer())
}

const readExcel = async (buffer) => {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const rows = []
    workbook.worksheets[0].eachRow((row) => rows.push(row.values.slice(1).map((el) => String(el))))
    return rows
}

const excelOptions = { filename: 'siswa.xlsx', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }

beforeAll(async () => {
    await resetDatabase()
})

afterAll(async () => {
    await sequelize.close()
})

describe('POST /users/login', () => {
    test('success login admin, return access_token without password', async () => {
        const response = await request(app).post('/users/login').send({ username: 'admin', password: 'admin123' })

        expect(response.status).toBe(200)
        expect(response.body).toHaveProperty('access_token', expect.any(String))
        expect(response.body.user).toMatchObject({ username: 'admin', role: 'Admin' })
        expect(JSON.stringify(response.body)).not.toContain('password')
    })

    test('success login siswa, return classId', async () => {
        const response = await request(app).post('/users/login').send({ username: '2024001', password: 'siswa123' })

        expect(response.status).toBe(200)
        expect(response.body.user).toMatchObject({ role: 'Siswa', classId: 1 })
    })

    test('wrong password → 401', async () => {
        const response = await request(app).post('/users/login').send({ username: 'admin', password: 'salah123' })

        expect(response.status).toBe(401)
        expect(response.body.message).toBe('invalid username or email or password')
    })

    test('wrong username → 401 with same message', async () => {
        const response = await request(app).post('/users/login').send({ username: 'nobody', password: 'salah123' })

        expect(response.status).toBe(401)
        expect(response.body.message).toBe('invalid username or email or password')
    })

    test('empty body → 400', async () => {
        const response = await request(app).post('/users/login').send({})

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Username and password are required')
    })

    test('body not json (text/plain) → 400, not 500', async () => {
        const response = await request(app).post('/users/login').set('Content-Type', 'text/plain').send('username=admin')

        expect(response.status).toBe(400)
    })

    test('body too large → 413', async () => {
        const response = await request(app).post('/users/login').send({ username: 'a'.repeat(200000), password: 'x' })

        expect(response.status).toBe(413)
        expect(response.body.message).toBe('Request body is too large')
    })

    test('username as object (injection) → 400', async () => {
        const response = await request(app).post('/users/login').send({ username: { $ne: 'x' }, password: 'a' })

        expect(response.status).toBe(400)
    })

    test('11th failed login → 429, other user still can login', async () => {
        for (let i = 0; i < 10; i++) {
            const response = await request(app).post('/users/login').send({ username: '2022003', password: 'salah123' })
            expect(response.status).toBe(401)
        }

        const blocked = await request(app).post('/users/login').send({ username: '2022003', password: 'siswa123' })
        expect(blocked.status).toBe(429)
        expect(blocked.body.message).toBe('Too many login attempts, please try again in 15 minutes')

        const otherUser = await request(app).post('/users/login').send({ username: '2022002', password: 'siswa123' })
        expect(otherUser.status).toBe(200)
    })
})

describe('authentication', () => {
    test('no token → 401', async () => {
        const response = await request(app).get('/users')

        expect(response.status).toBe(401)
        expect(response.body.message).toBe('Please login first')
    })

    test('invalid token → 401', async () => {
        const response = await request(app).get('/users').set('Authorization', 'Bearer abc')

        expect(response.status).toBe(401)
    })

    test('expired token → 401', async () => {
        const expiredToken = jwt.sign({ id: userIds.admin }, process.env.SECRET_KEY, { expiresIn: -10 })
        const response = await request(app).get('/users').set('Authorization', `Bearer ${expiredToken}`)

        expect(response.status).toBe(401)
    })

    test('unknown route with token → 404 json', async () => {
        const response = await request(app).get('/tidak-ada').set('Authorization', adminToken)

        expect(response.status).toBe(404)
        expect(response.body.message).toBe('Data not found')
    })

    test('token of deleted user → 401', async () => {
        const response = await request(app).get('/users').set('Authorization', tokenOf(999))

        expect(response.status).toBe(401)
    })
})

describe('GET /users', () => {
    test('admin read users with pagination, no password', async () => {
        const response = await request(app).get('/users').set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.users).toHaveLength(10)
        expect(response.body).toMatchObject({ totalUsers: 12, totalPages: 2, currentPage: 1 })
        expect(JSON.stringify(response.body)).not.toContain('password')
    })

    test('search by name', async () => {
        const response = await request(app).get('/users?search=aisyah').set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.totalUsers).toBe(1)
    })

    test('filter by role & classId', async () => {
        const response = await request(app).get('/users?role=Siswa&classId=2').set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.totalUsers).toBe(3)
    })

    test('invalid page → 400', async () => {
        const response = await request(app).get('/users?page=-1').set('Authorization', adminToken)

        expect(response.status).toBe(400)
    })

    test('invalid classId → 400', async () => {
        const response = await request(app).get('/users?classId=abc').set('Authorization', adminToken)

        expect(response.status).toBe(400)
    })

    test('guru → 403', async () => {
        const response = await request(app).get('/users').set('Authorization', guruToken)

        expect(response.status).toBe(403)
    })

    test('siswa → 403', async () => {
        const response = await request(app).get('/users').set('Authorization', siswaToken)

        expect(response.status).toBe(403)
    })
})

describe('GET /users/:id', () => {
    test('success with class', async () => {
        const response = await request(app).get('/users/4').set('Authorization', adminToken)

        expect(response.status).toBe(200)
        expect(response.body.user.Class.name).toBe('X IPA 1')
        expect(response.body.user).not.toHaveProperty('password')
    })

    test('not found → 404', async () => {
        const response = await request(app).get('/users/999').set('Authorization', adminToken)

        expect(response.status).toBe(404)
    })
})

describe('POST /users, PUT /users/:id, DELETE /users/:id', () => {
    let newUserId

    test('add siswa → 201, no password', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken)
            .send({ name: 'Joko Susilo', username: '2024099', password: 'siswa123', role: 'Siswa', classId: 1 })

        expect(response.status).toBe(201)
        expect(response.body.user).not.toHaveProperty('password')
        newUserId = response.body.user.id

        const user = await User.scope('withPassword').findByPk(newUserId)
        expect(user.password).not.toBe('siswa123')
    })

    test('add guru → classId ignored', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken)
            .send({ name: 'Guru Baru', username: 'guru.baru', password: 'guru123', role: 'Guru', classId: 1 })

        expect(response.status).toBe(201)
        expect(response.body.user.classId).toBeNull()
    })

    test('empty body → 400 with errors', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken).send({})

        expect(response.status).toBe(400)
        expect(response.body.errors.length).toBeGreaterThan(0)
    })

    test('duplicate username → 400', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken)
            .send({ name: 'Joko', username: '2024099', password: 'siswa123', role: 'Siswa', classId: 1 })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Username already taken')
    })

    test('siswa without class → 400', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken)
            .send({ name: 'X', username: 'x1', password: 'siswa123', role: 'Siswa' })

        expect(response.status).toBe(400)
        expect(response.body.errors[0].message).toBe('Class is required for student')
    })

    test('invalid role → 400', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken)
            .send({ name: 'X', username: 'x2', password: 'siswa123', role: 'Raja' })

        expect(response.status).toBe(400)
    })

    test('short password → 400', async () => {
        const response = await request(app).post('/users').set('Authorization', adminToken)
            .send({ name: 'X', username: 'x3', password: '123', role: 'Guru' })

        expect(response.status).toBe(400)
    })

    test('edit without password → old password still works', async () => {
        const response = await request(app).put(`/users/${newUserId}`).set('Authorization', adminToken)
            .send({ name: 'Joko S', username: '2024099', role: 'Siswa', classId: 2 })

        expect(response.status).toBe(200)
        expect(response.body.user).toMatchObject({ name: 'Joko S', classId: 2 })
        expect(response.body.user).not.toHaveProperty('password')

        const login = await request(app).post('/users/login').send({ username: '2024099', password: 'siswa123' })
        expect(login.status).toBe(200)
    })

    test('reset password', async () => {
        const response = await request(app).put(`/users/${newUserId}`).set('Authorization', adminToken)
            .send({ name: 'Joko S', username: '2024099', password: 'baru1234', role: 'Siswa', classId: 2 })

        expect(response.status).toBe(200)

        const login = await request(app).post('/users/login').send({ username: '2024099', password: 'baru1234' })
        expect(login.status).toBe(200)
    })

    test('edit not found → 404', async () => {
        const response = await request(app).put('/users/999').set('Authorization', adminToken).send({ name: 'a' })

        expect(response.status).toBe(404)
    })

    test('change own role → 400', async () => {
        const response = await request(app).put(`/users/${userIds.admin}`).set('Authorization', adminToken)
            .send({ name: 'Budi Santoso', username: 'admin', role: 'Siswa', classId: 1 })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('You cannot change your own role')
    })

    test('edit own name (role unchanged) → 200', async () => {
        const response = await request(app).put(`/users/${userIds.admin}`).set('Authorization', adminToken)
            .send({ name: 'Budi Santoso, S.Kom', username: 'admin', role: 'Admin' })

        expect(response.status).toBe(200)
    })

    test('delete own account → 400', async () => {
        const response = await request(app).delete(`/users/${userIds.admin}`).set('Authorization', adminToken)

        expect(response.status).toBe(400)
    })

    test('delete guru that has exams → 400', async () => {
        const response = await request(app).delete(`/users/${userIds.guruSiti}`).set('Authorization', adminToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('User still has exams')
    })

    test('delete user → 200, then 404', async () => {
        const response = await request(app).delete(`/users/${newUserId}`).set('Authorization', adminToken)
        expect(response.status).toBe(200)

        const again = await request(app).delete(`/users/${newUserId}`).set('Authorization', adminToken)
        expect(again.status).toBe(404)
    })
})

describe('Import siswa from Excel', () => {
    test('download template', async () => {
        const response = await request(app).get('/users/import/template').set('Authorization', adminToken)
            .buffer(true).parse(binaryParser)

        expect(response.status).toBe(200)
        expect(response.headers['content-disposition']).toContain('template-import-siswa.xlsx')

        const rows = await readExcel(response.body)
        expect(rows[0]).toEqual(['NIS', 'Nama', 'Kelas', 'Password (boleh kosong)'])
    })

    test('valid file → 201, return login cards with generated password', async () => {
        const file = await createExcel([
            [2024101, 'Rina Marlina', 'x ipa 1', 'rina1234'],
            ['2024102', 'Sandi Kurnia', 'X IPA 1', ''],
            [],
            ['2023101', 'Tono Hartono', 'XI IPS 1', '']
        ])

        const response = await request(app).post('/users/import').set('Authorization', adminToken)
            .attach('file', file, excelOptions).buffer(true).parse(binaryParser)

        expect(response.status).toBe(201)
        expect(response.headers['x-total-imported']).toBe('3')

        const rows = await readExcel(response.body)
        expect(rows).toHaveLength(4)
        expect(rows[1][4]).toBe('rina1234')
        expect(rows[2][4]).toMatch(/^[a-z2-9]{6}$/)

        const login = await request(app).post('/users/login').send({ username: '2024102', password: rows[2][4] })
        expect(login.status).toBe(200)
        expect(login.body.user).toMatchObject({ role: 'Siswa', classId: 1 })
    })

    test('invalid rows → 400 with row errors, nothing saved', async () => {
        const totalBefore = await User.count()
        const file = await createExcel([
            ['2024201', 'A', 'X IPA 9', ''],
            ['', 'B', 'X IPA 1', ''],
            ['2024203', '', 'X IPA 1', '123'],
            ['2024204', 'D', 'X IPA 1', ''],
            ['2024204', 'E', 'X IPA 1', ''],
            ['2024001', 'F', 'X IPA 1', '']
        ])

        const response = await request(app).post('/users/import').set('Authorization', adminToken).attach('file', file, excelOptions)

        expect(response.status).toBe(400)
        expect(response.body.errors).toEqual([
            { row: 2, message: 'Class "X IPA 9" not found' },
            { row: 3, message: 'NIS is required' },
            { row: 4, message: 'Name is required' },
            { row: 4, message: 'Password must be at least 6 characters' },
            { row: 6, message: 'NIS 2024204 is duplicated in this file' },
            { row: 7, message: 'NIS 2024001 already registered' }
        ])
        expect(await User.count()).toBe(totalBefore)
    })

    test('no file → 400', async () => {
        const response = await request(app).post('/users/import').set('Authorization', adminToken)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Please upload an Excel file')
    })

    test('not xlsx → 400', async () => {
        const response = await request(app).post('/users/import').set('Authorization', adminToken)
            .attach('file', Buffer.from('hello'), { filename: 'siswa.csv', contentType: 'text/csv' })

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Only .xlsx files are allowed')
    })

    test('broken xlsx → 400', async () => {
        const response = await request(app).post('/users/import').set('Authorization', adminToken)
            .attach('file', Buffer.from('not a zip'), excelOptions)

        expect(response.status).toBe(400)
        expect(response.body.message).toBe('Invalid Excel file')
    })

    test('guru → 403', async () => {
        const file = await createExcel([['2024301', 'A', 'X IPA 1', '']])
        const response = await request(app).post('/users/import').set('Authorization', guruToken).attach('file', file, excelOptions)

        expect(response.status).toBe(403)
    })
})
