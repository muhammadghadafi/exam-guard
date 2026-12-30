const { sequelize, Class, Subject, User, Exam, ExamClass, Question, Attempt, Answer, Violation } = require('../models')
const { hash } = require('../helpers/bcrypt')
const { shuffleArray } = require('../helpers/shuffle')
const { calculateScore } = require('./scoreService')
const demoAttempts = require('../data/demoAttempts.json')

const minute = 60 * 1000
const day = 24 * 60 * minute

// proses isi ulang yang sedang berjalan (null kalau tidak ada)
let resetProcess = null

// salin data json supaya data asli tidak berubah, id dibuat ulang oleh database mulai dari 1
const readData = (fileName) => {
    const data = JSON.parse(JSON.stringify(require(`../data/${fileName}.json`)))

    data.forEach((el) => {
        delete el.id
    })

    return data
}

// pengaman: jangan sampai data asli sekolah terhapus karena DEMO_MODE salah dinyalakan
const checkDemoDatabase = () => {
    if (!/demo|test/.test(sequelize.config.database)) {
        throw new Error('DEMO_MODE hanya boleh dipakai dengan database yang namanya mengandung "demo"')
    }
}

// khusus versi demo online: semua data dihapus, lalu diisi data contoh lagi
const resetDemo = async () => {
    checkDemoDatabase()

    const now = Date.now()

    // password yang sama cukup di-hash sekali, supaya server demo cepat menyala
    const users = readData('users')
    const passwords = {}

    users.forEach((el) => {
        passwords[el.password] = passwords[el.password] || hash(el.password)
        el.password = passwords[el.password]
    })

    // siswa yang sudah mengerjakan ujian 1, supaya halaman Monitor dan Hasil tidak kosong
    demoAttempts.forEach((el) => {
        users.push({ name: el.name, username: el.username, password: passwords.siswa123, role: 'Siswa', classId: 1 })
    })

    // jadwal dihitung dari waktu sekarang, supaya ujian contoh selalu terbuka
    const exams = readData('exams')

    exams.forEach((el) => {
        el.startTime = new Date(now - 3 * 60 * minute)
        el.endTime = new Date(now + 30 * day)
    })

    const attempts = await sequelize.transaction(async (transaction) => {
        await sequelize.query('TRUNCATE "Violations", "Answers", "Attempts", "Questions", "ExamClasses", "Exams", "Users", "Subjects", "Classes", "Images" RESTART IDENTITY', { transaction })

        await Class.bulkCreate(readData('classes'), { transaction })
        await Subject.bulkCreate(readData('subjects'), { transaction })
        const createdUsers = await User.bulkCreate(users, { transaction })
        await Exam.bulkCreate(exams, { transaction })
        await ExamClass.bulkCreate(readData('examClasses'), { transaction })
        const createdQuestions = await Question.bulkCreate(readData('questions'), { transaction })

        const questions = createdQuestions.filter((el) => el.examId === 1)

        // startedAgo = mulai berapa menit lalu, workMinutes = lama mengerjakan,
        // violations.minute = menit ke berapa pelanggarannya, essayScore null = belum dinilai guru
        const newAttempts = demoAttempts.map((el) => {
            const startedAt = now - el.startedAgo * minute

            return {
                examId: 1,
                studentId: createdUsers.find((user) => user.username === el.username).id,
                startedAt,
                finishedAt: el.status === 'finished' ? startedAt + el.workMinutes * minute : null,
                status: el.status,
                violationCount: el.violations.length,
                questionOrder: shuffleArray(questions).map((question) => ({
                    questionId: question.id,
                    options: question.type === 'pg' ? shuffleArray(['A', 'B', 'C', 'D', 'E']) : []
                })),
                Answers: questions.map((question, index) => ({
                    questionId: question.id,
                    answer: el.answers[index],
                    score: question.type === 'essay' ? el.essayScore : null
                })).filter((answer) => answer.answer),
                Violations: el.violations.map((violation) => ({
                    type: violation.type,
                    createdAt: startedAt + violation.minute * minute
                }))
            }
        })

        return Attempt.bulkCreate(newAttempts, { include: [Answer, Violation], transaction })
    })

    // nilai dihitung dengan fungsi yang sama seperti ujian asli
    const finishedAttempts = attempts.filter((el) => el.status === 'finished')

    await Promise.all(finishedAttempts.map(async (attempt) => {
        const score = await calculateScore(attempt)
        await attempt.update({ score })
    }))
}

// dipanggil setiap ada pengunjung masuk (lihat demoLogin). data contoh diisi ulang kalau masih kosong,
// kalau sudah 30 menit tidak ada yang masuk, atau kalau umurnya sudah lewat 24 jam
const prepareDemo = async () => {
    checkDemoDatabase()

    // kelas contoh pertama: createdAt = kapan data diisi, updatedAt = kapan terakhir ada yang masuk
    const sample = await Class.findByPk(1)
    const now = Date.now()

    if (sample && now - sample.createdAt < day && now - sample.updatedAt < 30 * minute) {
        await Class.update({ name: sample.name }, { where: { id: 1 } })
        return
    }

    // pengunjung yang masuk bersamaan menunggu proses yang sama, supaya data tidak diisi dua kali
    if (!resetProcess) {
        resetProcess = resetDemo().finally(() => {
            resetProcess = null
        })
    }

    await resetProcess
}

module.exports = { checkDemoDatabase, resetDemo, prepareDemo }
