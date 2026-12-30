const express = require('express')
const router = express.Router()

const ExamController = require('../controllers/examController')
const QuestionController = require('../controllers/questionController')
const AttemptController = require('../controllers/attemptController')
const examOwner = require('../middlewares/examOwner')
const demoGuard = require('../middlewares/demoGuard')
const { uploadImage, uploadWord } = require('../utils/multer')

router.get('/', ExamController.readExam)
router.post('/', ExamController.createExam)
router.get('/:id', examOwner, ExamController.readExamById)
router.put('/:id', examOwner, demoGuard('exams'), ExamController.updateExam)
router.delete('/:id', examOwner, demoGuard('exams'), ExamController.deleteExam)
router.get('/:id/token', examOwner, ExamController.readExamToken)

router.get('/:id/questions', examOwner, QuestionController.readQuestion)
router.post('/:id/questions', examOwner, demoGuard('exams'), uploadImage.single('image'), QuestionController.createQuestion)
router.post('/:id/questions/import/preview', examOwner, demoGuard('exams'), uploadWord.single('document'), QuestionController.previewImportQuestion)
router.post('/:id/questions/import/image', examOwner, demoGuard('exams'), uploadImage.single('image'), QuestionController.uploadImportImage)
router.post('/:id/questions/import', examOwner, demoGuard('exams'), QuestionController.importQuestion)

router.get('/:id/monitor', examOwner, AttemptController.readMonitor)
router.get('/:id/results', examOwner, AttemptController.readResult)
router.get('/:id/results/export', examOwner, AttemptController.exportResult)

module.exports = router
