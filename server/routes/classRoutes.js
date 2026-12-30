const express = require('express')
const router = express.Router()

const ClassController = require('../controllers/classController')
const authorization = require('../middlewares/authorization')
const demoGuard = require('../middlewares/demoGuard')

router.get('/', authorization('Admin', 'Guru'), ClassController.readClass)
router.post('/', authorization('Admin'), ClassController.createClass)
router.put('/:id', authorization('Admin'), demoGuard('classes'), ClassController.updateClass)
router.delete('/:id', authorization('Admin'), demoGuard('classes'), ClassController.deleteClass)

module.exports = router
