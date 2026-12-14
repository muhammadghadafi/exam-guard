const { sequelize } = require('../models')
const { hash } = require('../helpers/bcrypt')
const { signToken } = require('../helpers/jwt')

// urutan hapus: tabel anak dulu
const tables = ['Violations', 'Answers', 'Attempts', 'Questions', 'ExamClasses', 'Exams', 'Users', 'Subjects', 'Classes']

// salin data json supaya data asli tidak berubah
const readData = (fileName) => {
    const data = JSON.parse(JSON.stringify(require(`../data/${fileName}.json`)))

    data.forEach((el) => {
        delete el.id
        el.updatedAt = el.createdAt = new Date()
    })

    return data
}

const resetDatabase = async () => {
    const queryInterface = sequelize.getQueryInterface()

    for (const table of tables) {
        await queryInterface.bulkDelete(table, null, { truncate: true, cascade: true, restartIdentity: true })
    }

    const users = readData('users')
    users.forEach((el) => {
        el.password = hash(el.password)
    })

    // jadwal ujian dibuat relatif ke hari ini supaya test tidak kedaluwarsa
    const exams = readData('exams')
    exams.forEach((el) => {
        el.startTime = new Date(Date.now() - 24 * 60 * 60 * 1000)
        el.endTime = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    })

    await queryInterface.bulkInsert('Classes', readData('classes'))
    await queryInterface.bulkInsert('Subjects', readData('subjects'))
    await queryInterface.bulkInsert('Users', users)
    await queryInterface.bulkInsert('Exams', exams)
    await queryInterface.bulkInsert('ExamClasses', readData('examClasses'))
    await queryInterface.bulkInsert('Questions', readData('questions'))
}

// id sesuai data/users.json
const userIds = {
    admin: 1,
    guruSiti: 2,
    guruAndi: 3,
    aisyah: 4,
    bagas: 5,
    citra: 6,
    dimas: 7,
    gita: 10
}

const tokenOf = (userId) => `Bearer ${signToken({ id: userId })}`

module.exports = { resetDatabase, userIds, tokenOf }
