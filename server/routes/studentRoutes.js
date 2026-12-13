const express = require('express')
const router = express.Router()

const StudentController = require('../controllers/studentController')

router.get('/exams', StudentController.readStudentExam)
router.post('/exams/:id/start', StudentController.startExam)
router.get('/attempts/:id', StudentController.readAttempt)
router.put('/attempts/:id/answers', StudentController.saveAnswer)
router.post('/attempts/:id/violations', StudentController.createViolation)
router.post('/attempts/:id/finish', StudentController.finishExam)

module.exports = router
