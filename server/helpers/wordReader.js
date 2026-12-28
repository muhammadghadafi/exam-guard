const path = require('path')
const JSZip = require('jszip')
const { DOMParser } = require('@xmldom/xmldom')
const { mathToLatex } = require('./wordMath')

// membaca file Word (.docx) menjadi baris-baris teks seperti yang tampil di Word,
// termasuk nomor otomatis (1. / A. / a)) yang aslinya tidak tertulis di dalam teks.
//
// satu baris: { text, styles, images, listId, isTable, isWrapped }
// - styles    : panjangnya sama dengan text. ' ' = biasa, 'u' = bergaris bawah, 'm' = tebal / berwarna / distabilo
// - images    : gambar di baris itu, letaknya ditandai karakter imageMark di dalam text (null = gambar tidak bisa dipakai)
//               isChanged = tampilannya di Word beda dengan filenya, karena dipotong atau diberi tulisan di atasnya
// - listId    : penanda daftar kalau nomornya dari penomoran otomatis
// - isTable   : satu baris tabel, antar kolom dipisah tab
// - isWrapped : sambungan baris sebelumnya (Shift+Enter), bukan paragraf baru

const imageMark = '\uFFFC'
const unreadableMath = '[rumus tidak terbaca]'
// batas isi file setelah dibuka, supaya file kecil yang isinya raksasa tidak membuat server macet saat siswa ujian.
// Naskah soal yang wajar paling panjang sekitar 2.000 baris
const maxImageSize = 2 * 1024 * 1024
const maxXmlSize = 5 * 1024 * 1024
const maxTotalSize = 50 * 1024 * 1024
const maxTags = 150000
const maxLines = 5000
const maxLineLength = 20000
const tooLongError = { name: 'BadRequest', message: 'Word file is too long, maximum 100 questions per file' }

// bagian yang bukan isi: pengaturan, teks yang sudah dihapus (Track Changes), kode field
const ignoredTags = ['w:pPr', 'w:rPr', 'w:tblPr', 'w:tblGrid', 'w:trPr', 'w:tcPr', 'w:sectPr', 'w:sdtPr', 'w:del', 'w:moveFrom', 'w:instrText', 'w:footnoteReference', 'w:endnoteReference']

// font Symbol: huruf biasa yang tampilannya simbol, contoh: "p" tampil sebagai π
const symbolLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const symbolGreek = 'ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖαβχδεφγηιϕκλμνοπθρστυϖωξψζ'
const symbolSigns = '€ϒ′≤⁄∞ƒ♣♦♥♠↔←↑→↓°±″≥×∝∂•÷≠≡≈…|―↵ℵℑℜ℘⊗⊕∅∩∪⊃⊇⊄⊂⊆∈∉∠∇®©™∏√⋅¬∧∨⇔⇐⇑⇒⇓◊〈®©™∑'
const symbolOthers = { 0x22: '∀', 0x24: '∃', 0x2D: '−', 0x40: '≅', 0x5C: '∴', 0x5E: '⊥', 0x7E: '∼', 0xF2: '∫' }
// font Wingdings: Word mengganti "-->" menjadi panah dari font ini
const wingdings = { 0xDF: '←', 0xE0: '→', 0xE7: '←', 0xE8: '→', 0xEF: '⇐', 0xF0: '⇒', 0xF3: '↔', 0xFB: '✗', 0xFC: '✓', 0xA7: '▪' }

const superscripts = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '–': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ' }
const subscripts = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '–': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎' }

// ===== bantuan membaca XML =====

const elements = (node) => {
    return Array.from(node?.childNodes || []).filter((el) => el.nodeType === 1)
}

const child = (node, name) => {
    return elements(node).find((el) => el.nodeName === name)
}

// isi atribut w:val, contoh: <w:numId w:val="3"/> → "3"
const value = (node, name = 'w:val') => {
    return node?.getAttribute(name) || ''
}

// elemen di dalam gambar, tanpa masuk lagi ke isi kotak teksnya
const findInDrawing = (node, name) => {
    return elements(node).flatMap((el) => {
        if (el.nodeName === name) {
            return [el]
        }

        return ['w:txbxContent', 'mc:Fallback'].includes(el.nodeName) ? [] : findInDrawing(el, name)
    })
}

// isi satu file di dalam .docx, null kalau filenya tidak ada atau lebih besar dari maxSize
const readFile = (word, name, maxSize) => {
    return new Promise((resolve, reject) => {
        const file = word.zip.file(name)

        if (!file) {
            return resolve(null)
        }

        const chunks = []
        let size = 0
        const stream = file.nodeStream()

        stream.on('data', (chunk) => {
            size += chunk.length
            word.totalSize += chunk.length

            if (word.totalSize > maxTotalSize) {
                stream.destroy()
                reject(tooLongError)
            } else if (size > maxSize) {
                stream.destroy()
                resolve(null)
            } else {
                chunks.push(chunk)
            }
        })
        stream.on('error', reject)
        stream.on('end', () => resolve(Buffer.concat(chunks)))
    })
}

const readXml = async (word, name) => {
    if (!word.zip.file(name)) {
        return null
    }

    const text = (await readFile(word, name, maxXmlSize))?.toString('utf8')

    // jumlah tag dihitung dulu karena membaca XML butuh banyak memori
    if (!text || text.split(/<\w/).length > maxTags) {
        throw tooLongError
    }

    return new DOMParser().parseFromString(text, 'text/xml')
}

// file lain yang dipakai satu file, contoh: gambar yang ditempel di dokumen
const readRelations = async (word, name) => {
    const folder = path.posix.dirname(name)
    const xml = await readXml(word, path.posix.join(folder, '_rels', `${path.posix.basename(name)}.rels`))

    return Array.from(xml?.getElementsByTagName('Relationship') || []).map((el) => ({
        id: value(el, 'Id'),
        type: value(el, 'Type').split('/').pop(),
        target: path.posix.resolve('/', folder, value(el, 'Target')).slice(1)
    }))
}

// ===== penomoran otomatis =====

const readLevel = (node) => {
    return {
        format: value(child(node, 'w:numFmt')) || 'decimal',
        text: value(child(node, 'w:lvlText')),
        start: Number(value(child(node, 'w:start')) || 1),
        styleId: value(child(node, 'w:pStyle')),
        isContinued: value(child(node, 'w:lvlRestart')) === '0'
    }
}

// semua daftar di dokumen: numId → { id, levels, starts }
const readLists = (xml) => {
    const templates = {}
    const lists = {}

    for (const el of Array.from(xml?.getElementsByTagName('w:abstractNum') || [])) {
        const levels = {}

        elements(el).filter((level) => level.nodeName === 'w:lvl').forEach((level) => {
            levels[value(level, 'w:ilvl') || 0] = readLevel(level)
        })

        templates[value(el, 'w:abstractNumId')] = {
            id: value(el, 'w:abstractNumId'),
            levels,
            styleLink: value(child(el, 'w:styleLink')),
            numStyleLink: value(child(el, 'w:numStyleLink'))
        }
    }

    for (const el of Array.from(xml?.getElementsByTagName('w:num') || [])) {
        let template = templates[value(child(el, 'w:abstractNumId'))]

        // daftar yang isinya mengikuti gaya daftar lain
        if (template?.numStyleLink) {
            template = Object.values(templates).find((item) => item.styleLink === template.numStyleLink)
        }

        if (!template) {
            continue
        }

        const list = { id: template.id, levels: { ...template.levels }, starts: {} }

        // pengaturan khusus daftar ini, contoh: "mulai lagi dari 1"
        elements(el).filter((item) => item.nodeName === 'w:lvlOverride').forEach((item) => {
            const level = value(item, 'w:ilvl')

            if (child(item, 'w:lvl')) {
                list.levels[level] = readLevel(child(item, 'w:lvl'))
            }

            if (child(item, 'w:startOverride')) {
                list.starts[level] = Number(value(child(item, 'w:startOverride')))
            }
        })

        lists[value(el, 'w:numId')] = list
    }

    return lists
}

// gaya paragraf yang punya penomoran: styleId → { numId, level, basedOn }
const readStyles = (xml) => {
    const styles = {}

    for (const el of Array.from(xml?.getElementsByTagName('w:style') || [])) {
        const numbering = child(child(el, 'w:pPr'), 'w:numPr')

        styles[value(el, 'w:styleId')] = {
            numId: value(child(numbering, 'w:numId')),
            level: value(child(numbering, 'w:ilvl')),
            basedOn: value(child(el, 'w:basedOn'))
        }
    }

    return styles
}

const findStyleNumbering = (styleId, word, depth = 0) => {
    const style = word.styles[styleId]

    if (!style || depth > 10) {
        return {}
    }

    if (style.numId) {
        const levels = word.lists[style.numId]?.levels || {}
        const level = style.level || Object.keys(levels).find((key) => levels[key].styleId === styleId)

        return { numId: style.numId, level }
    }

    return findStyleNumbering(style.basedOn, word, depth + 1)
}

const toRoman = (number) => {
    const romans = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
    let rest = number
    let result = ''

    for (const [size, letter] of romans) {
        while (rest >= size) {
            result += letter
            rest -= size
        }
    }

    return result
}

const formatNumber = (number, format) => {
    if (number > 999) {
        return String(number)
    }

    if (format === 'upperLetter' || format === 'lowerLetter') {
        // setelah Z menjadi AA, BB, ...
        const letter = String.fromCharCode(65 + (number - 1) % 26).repeat(Math.ceil(number / 26))

        return format === 'upperLetter' ? letter : letter.toLowerCase()
    }

    if (format === 'upperRoman' || format === 'lowerRoman') {
        return format === 'upperRoman' ? toRoman(number) : toRoman(number).toLowerCase()
    }

    if (format === 'decimalZero') {
        return String(number).padStart(2, '0')
    }

    return format === 'none' ? '' : String(number)
}

// nomor otomatis satu paragraf, contoh: { text: "3.", listId: "5-0" }
const readLabel = (paragraph, word, hasContent) => {
    const settings = child(paragraph, 'w:pPr')
    const own = child(settings, 'w:numPr')
    const fromStyle = findStyleNumbering(value(child(settings, 'w:pStyle')), word)
    const numId = value(child(own, 'w:numId')) || fromStyle.numId
    const level = Number(value(child(own, 'w:ilvl')) || fromStyle.level || 0)
    const list = word.lists[numId]
    // paragraf yang sudah dihapus (Track Changes) atau cuma berisi pemisah halaman tidak ikut dihitung
    const isDeleted = Boolean(child(child(settings, 'w:rPr'), 'w:del'))
    const isBreak = Boolean(child(settings, 'w:sectPr')) && !hasContent

    if (!list?.levels[level] || isDeleted || isBreak) {
        return null
    }

    const counters = word.counters[list.id] ||= []
    const listId = `${numId}-${level}`
    const isFirst = !word.usedLists.includes(listId)

    if (counters[level] === undefined || (isFirst && list.starts[level] !== undefined)) {
        counters[level] = list.starts[level] ?? list.levels[level].start
    } else {
        counters[level]++
    }

    if (isFirst) {
        word.usedLists.push(listId)
    }

    // tingkat di atasnya yang belum pernah dipakai dianggap sudah mulai, tingkat di bawahnya mulai dari awal lagi
    for (let i = 0; i < Math.max(level, counters.length); i++) {
        if (i < level) {
            counters[i] ??= list.starts[i] ?? list.levels[i]?.start
        } else if (i > level && !list.levels[i]?.isContinued) {
            counters[i] = undefined
        }
    }

    if (list.levels[level].format === 'bullet') {
        return { text: '•', listId }
    }

    const text = list.levels[level].text.replace(/%(\d)/g, (match, number) => {
        const item = list.levels[number - 1]

        return item ? formatNumber(counters[number - 1] ?? item.start, item.format) : ''
    }).trim()

    // nomor tanpa tanda baca diberi titik supaya tetap dikenali sebagai nomor
    return { text: /^\w+$/.test(text) ? `${text}.` : text, listId }
}

// ===== isi paragraf =====

const isOn = (node) => {
    return Boolean(node) && !['0', 'false', 'none', 'white'].includes(value(node))
}

// warna yang jelas terlihat beda, hitam dan abu-abu tidak dihitung
const isColored = (color) => {
    if (!/^[0-9a-f]{6}$/i.test(color)) {
        return false
    }

    const parts = [0, 2, 4].map((start) => parseInt(color.slice(start, start + 2), 16))

    return Math.max(...parts) - Math.min(...parts) > 60
}

const readFormat = (run) => {
    const settings = child(run, 'w:rPr')
    const isMarked = isOn(child(settings, 'w:b')) || isOn(child(settings, 'w:highlight'))
        || isColored(value(child(settings, 'w:color'))) || isColored(value(child(settings, 'w:shd'), 'w:fill'))

    return {
        style: isOn(child(settings, 'w:u')) ? 'u' : isMarked ? 'm' : ' ',
        position: value(child(settings, 'w:vertAlign')),
        font: value(child(settings, 'w:rFonts'), 'w:ascii'),
        isHidden: isOn(child(settings, 'w:vanish'))
    }
}

const toSymbol = (code, font) => {
    // kode simbol disimpan mulai dari F000
    const number = code >= 0xF000 ? code - 0xF000 : code

    if (font === 'Wingdings') {
        return wingdings[number] || ''
    }

    const letter = String.fromCharCode(number)

    return symbolGreek[symbolLetters.indexOf(letter)] || symbolOthers[number] || symbolSigns[number - 0xA0] || letter
}

// pangkat dan indeks: H2O → H₂O, kalau hurufnya tidak ada dipakai rumus
const toScript = (text, position) => {
    const letters = position === 'superscript' ? superscripts : subscripts

    if (!text.trim()) {
        return text
    }

    if ([...text].every((char) => letters[char] || char === ' ')) {
        return [...text].map((char) => letters[char] || char).join('')
    }

    // kata ditulis tegak, variabel seperti "x+1" ditulis sebagai rumus
    const clean = text.replace(/[\\{}#%_^~$&]/g, '').trim()

    return `$${position === 'superscript' ? '^' : '_'}{${/[a-z]{2}/i.test(clean) ? `\\text{${clean}}` : clean}}$`
}

const formatText = (text, format) => {
    const clean = text
        .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
        .replace(/\u00A0/g, ' ')

    if (format.font === 'Symbol' || /[\uF000-\uF0FF]/.test(clean)) {
        return [...clean].map((char) => toSymbol(char.charCodeAt(0), format.font === 'Wingdings' ? 'Wingdings' : 'Symbol')).join('')
    }

    return ['superscript', 'subscript'].includes(format.position) ? toScript(clean, format.position) : clean
}

// gambar yang dipotong (crop) di Word: file aslinya tetap utuh
const isCropped = (node) => {
    const crop = node.getElementsByTagName('a:srcRect')[0]
    const oldCrop = node.getElementsByTagName('v:imagedata')[0]
    const sizes = ['l', 't', 'r', 'b'].map((side) => parseInt(value(crop, side)) / 1000)
        .concat(['cropleft', 'croptop', 'cropright', 'cropbottom'].map((side) => parseInt(value(oldCrop, side)) / 655))

    return sizes.some((size) => size > 2)
}

// lebar dan tinggi bentuk buatan Word dalam pt
const getShapeSize = (node) => {
    const extent = node.getElementsByTagName('wp:extent')[0]

    if (extent) {
        return [value(extent, 'cx') / 12700, value(extent, 'cy') / 12700]
    }

    const shape = elements(node).find((el) => /^v:(?!shapetype)/.test(el.nodeName))
    const toPoints = (size) => parseFloat(size) * (/in\s*$/.test(size) ? 72 : 1)

    if (shape?.nodeName === 'v:line') {
        const [startX, startY] = value(shape, 'from').split(',').map(toPoints)
        const [endX, endY] = value(shape, 'to').split(',').map(toPoints)

        return [Math.abs(endX - startX), Math.abs(endY - startY)]
    }

    return [...value(shape, 'style').matchAll(/(?:^|;)(?:width|height):([^;]+)/g)].map((match) => toPoints(match[1]))
}

// garis pemisah kop atau kolom, titik, dan kurung kurawal: hiasan, bukan gambar soal.
// Garis pendek tetap dihitung karena bisa jadi panah reaksi, tanda akar, atau bagian diagram
const isDecoration = (node) => {
    const [short, long] = getShapeSize(node).sort((a, b) => a - b)
    const isBrace = elements(node).some((el) => /^#_x0000_t(8[5-8]|18[56])$/.test(value(el, 'type'))) ||
        /^(left|right)?(brace|bracket)(pair)?$/i.test(value(findInDrawing(node, 'a:prstGeom')[0], 'prst'))

    return isBrace || (short < 6 && (long < 6 || long > 200))
}

const newLine = (isWrapped = false) => {
    return { text: '', styles: '', images: [], listId: '', isTable: false, isWrapped }
}

const readParagraph = (paragraph, word) => {
    const lines = [newLine()]
    // isi kotak teks (text box) dibaca sesudah paragrafnya
    const boxLines = []

    const addText = (text, style = ' ') => {
        text.split('\n').forEach((part, index) => {
            if (index > 0) {
                lines.push(newLine(true))
            }

            const line = lines.at(-1)
            line.text += part
            line.styles += style.repeat(part.length)
        })
    }

    const addImage = (id, isChanged = false) => {
        addText(imageMark)
        lines.at(-1).images.push({ id, isChanged })
    }

    // gambar, grafik, bentuk, atau rumus versi lama
    const readDrawing = (node) => {
        const object = node.getElementsByTagName('o:OLEObject')[0]

        if (/equation|mathtype/i.test(value(object, 'ProgID'))) {
            return addText(` ${unreadableMath} `)
        }

        const pictures = findInDrawing(node, 'a:blip').map((el) => value(el, 'r:embed'))
            .concat(findInDrawing(node, 'v:imagedata').map((el) => value(el, 'r:id')))
        const texts = findInDrawing(node, 'w:txbxContent').flatMap((el) => readBlocks(el, word))
        // tulisan pendek di gambar atau grafik yang digambar di Word, contoh: "A", "10 N", nama sumbu
        const isGroup = ['wpg:wgp', 'wpc:wpc', 'v:group'].some((name) => findInDrawing(node, name).length > 0)
        const isLabel = (pictures.length > 0 || isGroup) && texts.every((line) => line.text.trim().length <= 20)

        pictures.forEach((id) => addImage(id, texts.length > 0 || isCropped(node)))
        boxLines.push(...(isLabel ? [] : texts))

        // grafik atau bentuk buatan Word tidak punya file gambar
        if (pictures.length === 0 && (texts.length === 0 || isLabel) && !isDecoration(node)) {
            addImage('')
        }
    }

    const readContent = (node, format) => {
        for (const el of elements(node)) {
            const name = el.nodeName

            if (name === 'w:r') {
                const ownFormat = readFormat(el)

                if (!ownFormat.isHidden) {
                    readContent(el, ownFormat)
                }
            } else if (name === 'w:t') {
                const text = formatText(el.textContent, format)

                // spasi bergaris bawah = titik-titik yang harus diisi siswa
                if (format.style === 'u' && /^\s{3,}$/.test(text)) {
                    addText('______')
                } else {
                    addText(text, format.style)
                }
            } else if (name === 'w:tab') {
                addText(format.style === 'u' ? '______' : '\t')
            } else if (name === 'w:br' || name === 'w:cr') {
                addText('\n')
            } else if (name === 'w:noBreakHyphen') {
                addText('-', format.style)
            } else if (name === 'w:sym') {
                addText(toSymbol(parseInt(value(el, 'w:char'), 16), value(el, 'w:font')), format.style)
            } else if (name === 'm:oMath') {
                const latex = mathToLatex(el)

                addText(latex ? `$${latex}$` : '')
            } else if (name === 'mc:AlternateContent') {
                // isi yang sama disimpan dua kali (versi baru dan lama), cukup baca satu
                readContent({ childNodes: elements(el).slice(0, 1).flatMap((item) => elements(item)) }, format)
            } else if (['w:drawing', 'w:pict', 'w:object'].includes(name)) {
                readDrawing(el)
            } else if (!ignoredTags.includes(name)) {
                readContent(el, format)
            }
        }
    }

    readContent(paragraph, { style: ' ', position: '', font: '' })

    const label = readLabel(paragraph, word, lines.some((line) => line.text))

    if (label) {
        lines[0].text = `${label.text} ${lines[0].text}`
        lines[0].styles = `${' '.repeat(label.text.length + 1)}${lines[0].styles}`
        lines[0].listId = label.listId
    }

    return [...lines, ...boxLines]
}

// ===== tabel dan susunan dokumen =====

// gabungkan beberapa baris menjadi satu baris, dipisah tab
const joinLines = (lines) => {
    return {
        text: lines.map((el) => el.text).join('\t'),
        styles: lines.map((el) => el.styles).join(' '),
        images: lines.flatMap((el) => el.images),
        listId: lines.find((el) => el.listId)?.listId || '',
        isTable: true,
        isWrapped: false
    }
}

const readRow = (row, word) => {
    const cells = elements(row)
        .filter((el) => el.nodeName === 'w:tc')
        .map((el) => readBlocks(el, word).filter((line) => line.text.trim()))

    const labelPattern = /^(\d{1,3}|[A-E])[.)]?$/i
    const height = Math.max(0, ...cells.map((lines) => lines.length))
    const longCells = cells.filter((lines) => lines.length > 1)
    // sel yang barisnya sejajar dibaca ke samping seperti terlihat di Word: huruf "B." dan "C." di satu sel
    // lalu isinya di sel sebelahnya, atau tabel angka
    const isAligned = longCells.length >= 2 && longCells.every((lines) => lines.length === height)
        && (longCells[0].every((line) => labelPattern.test(line.text.trim())) || longCells.flat().every((line) => line.text.trim().length <= 30))

    if (height <= 1 || isAligned) {
        return Array.from({ length: Math.max(height, 1) }, (_, index) => joinLines(cells.map((lines) => lines[index] || newLine())))
    }

    const lines = cells.flat()

    // kolom nomor digabung dengan baris pertama soalnya: "1" + "Ibu kota ..."
    if (labelPattern.test(lines[0].text.trim())) {
        return [joinLines(lines.slice(0, 2)), ...lines.slice(2)]
    }

    return lines
}

const readBlocks = (node, word) => {
    return elements(node).flatMap((el) => {
        if (el.nodeName === 'w:p') {
            return readParagraph(el, word)
        }

        if (el.nodeName === 'w:tr') {
            return child(child(el, 'w:trPr'), 'w:del') ? [] : readRow(el, word)
        }

        // tabel (w:tbl) dan pembungkus lain dibaca isinya
        return ignoredTags.includes(el.nodeName) ? [] : readBlocks(el, word)
    })
}

// jenis gambar dilihat dari isi filenya, bukan dari namanya
const getImageType = (buffer) => {
    if (buffer.subarray(0, 4).toString('hex') === '89504e47') {
        return 'image/png'
    }

    if (buffer.subarray(0, 3).toString('hex') === 'ffd8ff') {
        return 'image/jpeg'
    }

    if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') {
        return 'image/webp'
    }

    return ''
}

// gambar yang bisa dipakai hanya jpg/png/webp maksimal 2MB, selain itu null
const readImage = async (word, target) => {
    if (word.images[target] === undefined) {
        const buffer = target ? await readFile(word, target, maxImageSize) : null
        const contentType = buffer ? getImageType(buffer) : ''

        word.images[target] = contentType ? { buffer, contentType } : null
    }

    return word.images[target]
}

const readWordLines = async (buffer) => {
    const word = {
        zip: await JSZip.loadAsync(buffer),
        totalSize: 0,
        lists: {},
        styles: {},
        counters: {},
        usedLists: [],
        images: {}
    }

    const mainFile = (await readRelations(word, '')).find((el) => el.type === 'officeDocument')?.target || 'word/document.xml'
    const relations = await readRelations(word, mainFile)
    const findTarget = (type) => relations.find((el) => el.type === type)?.target || ''

    word.lists = readLists(await readXml(word, findTarget('numbering')))
    word.styles = readStyles(await readXml(word, findTarget('styles')))

    const document = await readXml(word, mainFile)

    if (!document) {
        throw new Error('Word file has no document')
    }

    const lines = readBlocks(document.getElementsByTagName('w:body')[0], word)

    if (lines.length > maxLines || lines.some((line) => line.text.length > maxLineLength)) {
        throw tooLongError
    }

    for (const line of lines) {
        const images = []

        for (const { id, isChanged } of line.images) {
            const image = await readImage(word, relations.find((el) => el.id === id)?.target || '')

            images.push(image && { ...image, isChanged })
        }

        line.images = images
    }

    return lines
}

module.exports = { readWordLines, imageMark }
