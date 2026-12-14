const express = require('express')
const router = express.Router()

const AnswerController = require('../controllers/answerController')

router.patch('/:id/score', AnswerController.updateAnswerScore)

module.exports = router
