const express = require('express')
const router = express.Router()

const ClassController = require('../controllers/classController')
const authorization = require('../middlewares/authorization')

router.get('/', authorization('Admin', 'Guru'), ClassController.readClass)
router.post('/', authorization('Admin'), ClassController.createClass)
router.put('/:id', authorization('Admin'), ClassController.updateClass)
router.delete('/:id', authorization('Admin'), ClassController.deleteClass)

module.exports = router
