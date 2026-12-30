const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { Question, Exam, Attempt, sequelize } = require('../models')
const { parseWordQuestion } = require('../helpers/wordQuestion')

const imageExtensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
}

// alamat gambar dari pratinjau import, hanya file di folder uploads yang namanya dibuat server
const uploadedImagePattern = /^\/uploads\/\d+-[a-f0-9]{12}\.(jpg|png|webp)$/

// hapus file gambar di folder uploads (dipakai saat gagal simpan / ganti gambar / hapus soal)
const removeImage = (imgUrl) => {
    if (imgUrl) {
        fs.rmSync(path.join(__dirname, '..', imgUrl), { force: true })
    }
}

// soal tidak boleh diubah kalau sudah ada siswa yang mulai mengerjakan
const checkNoAttempts = async (examId) => {
    const totalAttempts = await Attempt.count({ where: { examId } })

    if (totalAttempts > 0) {
        throw { name: "BadRequest", message: 'Exam already has attempts, questions cannot be changed' }
    }
}

class QuestionController {
    static async readQuestion(req, res, next) {
        try {
            const { id } = req.params
            const questions = await Question.findAll({
                where: { examId: id },
                order: [['id', 'ASC']],
                attributes: {
                    exclude: ['createdAt', 'updatedAt']
                }
            })

            res.status(200).json({
                message: `Success read questions for exam with id ${id}`,
                questions
            })
        } catch (err) {
            next(err)
        }
    }

    static async createQuestion(req, res, next) {
        const imgUrl = req.file ? `/uploads/${req.file.filename}` : null

        try {
            const { id } = req.params
            const { type, text, optionA, optionB, optionC, optionD, optionE, correctAnswer, point } = req.body

            await checkNoAttempts(id)

            const isEssay = type === 'essay'

            const question = await Question.create({
                examId: id,
                type,
                text,
                imgUrl,
                optionA: isEssay ? null : optionA,
                optionB: isEssay ? null : optionB,
                optionC: isEssay ? null : optionC,
                optionD: isEssay ? null : optionD,
                optionE: isEssay ? null : optionE || null,
                correctAnswer: isEssay ? null : correctAnswer,
                point
            })

            delete question.dataValues.createdAt
            delete question.dataValues.updatedAt

            res.status(201).json({
                message: 'Success create new question',
                question
            })
        } catch (err) {
            removeImage(imgUrl)
            next(err)
        }
    }

    static async updateQuestion(req, res, next) {
        const newImgUrl = req.file ? `/uploads/${req.file.filename}` : null

        try {
            const { id } = req.params
            const { userId, role } = req.loginInfo
            const { type, text, optionA, optionB, optionC, optionD, optionE, correctAnswer, point } = req.body

            const question = await Question.findByPk(id, { include: Exam })

            if (!question) {
                throw { name: "NotFound" }
            }

            if (role !== 'Admin' && question.Exam.teacherId !== userId) {
                throw { name: "Forbidden" }
            }

            await checkNoAttempts(question.examId)

            const oldImgUrl = question.imgUrl
            const isEssay = type === 'essay'

            await question.update({
                type,
                text,
                imgUrl: newImgUrl || oldImgUrl,
                optionA: isEssay ? null : optionA,
                optionB: isEssay ? null : optionB,
                optionC: isEssay ? null : optionC,
                optionD: isEssay ? null : optionD,
                optionE: isEssay ? null : optionE || null,
                correctAnswer: isEssay ? null : correctAnswer,
                point
            })

            // gambar lama dihapus kalau diganti gambar baru
            if (newImgUrl) {
                removeImage(oldImgUrl)
            }

            delete question.dataValues.Exam
            delete question.dataValues.createdAt
            delete question.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit question with id ${id}`,
                question
            })
        } catch (err) {
            removeImage(newImgUrl)
            next(err)
        }
    }

    // baca file Word, kirim hasilnya untuk dicek guru (belum disimpan ke database)
    static async previewImportQuestion(req, res, next) {
        try {
            const { id } = req.params

            if (!req.file) {
                throw { name: "BadRequest", message: 'Please upload a Word file' }
            }

            await checkNoAttempts(id)

            let parsed = null

            try {
                parsed = await parseWordQuestion(req.file.buffer)
            } catch (err) {
                // file terlalu panjang sudah punya pesan sendiri, selain itu berarti filenya rusak
                throw err.name === 'BadRequest' ? err : { name: "BadRequest", message: 'Word file cannot be read' }
            }

            if (parsed.questions.length === 0) {
                throw { name: "BadRequest", message: 'No questions found, please follow the template format' }
            }

            if (parsed.questions.length > 100) {
                throw { name: "BadRequest", message: 'Maximum 100 questions per file' }
            }

            // gambar dari Word disimpan ke folder uploads, soal cukup membawa alamatnya
            const questions = parsed.questions.map((el) => {
                let imgUrl = null

                if (el.image) {
                    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${imageExtensions[el.image.contentType]}`

                    fs.writeFileSync(path.join(__dirname, '..', 'uploads', fileName), el.image.buffer)
                    imgUrl = `/uploads/${fileName}`
                }

                delete el.image

                return { ...el, imgUrl }
            })

            res.status(200).json({
                message: `Success read ${questions.length} questions from Word file`,
                questions,
                skippedImages: parsed.skippedImages,
                skippedLines: parsed.skippedLines
            })
        } catch (err) {
            next(err)
        }
    }

    // gambar yang dipasang guru di pratinjau, misalnya grafik yang tidak terbaca dari Word
    static async uploadImportImage(req, res, next) {
        const imgUrl = req.file ? `/uploads/${req.file.filename}` : null

        try {
            const { id } = req.params

            if (!imgUrl) {
                throw { name: "BadRequest", message: 'Please upload an image' }
            }

            await checkNoAttempts(id)

            res.status(201).json({
                message: 'Success upload image',
                imgUrl
            })
        } catch (err) {
            removeImage(imgUrl)
            next(err)
        }
    }

    // simpan semua soal hasil import sekaligus, kalau satu gagal semua batal
    static async importQuestion(req, res, next) {
        try {
            const { id } = req.params
            const { questions } = req.body

            if (!Array.isArray(questions) || questions.length === 0) {
                throw { name: "BadRequest", message: 'Questions are required' }
            }

            if (questions.length > 100) {
                throw { name: "BadRequest", message: 'Maximum 100 questions per import' }
            }

            await checkNoAttempts(id)

            const createdQuestions = await sequelize.transaction(async (transaction) => {
                const result = []
                const usedImages = []

                for (let i = 0; i < questions.length; i++) {
                    const { type, text, optionA, optionB, optionC, optionD, optionE, correctAnswer, point, imgUrl } = questions[i] || {}
                    const isEssay = type === 'essay'

                    // gambar hanya boleh dari pratinjau (dibaca dari Word atau dipasang guru): filenya ada dan belum dipakai soal lain
                    let isValidImage = typeof imgUrl === 'string' && uploadedImagePattern.test(imgUrl) && !usedImages.includes(imgUrl) && fs.existsSync(path.join(__dirname, '..', imgUrl))

                    if (isValidImage && await Question.count({ where: { imgUrl }, transaction }) > 0) {
                        isValidImage = false
                    }

                    if (isValidImage) {
                        usedImages.push(imgUrl)
                    }

                    try {
                        const question = await Question.create({
                            examId: id,
                            type,
                            text,
                            imgUrl: isValidImage ? imgUrl : null,
                            optionA: isEssay ? null : optionA,
                            optionB: isEssay ? null : optionB,
                            optionC: isEssay ? null : optionC,
                            optionD: isEssay ? null : optionD,
                            optionE: isEssay ? null : optionE || null,
                            correctAnswer: isEssay ? null : correctAnswer,
                            point
                        }, { transaction })

                        result.push(question)
                    } catch (err) {
                        // beri tahu nomor soal yang salah
                        if (err.name === 'SequelizeValidationError') {
                            throw { name: "BadRequest", message: `Question number ${i + 1}: ${err.errors[0].message}` }
                        }

                        throw err
                    }
                }

                return result
            })

            res.status(201).json({
                message: `Success import ${createdQuestions.length} questions`,
                totalImported: createdQuestions.length
            })
        } catch (err) {
            next(err)
        }
    }

    static async deleteQuestion(req, res, next) {
        try {
            const { id } = req.params
            const { userId, role } = req.loginInfo

            const question = await Question.findByPk(id, { include: Exam })

            if (!question) {
                throw { name: "NotFound" }
            }

            if (role !== 'Admin' && question.Exam.teacherId !== userId) {
                throw { name: "Forbidden" }
            }

            await checkNoAttempts(question.examId)

            await question.destroy()
            removeImage(question.imgUrl)

            res.status(200).json({
                message: `Success delete question with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }
}

module.exports = QuestionController
