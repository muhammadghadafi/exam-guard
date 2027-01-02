const { Answer, Question, Attempt, Exam, sequelize } = require('../models')
const { calculateScore } = require('../services/scoreService')

class AnswerController {
    static async updateAnswerScore(req, res, next) {
        try {
            const { id } = req.params
            const { userId, role } = req.loginInfo
            const { score } = req.body

            const answer = await Answer.findByPk(id, {
                include: [
                    { model: Question },
                    { model: Attempt, include: Exam }
                ]
            })

            if (!answer) {
                throw { name: "NotFound" }
            }

            if (role !== 'Admin' && answer.Attempt.Exam.teacherId !== userId) {
                throw { name: "Forbidden" }
            }

            if (answer.Question.type !== 'essay') {
                throw { name: "BadRequest", message: 'Only essay answers can be scored manually' }
            }

            if (answer.Attempt.status !== 'finished') {
                throw { name: "BadRequest", message: 'Attempt is not finished yet' }
            }

            const parsedScore = Number(score)
            const maxScore = answer.Question.point

            if (score === null || score === '' || typeof score === 'boolean' || Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > maxScore) {
                throw { name: "BadRequest", message: `Score must be between 0 and ${maxScore}` }
            }

            // nilai akhir dihitung ulang setelah essay dinilai
            // baris attempt dikunci, supaya tetap benar kalau kunci jawaban sedang dibetulkan di saat yang sama
            const attemptScore = await sequelize.transaction(async (transaction) => {
                const attempt = await Attempt.findByPk(answer.attemptId, { lock: transaction.LOCK.NO_KEY_UPDATE, transaction })

                await answer.update({ score: parsedScore }, { transaction })

                const finalScore = await calculateScore(attempt, transaction)
                await attempt.update({ score: finalScore }, { transaction })

                return finalScore
            })

            res.status(200).json({
                message: `Success score answer with id ${id}`,
                answer: {
                    id: answer.id,
                    questionId: answer.questionId,
                    score: answer.score
                },
                attemptScore
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = AnswerController
