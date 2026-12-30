const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true })

const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const app = express()

const router = require('./routes')
const errorHandler = require('./middlewares/errorHandler')

// hosting online ada di belakang proxy: isi TRUST_PROXY dengan jumlah proxy-nya, supaya IP pengunjung terbaca benar
// di WiFi sekolah harus kosong, supaya siswa tidak bisa memalsukan IP
app.set('trust proxy', Number(process.env.TRUST_PROXY) || false)

// di production hanya domain client yang boleh akses
// CLIENT_URL boleh lebih dari satu, pisahkan dengan koma (misalnya localhost + IP laptop untuk HP)
// exposedHeaders supaya client bisa membaca nama file Excel & jumlah siswa yang di-import
app.use(cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((el) => el.trim()) : '*',
    exposedHeaders: ['Content-Disposition', 'X-Total-Imported']
}))
// cross-origin supaya gambar soal di /uploads bisa tampil di client
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(express.urlencoded({ extended: true }))
// simpan import soal dari Word berisi banyak soal sekaligus, jadi batasnya 1mb (route lain tetap 100kb)
app.use('/exams/:id/questions/import', express.json({ limit: '1mb' }))
app.use(express.json())

// Express 5: req.body undefined kalau body kosong / bukan JSON, jadi dibuat {} supaya destructuring aman
app.use((req, res, next) => {
    if (!req.body) {
        req.body = {}
    }

    next()
})

app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

app.use(router)

app.use(errorHandler)

module.exports = app
