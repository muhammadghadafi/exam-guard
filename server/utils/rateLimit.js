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

module.exports = { loginLimiter }
