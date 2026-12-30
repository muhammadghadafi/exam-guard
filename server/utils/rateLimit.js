const { rateLimit, ipKeyGenerator } = require('express-rate-limit')

// maksimal 10x login GAGAL per 15 menit, dihitung per IP + username
// (bukan per IP saja, karena satu sekolah bisa keluar lewat 1 IP publik yang sama)
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => {
        const { username } = req.body || {}
        const parsedUsername = typeof username === 'string' ? username.slice(0, 100) : ''

        return `${ipKeyGenerator(req.ip)}-${parsedUsername}`
    },
    handler: (req, res, next) => {
        next({ name: "TooManyRequests" })
    }
})

// versi demo: maksimal 30x masuk tanpa password per 15 menit per IP, supaya akun siswa demo tidak menumpuk
const demoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => {
        next({ name: "TooManyRequests" })
    }
})

module.exports = { loginLimiter, demoLimiter }
