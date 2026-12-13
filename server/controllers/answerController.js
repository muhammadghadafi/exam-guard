const { Answer, Question, Attempt, Exam } = require('../models')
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

            await answer.update({ score: parsedScore })

            // nilai akhir dihitung ulang setelah essay dinilai
            const attemptScore = await calculateScore(answer.Attempt)
            await answer.Attempt.update({ score: attemptScore })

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
