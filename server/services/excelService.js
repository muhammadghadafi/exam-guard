const ExcelJS = require('exceljs')
const crypto = require('crypto')
const { sequelize, User, Class } = require('../models')

// server demo lambat, jadi import di versi demo dibatasi 30 siswa
const maxImportRows = process.env.DEMO_MODE === 'true' ? 30 : 500

// tanpa huruf/angka yang mirip (l, o, 0, 1) supaya mudah diketik siswa
const passwordCharacters = 'abcdefghjkmnpqrstuvwxyz23456789'

const generatePassword = () => {
    let password = ''

    for (let i = 0; i < 6; i++) {
        password += passwordCharacters[crypto.randomInt(passwordCharacters.length)]
    }

    return password
}

const formatDate = (date) => {
    if (!date) {
        return '-'
    }

    return new Date(date).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
}

// header tebal + lebar kolom
const styleHeader = (sheet) => {
    sheet.getRow(1).font = { bold: true }
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } }
}

const createImportTemplate = async () => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Siswa')

    sheet.columns = [
        { header: 'NIS', key: 'username', width: 15 },
        { header: 'Nama', key: 'name', width: 30 },
        { header: 'Kelas', key: 'className', width: 15 },
        { header: 'Password (boleh kosong)', key: 'password', width: 25 }
    ]
    styleHeader(sheet)

    sheet.addRow({ username: '2024010', name: 'Contoh Nama Siswa', className: 'X IPA 1', password: '' })

    return workbook.xlsx.writeBuffer()
}

// baca Excel → validasi semua baris → simpan sekaligus (gagal 1 = batal semua)
const importStudents = async (buffer) => {
    const workbook = new ExcelJS.Workbook()

    try {
        await workbook.xlsx.load(buffer)
    } catch (err) {
        throw { name: "BadRequest", message: 'Invalid Excel file' }
    }

    const sheet = workbook.worksheets[0]

    if (!sheet || sheet.rowCount < 2) {
        throw { name: "BadRequest", message: 'Excel file is empty' }
    }

    if (sheet.rowCount - 1 > maxImportRows) {
        throw { name: "BadRequest", message: `Maximum ${maxImportRows} students per import` }
    }

    const classes = await Class.findAll()
    const rows = []
    const errors = []

    sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
            return
        }

        const username = row.getCell(1).text.trim()
        const name = row.getCell(2).text.trim()
        const className = row.getCell(3).text.trim()
        const password = row.getCell(4).text.trim()

        // baris kosong dilewati
        if (!username && !name && !className && !password) {
            return
        }

        const foundClass = classes.find((el) => el.name.toLowerCase() === className.toLowerCase())

        if (!username) {
            errors.push({ row: rowNumber, message: 'NIS is required' })
        }

        if (!name) {
            errors.push({ row: rowNumber, message: 'Name is required' })
        }

        if (!foundClass) {
            errors.push({ row: rowNumber, message: `Class "${className}" not found` })
        }

        if (password && password.length < 6) {
            errors.push({ row: rowNumber, message: 'Password must be at least 6 characters' })
        }

        if (username && rows.some((el) => el.username === username)) {
            errors.push({ row: rowNumber, message: `NIS ${username} is duplicated in this file` })
        }

        rows.push({
            rowNumber,
            username,
            name,
            className: foundClass ? foundClass.name : className,
            classId: foundClass ? foundClass.id : null,
            password: password || generatePassword()
        })
    })

    if (rows.length === 0) {
        throw { name: "BadRequest", message: 'Excel file is empty' }
    }

    const existingUsers = await User.findAll({
        where: { username: rows.map((el) => el.username).filter(Boolean) },
        attributes: ['username']
    })

    existingUsers.forEach((user) => {
        const row = rows.find((el) => el.username === user.username)
        errors.push({ row: row.rowNumber, message: `NIS ${user.username} already registered` })
    })

    if (errors.length > 0) {
        errors.sort((a, b) => a.row - b.row)
        throw { name: "BadRequest", message: 'Import failed, please fix the rows below', errors }
    }

    await sequelize.transaction(async (t) => {
        for (const row of rows) {
            await User.create({
                username: row.username,
                name: row.name,
                password: row.password,
                role: 'Siswa',
                classId: row.classId
            }, { transaction: t })
        }
    })

    return rows
}

// kartu login untuk dicetak admin (berisi password asli, hanya dibuat sekali saat import)
const createLoginCards = async (students) => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Kartu Login')

    sheet.columns = [
        { header: 'No', key: 'no', width: 6 },
        { header: 'NIS', key: 'username', width: 15 },
        { header: 'Nama', key: 'name', width: 30 },
        { header: 'Kelas', key: 'className', width: 15 },
        { header: 'Password', key: 'password', width: 15 }
    ]
    styleHeader(sheet)

    students.forEach((el, index) => {
        sheet.addRow({ no: index + 1, ...el })
    })

    return workbook.xlsx.writeBuffer()
}

const exportResults = async (exam, students) => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Nilai')

    sheet.columns = [
        { header: 'No', key: 'no', width: 6 },
        { header: 'NIS', key: 'username', width: 15 },
        { header: 'Nama', key: 'name', width: 30 },
        { header: 'Kelas', key: 'className', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Nilai', key: 'score', width: 10 },
        { header: 'Essay Belum Dinilai', key: 'pendingEssay', width: 20 },
        { header: 'Pelanggaran', key: 'violationCount', width: 13 },
        { header: 'Mulai', key: 'startedAt', width: 22 },
        { header: 'Selesai', key: 'finishedAt', width: 22 }
    ]
    styleHeader(sheet)

    const statusLabel = {
        ongoing: 'Mengerjakan',
        locked: 'Terkunci',
        finished: 'Selesai'
    }

    students.forEach((el, index) => {
        sheet.addRow({
            no: index + 1,
            username: el.username,
            name: el.name,
            className: el.className,
            status: el.attempt ? statusLabel[el.attempt.status] : 'Belum mulai',
            score: el.attempt && el.attempt.score !== null ? el.attempt.score : '-',
            pendingEssay: el.pendingEssay,
            violationCount: el.attempt ? el.attempt.violationCount : 0,
            startedAt: formatDate(el.attempt && el.attempt.startedAt),
            finishedAt: formatDate(el.attempt && el.attempt.finishedAt)
        })
    })

    // judul ujian di atas tabel
    sheet.insertRow(1, [exam.title])
    sheet.insertRow(2, [])
    sheet.getRow(1).font = { bold: true, size: 14 }

    return workbook.xlsx.writeBuffer()
}

module.exports = { createImportTemplate, importStudents, createLoginCards, exportResults }
