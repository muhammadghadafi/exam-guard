const path = require('path')
const { Question, Exam, Attempt, Image, sequelize } = require('../models')
const { parseWordQuestion } = require('../helpers/wordQuestion')
const { saveImage, hasImage, removeImage } = require('../helpers/imageStorage')
const { calculateScore } = require('../services/scoreService')

// alamat gambar dari pratinjau import, hanya file di folder uploads yang namanya dibuat server
const uploadedImagePattern = /^\/uploads\/\d+-[a-f0-9]{12}\.(jpg|png|webp)$/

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
        let imgUrl = null

        try {
            const { id } = req.params
            const { type, text, optionA, optionB, optionC, optionD, optionE, correctAnswer, point } = req.body

            await checkNoAttempts(id)

            if (req.file) {
                imgUrl = await saveImage(req.file.buffer, req.file.mimetype)
            }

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
            await removeImage(imgUrl)
            next(err)
        }
    }

    static async updateQuestion(req, res, next) {
        let newImgUrl = null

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

            if (req.file) {
                newImgUrl = await saveImage(req.file.buffer, req.file.mimetype)
            }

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
                await removeImage(oldImgUrl)
            }

            delete question.dataValues.Exam
            delete question.dataValues.createdAt
            delete question.dataValues.updatedAt

            res.status(200).json({
                message: `Success edit question with id ${id}`,
                question
            })
        } catch (err) {
            await removeImage(newImgUrl)
            next(err)
        }
    }

    // kunci yang salah boleh dibetulkan walaupun ujian sudah berjalan, nilai siswa yang sudah selesai dihitung ulang
    static async updateAnswerKey(req, res, next) {
        try {
            const { id } = req.params
            const { userId, role } = req.loginInfo
            const { correctAnswer } = req.body

            const question = await Question.findByPk(id, { include: Exam })

            if (!question) {
                throw { name: "NotFound" }
            }

            if (role !== 'Admin' && question.Exam.teacherId !== userId) {
                throw { name: "Forbidden" }
            }

            if (question.type !== 'pg') {
                throw { name: "BadRequest", message: 'Essay question has no answer key' }
            }

            // satu transaksi: kalau gagal di tengah, kunci dan semua nilai kembali seperti semula
            const totalRecalculated = await sequelize.transaction(async (transaction) => {
                await question.update({ correctAnswer: correctAnswer || null }, { transaction })

                // dikunci supaya siswa yang selesai bersamaan tidak terlewat
                const attempts = await Attempt.findAll({
                    where: { examId: question.examId },
                    order: [['id', 'ASC']],
                    lock: transaction.LOCK.NO_KEY_UPDATE,
                    transaction
                })
                const finishedAttempts = attempts.filter((el) => el.status === 'finished')

                for (const attempt of finishedAttempts) {
                    const score = await calculateScore(attempt, transaction)
                    await attempt.update({ score }, { transaction })
                }

                return finishedAttempts.length
            })

            delete question.dataValues.Exam
            delete question.dataValues.createdAt
            delete question.dataValues.updatedAt

            res.status(200).json({
                message: `Success fix answer key of question with id ${id}`,
                question,
                totalRecalculated
            })
        } catch (err) {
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

            // gambar dari Word disimpan dulu, soal cukup membawa alamatnya
            const questions = []

            for (const { image, ...question } of parsed.questions) {
                const imgUrl = image ? await saveImage(image.buffer, image.contentType) : null

                questions.push({ ...question, imgUrl })
            }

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
        try {
            const { id } = req.params

            if (!req.file) {
                throw { name: "BadRequest", message: 'Please upload an image' }
            }

            await checkNoAttempts(id)

            const imgUrl = await saveImage(req.file.buffer, req.file.mimetype)

            res.status(201).json({
                message: 'Success upload image',
                imgUrl
            })
        } catch (err) {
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
                    let isValidImage = typeof imgUrl === 'string' && uploadedImagePattern.test(imgUrl) && !usedImages.includes(imgUrl) && await hasImage(imgUrl)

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
            await removeImage(question.imgUrl)

            res.status(200).json({
                message: `Success delete question with id ${id}`
            })
        } catch (err) {
            next(err)
        }
    }

    // khusus versi demo: gambar soal diambil dari database (versi biasa langsung dari folder uploads, lihat app.js)
    static async readImage(req, res, next) {
        try {
            const { fileName } = req.params

            if (process.env.DEMO_MODE !== 'true') {
                return next()
            }

            const image = await Image.findOne({ where: { fileName } })

            if (!image) {
                throw { name: "NotFound" }
            }

            res.set('Cache-Control', 'public, max-age=86400')
            res.type(path.extname(image.fileName)).send(image.data)
        } catch (err) {
            next(err)
        }
    }
}

module.exports = QuestionController
