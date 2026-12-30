const express = require('express')
const router = express.Router()

const SubjectController = require('../controllers/subjectController')
const authorization = require('../middlewares/authorization')
const demoGuard = require('../middlewares/demoGuard')

router.get('/', authorization('Admin', 'Guru'), SubjectController.readSubject)
router.post('/', authorization('Admin'), SubjectController.createSubject)
router.put('/:id', authorization('Admin'), demoGuard('subjects'), SubjectController.updateSubject)
router.delete('/:id', authorization('Admin'), demoGuard('subjects'), SubjectController.deleteSubject)

module.exports = router
