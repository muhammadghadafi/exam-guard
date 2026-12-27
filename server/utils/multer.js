const multer = require('multer')
const path = require('path')
const crypto = require('crypto')

// ===== gambar soal: disimpan di folder uploads/ =====
const imageTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
}

const imageStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, '..', 'uploads'))
    },
    filename: (req, file, cb) => {
        // nama file acak, ekstensi ditentukan server (bukan dari nama file user)
        const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${imageTypes[file.mimetype]}`
        cb(null, fileName)
    }
})

const uploadImage = multer({
    storage: imageStorage,
    fileFilter: (req, file, cb) => {
        if (!imageTypes[file.mimetype]) {
            return cb({ name: "BadRequest", message: 'Only jpg, png, or webp images are allowed' })
        }

        cb(null, true)
    },
    limits: { fileSize: 2 * 1024 * 1024 }
})

// ===== excel import siswa: dibaca dari memori, tidak disimpan =====
const excelType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const uploadExcel = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (file.mimetype !== excelType || !file.originalname.toLowerCase().endsWith('.xlsx')) {
            return cb({ name: "BadRequest", message: 'Only .xlsx files are allowed' })
        }

        cb(null, true)
    },
    limits: { fileSize: 2 * 1024 * 1024 }
})

// ===== import soal dari Word: dibaca dari memori, tidak disimpan =====
const wordTypes = ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream']

const uploadWord = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (!wordTypes.includes(file.mimetype) || !file.originalname.toLowerCase().endsWith('.docx')) {
            return cb({ name: "BadRequest", message: 'Only .docx files are allowed' })
        }

        cb(null, true)
    },
    limits: { fileSize: 5 * 1024 * 1024 }
})

module.exports = { uploadImage, uploadExcel, uploadWord }
