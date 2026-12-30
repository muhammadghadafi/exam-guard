const express = require('express')
const router = express.Router()

const userRoutes = require('./userRoutes')
const classRoutes = require('./classRoutes')
const subjectRoutes = require('./subjectRoutes')
const examRoutes = require('./examRoutes')
const questionRoutes = require('./questionRoutes')
const studentRoutes = require('./studentRoutes')
const attemptRoutes = require('./attemptRoutes')
const answerRoutes = require('./answerRoutes')

const QuestionController = require('../controllers/questionController')
const authentication = require('../middlewares/authentication')
const authorization = require('../middlewares/authorization')
const checkNetwork = require('../middlewares/checkNetwork')

router.get('/', (req, res) => {
    res.status(200).json({ message: 'Exam Guard API' })
})

router.get('/uploads/:fileName', QuestionController.readImage)

// login ada di userRoutes, sisanya di userRoutes sudah dijaga authentication sendiri
router.use('/users', userRoutes)

router.use(authentication)

router.use('/classes', classRoutes)
router.use('/subjects', subjectRoutes)
router.use('/exams', authorization('Admin', 'Guru'), examRoutes)
router.use('/questions', authorization('Admin', 'Guru'), questionRoutes)
router.use('/attempts', authorization('Admin', 'Guru'), attemptRoutes)
router.use('/answers', authorization('Admin', 'Guru'), answerRoutes)
router.use('/student', authorization('Siswa'), checkNetwork, studentRoutes)

// route yang tidak ada → 404 JSON (bukan halaman HTML bawaan Express)
router.use((req, res, next) => {
    next({ name: "NotFound" })
})

module.exports = router
