const { Question, Answer, Attempt, sequelize } = require('../models')
const { emitAttemptUpdate } = require('../utils/socket')

// jawaban terakhir boleh datang terlambat 30 detik, karena WiFi lambat atau semua siswa selesai bersamaan
const lateTolerance = 30 * 1000

// batas waktu siswa: mana yang lebih dulu, waktu mulai + durasi atau jam tutup ujian
const getDeadline = (attempt, exam, tolerance = 0) => {
    const durationEnd = new Date(attempt.startedAt).getTime() + exam.duration * 60 * 1000
    const examEnd = new Date(exam.endTime).getTime()

    return new Date(Math.min(durationEnd, examEnd) + tolerance)
}

// nilai akhir 0-100. PG dinilai otomatis (skor per jawaban PG ikut disimpan),
// essay pakai skor dari guru (belum dinilai = 0)
const calculateScore = async (attempt, transaction) => {
    const questions = await Question.findAll({ where: { examId: attempt.examId }, transaction })
    const answers = await Answer.findAll({ where: { attemptId: attempt.id }, transaction })

    const scoredAnswers = []
    let totalPoint = 0
    let earnedPoint = 0

    for (const question of questions) {
        totalPoint += question.point

        const answer = answers.find((el) => el.questionId === question.id)

        if (!answer) {
            continue
        }

        if (question.type === 'pg') {
            const score = answer.answer === question.correctAnswer ? question.point : 0
            scoredAnswers.push({ ...answer.dataValues, score })
            earnedPoint += score
        } else {
            earnedPoint += answer.score || 0
        }
    }

    // skor PG disimpan sekaligus, supaya tetap cepat saat banyak siswa selesai bersamaan
    await Answer.bulkCreate(scoredAnswers, { updateOnDuplicate: ['score'], transaction })

    if (totalPoint === 0) {
        return 0
    }

    return Math.round((earnedPoint / totalPoint) * 10000) / 100
}

// baris attempt dikunci, supaya siswa tidak dinilai dengan kunci lama saat guru sedang membetulkan kunci jawaban
const finishAttempt = async (attempt, finishedAt = new Date()) => {
    await sequelize.transaction(async (transaction) => {
        await Attempt.findByPk(attempt.id, { lock: transaction.LOCK.NO_KEY_UPDATE, transaction })

        const score = await calculateScore(attempt, transaction)

        await attempt.update({
            status: 'finished',
            finishedAt,
            score
        }, { transaction })
    })

    emitAttemptUpdate(attempt)

    return attempt
}

// attempt yang waktunya sudah habis tapi siswa belum menekan selesai → ditutup & dinilai
const finishExpiredAttempts = async (attempts, exam) => {
    const now = new Date()

    for (const attempt of attempts) {
        if (attempt.status === 'ongoing' && now > getDeadline(attempt, exam, lateTolerance)) {
            await finishAttempt(attempt, getDeadline(attempt, exam))
        }
    }
}

module.exports = { lateTolerance, getDeadline, calculateScore, finishAttempt, finishExpiredAttempts }
