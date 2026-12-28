const express = require('express')
const router = express.Router()

const ExamController = require('../controllers/examController')
const QuestionController = require('../controllers/questionController')
const AttemptController = require('../controllers/attemptController')
const examOwner = require('../middlewares/examOwner')
const { uploadImage, uploadWord } = require('../utils/multer')

router.get('/', ExamController.readExam)
router.post('/', ExamController.createExam)
router.get('/:id', examOwner, ExamController.readExamById)
router.put('/:id', examOwner, ExamController.updateExam)
router.delete('/:id', examOwner, ExamController.deleteExam)
router.get('/:id/token', examOwner, ExamController.readExamToken)

router.get('/:id/questions', examOwner, QuestionController.readQuestion)
router.post('/:id/questions', examOwner, uploadImage.single('image'), QuestionController.createQuestion)
router.post('/:id/questions/import/preview', examOwner, uploadWord.single('document'), QuestionController.previewImportQuestion)
router.post('/:id/questions/import/image', examOwner, uploadImage.single('image'), QuestionController.uploadImportImage)
router.post('/:id/questions/import', examOwner, QuestionController.importQuestion)

router.get('/:id/monitor', examOwner, AttemptController.readMonitor)
router.get('/:id/results', examOwner, AttemptController.readResult)
router.get('/:id/results/export', examOwner, AttemptController.exportResult)

module.exports = router
