const crypto = require('crypto')
const { Op } = require('sequelize')
const { User, Class, Exam } = require('../models')
const { compare } = require('../helpers/bcrypt')
const { signToken } = require('../helpers/jwt')
const { getPagination } = require('../helpers/pagination')
const { createImportTemplate, importStudents, createLoginCards } = require('../services/excelService')
const { prepareDemo } = require('../services/demoService')

const excelContentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// hash palsu: dipakai saat username tidak ada, supaya waktu respons sama dengan password salah
// (mencegah orang menebak NIS yang terdaftar dari lama respons)
const dummyHash = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8.Yb4uS7Rz1Ux8Yt3E5XzG3L4Q6v1K'

class UserController {
    static async login(req, res, next) {
        try {
            const { username, password } = req.body

            if (!username || !password) {
                throw { name: "BadRequest", message: 'Username and password are required' }
            }

            if (typeof username !== 'string' || typeof password !== 'string') {
                throw { name: "BadRequest", message: 'Username and password must be text' }
            }

            const user = await User.scope('withPassword').findOne({ where: { username } })

            const isPasswordValid = compare(password, user ? user.password : dummyHash)

            if (!user || !isPasswordValid) {
                throw { name: "LoginError" }
            }

            const access_token = signToken({ id: user.id })

            res.status(200).json({
                message: 'Success login',
                access_token,
                user: {
                    id: user.id,
                    name: user.name,
                    username: user.username,
                    role: user.role,
                    classId: user.classId
                }
            })
        } catch (err) {
            next(err)
        }
    }

    // khusus versi demo: pengunjung masuk sesuai role yang dipilih, tanpa password
    static async demoLogin(req, res, next) {
        try {
            const { role } = req.body

            if (process.env.DEMO_MODE !== 'true') {
                throw { name: "NotFound" }
            }

            await prepareDemo()

            let user = null

            // setiap pengunjung dapat akun siswa baru, jadi selalu bisa mengerjakan ujian dari awal
            // nomor acak dipakai juga sebagai id, supaya token login lama tidak cocok dengan akun pengunjung lain
            if (role === 'Siswa') {
                const number = crypto.randomInt(100000, 1000000)

                user = await User.create({
                    id: number,
                    name: `Siswa Demo ${number}`,
                    username: `demo${number}`,
                    password: crypto.randomUUID(),
                    role: 'Siswa',
                    classId: 1
                })
            }

            if (role === 'Guru' || role === 'Admin') {
                user = await User.findOne({ where: { role }, order: [['id', 'ASC']] })
            }

            if (!user) {
                throw { name: "BadRequest", message: 'Role must be Admin, Guru, or Siswa' }
            }

            const access_token = signToken({ id: user.id })

            res.status(200).json({
                message: 'Success login',
                access_token,
                user: {
                    id: user.id,
                    name: user.name,
                    username: user.username,
                    role: user.role,
                    classId: user.classId
                }
            })
        } catch (err) {
            next(err)
        }
    }

    static async readUser(req, res, next) {
        try {
            const { search, role, classId } = req.query
            const { limit, offset, currentPage } = getPagination(req.query)

            const where = {}

            if (search) {
                where[Op.or] = [
                    { name: { [Op.iLike]: `%${search}%` } },
                    { username: { [Op.iLike]: `%${search}%` } }
                ]
            }

            if (role) {
                where.role = role
            }

            if (classId) {
                where.classId = classId
            }

            const { count, rows } = await User.findAndCountAll({
                where,
                limit,
                offset,
                order: [['role', 'ASC'], ['name', 'ASC']],
                attributes: {
                    exclude: ['password', 'createdAt', 'updatedAt']
                },
                include: {
                    model: Class,
                    attributes: ['id', 'name']
                }
            })

            res.status(200).json({
                message: 'Success read users',
                users: rows,
                totalUsers: count,
                totalPages: Math.ceil(count / limit),
                currentPage
            })
        } catch (err) {
            next(err)
        }
    }

    static async readUserById(req, res, next) {
        try {
            const { id } = req.params
            const user = await User.findByPk(id, {
                attributes: {
                    exclude: ['password', 'createdAt', 'updatedAt']
                },
                include: {
                    model: Class,
                    attributes: ['id', 'name']
                }
            })

            if (!user) {
                throw { name: "NotFound" }
            }

            res.status(200).json({
                message: `Success read user with id ${id}`,
                user
            })
        } catch (err) {
            next(err)
        }
    }

    static async addUser(req, res, next) {
        try {
            const { name, username, password, role, classId } = req.body

            const user = await User.create({
                name,
                username,
                password,
                role,
                classId: role === 'Siswa' || !role ? classId : null
            })

            delete user.dataValues.password
            delete user.dataValues.createdAt
            delete user.dataValues.updatedAt

            res.status(201).json({
                message: 'Success create new user',
                user
            })
        } catch (err) {
            next(err)
        }
    }

    static async readImportTemplate(req, res, next) {
        try {
            const buffer = await createImportTemplate()

            res.setHeader('Content-Type', excelContentType)
            res.setHeader('Content-Disposition', 'attachment; filename="template-import-siswa.xlsx"')
            res.status(200).send(Buffer.from(buffer))
        } catch (err) {
            next(err)
        }
    }

    // sukses → langsung download Excel kartu login (NIS + password) untuk dicetak
    static async importUser(req, res, next) {
        try {
            if (!req.file) {
                throw { name: "BadRequest", message: 'Please upload an Excel file' }
            }

            const students = await importStudents(req.file.buffer)
            const buffer = await createLoginCards(students.map((el) => ({
                username: el.username,
                name: el.name,
                className: el.className,
                password: el.password
            })))

            res.setHeader('Content-Type', excelContentType)
            res.setHeader('Content-Disposition', `attachment; filename="kartu-login-${Date.now()}.xlsx"`)
            res.setHeader('X-Total-Imported', students.length)
            res.status(201).send(Buffer.from(buffer))
        } catch (err) {
            next(err)
        }
    }

    static async updateUser(req, res, next) {
        try {
            const { id } = req.params
            const { userId } = req.loginInfo
            const { name, username, password, role, classId } = req.body

            const user = await User.findByPk(id)

            if (!user) {
                throw { name: "NotFound" }
            }

            // supaya admin tidak tanpa sengaja kehilangan akses admin
            if (user.id === userId && role !== user.role) {
                throw { name: "BadRequest", message: 'You cannot change your own role' }
            }

            const updatedData = {
                name,
                username,
                role,
                classId: role === 'Siswa' ? classId : null
            }

            // password hanya diganti kalau diisi (reset password)
            if (password) {
                updatedData.password = password
            }

            await user.update(updatedData)

            delete user.dataValues.password
            delete user.dataValues.createdAt
            delete user.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit user with id ${id}`,
                user
            })
        } catch (err) {
            next(err)
        }
    }

    static async deleteUser(req, res, next) {
        try {
            const { id } = req.params
            const { userId } = req.loginInfo

            const user = await User.findByPk(id)

            if (!user) {
                throw { name: "NotFound" }
            }

            if (user.id === userId) {
                throw { name: "BadRequest", message: 'You cannot delete your own account' }
            }

            const totalExams = await Exam.count({ where: { teacherId: id } })

            if (totalExams > 0) {
                throw { name: "BadRequest", message: 'User still has exams' }
            }

            await user.destroy()

            res.status(200).json({
                message: `Success delete user with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = UserController
