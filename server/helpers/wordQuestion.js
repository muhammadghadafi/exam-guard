const mammoth = require('mammoth')

const optionKeys = ['A', 'B', 'C', 'D', 'E']

// pola baris yang dikenali (huruf besar/kecil sama saja)
const questionPattern = /^(\d{1,3})\s*[.)]\s*(.*)$/
const optionPattern = /^([a-e])\s*[.)]\s*(.*)$/i
const keyPattern = /^kunci(\s+jawaban)?\s*[:=]\s*([a-e])\b/i
const typePattern = /^jenis(\s+soal)?\s*[:=]\s*(.+)$/i
const pointPattern = /^(poin|skor|bobot|nilai)\s*[:=]\s*(\d+)/i

// ambil teks dan gambar dari satu paragraf Word
const readParagraph = (element, result) => {
    (element.children || []).forEach((child) => {
        if (child.type === 'text') {
            result.text += child.value
        } else if (child.type === 'tab') {
            result.text += ' '
        } else if (child.type === 'break') {
            result.text += '\n'
        } else if (child.type === 'image') {
            result.images.push(child)
        } else {
            readParagraph(child, result)
        }
    })

    return result
}

// kumpulkan semua paragraf sesuai urutan di dokumen (termasuk yang ada di dalam tabel)
const collectParagraphs = (element, paragraphs) => {
    (element.children || []).forEach((child) => {
        if (child.type === 'paragraph') {
            const { text, images } = readParagraph(child, { text: '', images: [] })

            paragraphs.push({
                text: text.replace(/[  ]+/g, ' ').trim(),
                images,
                numbering: child.numbering
            })
        } else {
            collectParagraphs(child, paragraphs)
        }
    })

    return paragraphs
}

const newQuestion = (text) => {
    return {
        type: 'pg',
        text,
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        optionE: '',
        correctAnswer: '',
        point: 1,
        image: null,
        isEssay: false,
        isClosed: false,
        totalOptions: 0
    }
}

// mengubah isi file Word (.docx) menjadi daftar soal
// soal belum disimpan ke database, gambar dikembalikan sebagai buffer
const parseWordQuestion = async (buffer) => {
    let paragraphs = []

    // mammoth membaca dokumen, paragrafnya disalin ke "paragraphs"
    await mammoth.convertToHtml({ buffer }, {
        transformDocument: (document) => {
            paragraphs = collectParagraphs(document, [])
            return document
        },
        convertImage: mammoth.images.imgElement(() => ({ src: '' }))
    })

    const questions = []
    let current = null
    // penomoran otomatis Word: daftar yang pertama kali dipakai untuk nomor soal
    let questionNumbering = null
    let skippedImages = 0
    let lastNumber = null

    const isNextNumber = (text) => {
        const match = text.match(questionPattern)

        if (!match) {
            return false
        }

        return lastNumber === null || Number(match[1]) === lastNumber + 1
    }

    const addOption = (text) => {
        if (current.totalOptions < optionKeys.length) {
            current[`option${optionKeys[current.totalOptions]}`] = text
            current.totalOptions++
        }
    }

    for (const paragraph of paragraphs) {
        const { text, images, numbering } = paragraph

        // nomor soal / huruf pilihan dari penomoran otomatis Word
        if (numbering && text) {
            // bullet (•) tidak dipakai untuk nomor soal
            if (!current && !questionNumbering && numbering.isOrdered) {
                questionNumbering = numbering
            }

            // setelah baris Kunci / Jenis, nomor otomatis berikutnya pasti soal baru
            // (misalnya soal disalin dari dokumen lain sehingga daftar penomorannya berbeda)
            if (numbering === questionNumbering || (current?.isClosed && numbering.isOrdered)) {
                current = newQuestion(text)
                questions.push(current)
                lastNumber = questions.length
            } else if (current) {
                addOption(text)
            }
        } else if (keyPattern.test(text)) {
            if (current) {
                current.correctAnswer = text.match(keyPattern)[2].toUpperCase()
                current.isClosed = true
            }
        } else if (typePattern.test(text)) {
            if (current) {
                current.isEssay = /essay|esai|uraian/i.test(text.match(typePattern)[2])
                current.isClosed = true
            }
        } else if (pointPattern.test(text)) {
            // baris Poin boleh di mana saja (sebelum atau sesudah pilihan), jadi tidak menutup soal
            if (current) {
                current.point = Number(text.match(pointPattern)[2]) || 1
            }
        } else if (isNextNumber(text)) {
            // nomor diketik manual, harus urut supaya daftar pernyataan "1. 2." di dalam soal tidak ikut terpotong
            const [, number, questionText] = text.match(questionPattern)

            lastNumber = Number(number)
            current = newQuestion(questionText)
            questions.push(current)
        } else if (current && !current.isClosed && optionPattern.test(text)) {
            const [, letter, optionText] = text.match(optionPattern)
            const index = optionKeys.indexOf(letter.toUpperCase())

            current[`option${optionKeys[index]}`] = optionText
            current.totalOptions = Math.max(current.totalOptions, index + 1)
        } else if (current && !current.isClosed && text) {
            // baris lanjutan: masuk ke pertanyaan, atau ke pilihan terakhir kalau pilihan sudah mulai
            // setelah baris Kunci / Jenis, teks lain diabaikan sampai soal berikutnya
            if (current.totalOptions === 0) {
                current.text = current.text ? `${current.text}\n${text}` : text
            } else {
                const lastKey = `option${optionKeys[current.totalOptions - 1]}`
                current[lastKey] = `${current[lastKey]} ${text}`
            }
        }

        // gambar: diambil satu per soal, hanya jpg/png/webp maksimal 2MB
        if (current) {
            for (const image of images) {
                const imageBuffer = await image.readAsBuffer()
                const isAllowed = ['image/jpeg', 'image/png', 'image/webp'].includes(image.contentType)

                if (!current.image && isAllowed && imageBuffer.length <= 2 * 1024 * 1024) {
                    current.image = { buffer: imageBuffer, contentType: image.contentType }
                } else {
                    skippedImages++
                }
            }
        }
    }

    // soal tanpa pilihan atau ditandai essay dianggap essay
    const result = questions.map((el) => {
        const isEssay = el.isEssay || el.totalOptions === 0

        return {
            type: isEssay ? 'essay' : 'pg',
            text: el.text,
            optionA: isEssay ? '' : el.optionA,
            optionB: isEssay ? '' : el.optionB,
            optionC: isEssay ? '' : el.optionC,
            optionD: isEssay ? '' : el.optionD,
            optionE: isEssay ? '' : el.optionE,
            correctAnswer: isEssay ? '' : el.correctAnswer,
            point: el.point,
            image: el.image
        }
    })

    return { questions: result, skippedImages }
}

module.exports = { parseWordQuestion }
