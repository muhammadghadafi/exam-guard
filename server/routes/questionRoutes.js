const express = require('express')
const router = express.Router()

const QuestionController = require('../controllers/questionController')
const { uploadImage } = require('../utils/multer')

router.put('/:id', uploadImage.single('image'), QuestionController.updateQuestion)
router.delete('/:id', QuestionController.deleteQuestion)

module.exports = router
