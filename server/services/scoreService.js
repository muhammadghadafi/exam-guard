const { Question, Answer } = require('../models')
const { emitAttemptUpdate } = require('../utils/socket')

// batas waktu siswa: mana yang lebih dulu, waktu mulai + durasi atau jam tutup ujian
const getDeadline = (attempt, exam) => {
    const durationEnd = new Date(attempt.startedAt).getTime() + exam.duration * 60 * 1000
    const examEnd = new Date(exam.endTime).getTime()

    return new Date(Math.min(durationEnd, examEnd))
}

// nilai akhir 0-100. PG dinilai otomatis (skor per jawaban PG ikut disimpan),
// essay pakai skor dari guru (belum dinilai = 0)
const calculateScore = async (attempt) => {
    const questions = await Question.findAll({ where: { examId: attempt.examId } })
    const answers = await Answer.findAll({ where: { attemptId: attempt.id } })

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
            await answer.update({ score })
            earnedPoint += score
        } else {
            earnedPoint += answer.score || 0
        }
    }

    if (totalPoint === 0) {
        return 0
    }

    return Math.round((earnedPoint / totalPoint) * 10000) / 100
}

const finishAttempt = async (attempt) => {
    const score = await calculateScore(attempt)

    await attempt.update({
        status: 'finished',
        finishedAt: new Date(),
        score
    })

    emitAttemptUpdate(attempt)

    return attempt
}

// attempt yang waktunya sudah habis tapi siswa belum menekan selesai → ditutup & dinilai
const finishExpiredAttempts = async (attempts, exam) => {
    const now = new Date()

    for (const attempt of attempts) {
        if (attempt.status === 'ongoing' && now > getDeadline(attempt, exam)) {
            await finishAttempt(attempt)
        }
    }
}

module.exports = { getDeadline, calculateScore, finishAttempt, finishExpiredAttempts }
