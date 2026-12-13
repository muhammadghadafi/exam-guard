const express = require('express')
const router = express.Router()

const AttemptController = require('../controllers/attemptController')

router.get('/:id', AttemptController.readAttemptById)
router.patch('/:id/unlock', AttemptController.unlockAttempt)

module.exports = router
