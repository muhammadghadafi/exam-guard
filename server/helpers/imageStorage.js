const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { Image } = require('../models')

// versi biasa: gambar soal disimpan di folder uploads/
// versi demo: gambar soal disimpan di database, karena hosting-nya (Vercel) tidak bisa menyimpan file
const uploadFolder = path.join(__dirname, '..', 'uploads')
const isDemo = () => process.env.DEMO_MODE === 'true'

const imageTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
}

// simpan gambar, hasilnya alamat gambar untuk kolom imgUrl
const saveImage = async (buffer, contentType) => {
    // nama file acak, ekstensi ditentukan server (bukan dari nama file user)
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${imageTypes[contentType]}`

    if (isDemo()) {
        await Image.create({ fileName, data: buffer })
    } else {
        await fs.promises.writeFile(path.join(uploadFolder, fileName), buffer)
    }

    return `/uploads/${fileName}`
}

// cek gambarnya masih ada
const hasImage = async (imgUrl) => {
    const fileName = path.basename(imgUrl)

    if (isDemo()) {
        return await Image.count({ where: { fileName } }) > 0
    }

    return fs.existsSync(path.join(uploadFolder, fileName))
}

// hapus gambar (dipakai saat gagal simpan / ganti gambar / hapus soal)
const removeImage = async (imgUrl) => {
    if (!imgUrl) {
        return
    }

    const fileName = path.basename(imgUrl)

    if (isDemo()) {
        await Image.destroy({ where: { fileName } })
    } else {
        await fs.promises.rm(path.join(uploadFolder, fileName), { force: true })
    }
}

module.exports = { imageTypes, saveImage, hasImage, removeImage }
