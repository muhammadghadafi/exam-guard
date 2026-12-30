const crypto = require('crypto')

// tanpa huruf/angka yang mirip (I, O, 0, 1) supaya mudah dibaca dari papan tulis
const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// token berlaku 15 menit
const tokenDuration = 15 * 60 * 1000

const generateToken = () => {
    let token = ''

    for (let i = 0; i < 6; i++) {
        token += characters[crypto.randomInt(characters.length)]
    }

    return token
}

const isTokenExpired = (exam) => {
    if (!exam.token || !exam.tokenUpdatedAt) {
        return true
    }

    return Date.now() - new Date(exam.tokenUpdatedAt).getTime() >= tokenDuration
}

// token dibuat ulang otomatis kalau sudah lewat 15 menit
const refreshToken = async (exam) => {
    if (isTokenExpired(exam)) {
        await exam.update({
            token: generateToken(),
            tokenUpdatedAt: new Date()
        })
    }

    return exam.token
}

module.exports = { generateToken, isTokenExpired, refreshToken, tokenDuration }
