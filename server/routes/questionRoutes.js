const express = require('express')
const router = express.Router()

const QuestionController = require('../controllers/questionController')
const demoGuard = require('../middlewares/demoGuard')
const { uploadImage } = require('../utils/multer')

router.put('/:id', demoGuard('questions'), uploadImage.single('image'), QuestionController.updateQuestion)
router.patch('/:id/answer-key', demoGuard('questions'), QuestionController.updateAnswerKey)
router.delete('/:id', demoGuard('questions'), QuestionController.deleteQuestion)

module.exports = router
