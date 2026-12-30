const express = require('express')
const router = express.Router()

const UserController = require('../controllers/userController')
const authentication = require('../middlewares/authentication')
const authorization = require('../middlewares/authorization')
const demoGuard = require('../middlewares/demoGuard')
const { uploadExcel } = require('../utils/multer')
const { loginLimiter, demoLimiter } = require('../utils/rateLimit')

router.post('/login', loginLimiter, UserController.login)
router.post('/demo-login', demoLimiter, UserController.demoLogin)

// di bawah ini khusus Admin
router.use(authentication)
router.use(authorization('Admin'))

router.get('/', UserController.readUser)
router.post('/', UserController.addUser)
router.get('/import/template', UserController.readImportTemplate)
router.post('/import', uploadExcel.single('file'), UserController.importUser)
router.get('/:id', UserController.readUserById)
router.put('/:id', demoGuard('users'), UserController.updateUser)
router.delete('/:id', demoGuard('users'), UserController.deleteUser)

module.exports = router
