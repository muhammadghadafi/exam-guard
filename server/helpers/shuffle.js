const crypto = require('crypto')

// acak urutan array (Fisher-Yates), array asli tidak diubah
const shuffleArray = (array) => {
    const result = [...array]

    for (let i = result.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1)
        const temp = result[i]
        result[i] = result[j]
        result[j] = temp
    }

    return result
}

module.exports = { shuffleArray }
