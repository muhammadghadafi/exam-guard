const { readWordLines, imageMark } = require('./wordReader')

const optionKeys = ['A', 'B', 'C', 'D', 'E']

// ===== pola baris yang dikenali (huruf besar/kecil sama saja) =====

// "1. Soal" / "1) Soal" / "Soal nomor 1. ...", tapi bukan "2.500 liter"
const numberPattern = /^(?:(?:soal|nomor|no\.?)\s+)*(\d{1,3})\s*(\.\)|[.)])(?!\d)\s*/i
// "Soal 1" di baris sendiri, dan kolom nomor di tabel ("1" lalu tab lalu soal)
const numberTitlePattern = /^(?:soal|nomor|no\.?|question)\s*(?:nomor|no\.?)?\s*(\d{1,3})\s*(:?)\s*$/i
const numberColumnPattern = /^(\d{1,3})(\t)\s*(?=.*[a-z]{2})/i
// "A. Jakarta" / "a) Jakarta" / "(A) Jakarta", bintang di depan = kunci jawaban
const optionPattern = /^\*?\s*(\(?)([a-e])\s?(\.\)|[.)])\s*/i
const optionColumnPattern = /^()([A-E])(\t)\s*/
// "A Jakarta" atau "A, Jakarta" tanpa titik, hanya dipakai kalau baris di dekatnya juga pilihan
const optionLoosePattern = /^([A-E])(?:\s*,)?\s+(?=\S)/
// huruf pilihan di mana saja dalam satu baris: "A. 2   B. 4", dan kunci di baris yang sama
const optionMarkPattern = /(^|\s+)(\*?\(?([a-e])(?:\.\)|[.)]))/gi
const keyMarkPattern = /(?:\t|\s{2,})(?=(?:kunci|jawaban|jawab|jwb|answer|key)\b[^:=]{0,12}[:=])/i

// "Kunci: B" / "Jawaban: B" / "Kunci Jawaban B"
const keyWord = '(?:kunci(?:\\s+jawaban)?|jawaban(?:nya)?(?:\\s+(?:yang\\s+)?benar)?|jawab|jwb|kj|answer(?:\\s+key)?|ans|key)'
const keyPattern = new RegExp(`^${keyWord}\\s*(?:[:=.;]\\s*\\(?([a-e])\\)?(?=$|[\\s.),])|\\(?([a-e])\\)?\\s*[.)]?$)`, 'i')
// "Jawaban: proses tumbuhan membuat ..." dan pembahasan, tidak boleh tampil ke siswa
const answerPattern = new RegExp(`^${keyWord}\\s*(?:[:=;]|$)`, 'i')
const explanationPattern = /^(?:pembahasan|penjelasan|penyelesaian|solusi|alasan|explanation|solution)\s*(?:[:=;]|$)/i
// "KUNCI JAWABAN" di baris sendiri = daftar kunci di akhir dokumen
const keyTitlePattern = /^(?:(?:kunci\s+jawaban|answer\s+keys?)\b[^:=]{0,60}|kunci)\s*[:.]?$/i
// baris yang isinya cuma nomor dan huruf kunci: "1. B  2. C" / "1-5: ACBDA"
const keyListPattern = /^\(?\d(?=.*[a-eA-E])(?:\d|\b(?:[a-e]|[A-E]+)\b|[\s.,;:)(=|/–-])+$/
// tabel kunci yang dicentang: baris "A" berisi tanda di kolom nomornya
const tickPattern = /^[√✓✔☑■●•*vx]$/i

const typePattern = /^(?:jenis|tipe)(?:\s+soal)?\s*[:=]\s*(essay|esai|uraian|isian|pg|pilihan\s+ganda)/i
const pointPattern = /^(?:poin|skor|bobot|nilai|point|score)(?:\s+(?:soal|nilai|maksimal))?\s*[:=]\s*(\d{1,3})\s*(?:poin|point)?\.?$/i
// poin di akhir pertanyaan: "Jelaskan ... (skor 10)"
const pointSuffixPattern = /\s*[([](?:poin|skor|bobot|nilai|point|score)\s*[:=]?\s*(\d{1,3})[)\]]\s*$/i

// judul bagian: "A. PILIHAN GANDA" / "II. Uraian" / "Berilah tanda silang ..." / "Jawablah pertanyaan ..."
const sectionLabel = '^(?:([a-e]|[ivx]{1,4}|\\d)\\s*[.)]\\s*)?'
const sectionPattern = new RegExp(`${sectionLabel}(?:(?:soal|bagian|bentuk)\\s*(?:[–-]\\s*)?)*(?:(?:[a-e]|[ivx]{1,4}|\\d)\\s*[.:)]?\\s+)?(?:(pilihan\\s*ganda|pg|(?:complex\\s+)?multiple\\s+choices?)|essays?|esai|essai|uraian|isian)(?=\\s*$|\\s*[:.!(,–-]|\\s+(?:singkat|kompleks|biasa|objektif|terbatas|bebas|tests?|questions?)\\b)`, 'i')
const orderWord = '(?:pilihlah|pilih\\s+(?:salah\\s+)?satu|pilih\\s+jawaban|(?:berilah|beri)\\s+tanda|silanglah|hitamkan(?:lah)?|jawablah|isilah|kerjakanlah|choose\\s+(?:the|one|a)|answer\\s+the)'
const sectionOrderPattern = new RegExp(`${sectionLabel}${orderWord}\\b`, 'i')
const orderPattern = new RegExp(`\\b${orderWord}\\b`, 'i')

// petunjuk ujian: judulnya, dan kalimat yang biasa ada di dalamnya
const instructionPattern = /^(?:petunjuk|tata\s+tertib|peraturan|ketentuan|perhatian|instruksi|instructions?|directions?)\b/i
const instructionLinePattern = /\b(?:identitas|nomor\s+peserta|lembar\s+jawab|pengawas|naskah\s+soal|waktu\s+(?:yang\s+)?(?:di)?sediakan|berdoa(?:lah)?|basmal|menyontek|mencontek)/i
const closingPattern = /^\W*(?:selamat\s+(?:mengerjakan|bekerja)|semoga\s+(?:sukses|berhasil)|good\s*luck)/i
// catatan guru dari kisi-kisi, bukan bagian soal
const notePattern = /^(?:kd|kompetensi\s+dasar|indikator(?:\s+soal)?|level(?:\s+kognitif)?|ranah(?:\s+kognitif)?|tingkat\s+kesulitan)\b[\s.\d]*:/i

// teks atau gambar untuk soal berikutnya: "Bacalah teks berikut untuk menjawab soal nomor 5-7!"
const rangeWord = '(?:-|–|—|,|s\\s*[./]?\\s*d\\.?|sampai(?:\\s+dengan)?|hingga|dan|to|and|&)'
const rangePattern = new RegExp(`(?:(?:untuk|for|to)\\s+)?(?:(?:menjawab|mengerjakan|answer(?:ing)?)\\s+)?(?:the\\s+)?(?:soal|pertanyaan|questions?|numbers?|nomor|no\\.)(?:-soal)?\\s*(?:nomor|numbers?|no\\.?)?\\s*:?\\s*(\\d{1,3}(?:\\s*${rangeWord}+\\s*(?:nomor|no\\.?)?\\s*\\d{1,3})*)`, 'i')
const sourceWord = 'teks|wacana|bacaan|cerita|puisi|pantun|kutipan|penggalan|paragraf|gambar|grafik|diagram|bagan|tabel|data|peta|dialog|percakapan|pernyataan|ilustrasi|text|passage|dialogue?|picture|table|graph|chart'
const stimulusPattern = new RegExp(`^(?:(?:perhatikan(?:lah)?|bacalah|baca|cermati(?:lah)?|simak(?:lah)?|amati(?:lah)?|read|look\\s+at)\\b.*\\b)?(?:${sourceWord}|following)\\b`, 'i')
// "teks di atas" / "gambar tersebut" / "the text above": soalnya butuh teks atau gambar sebelumnya
const referencePattern = new RegExp(`\\b(?:${sourceWord})\\s+(?:\\S+\\s+)?(?:di\\s*atas|tersebut|itu|above)\\b|\\b(?:above|the)\\s+(?:text|passage|dialogue?|picture|table|graph|chart)\\b`, 'i')
const pictureWord = /\b(?:gambar|grafik|diagram|peta|foto|kurva|bagan|skema|picture|figure|graph|chart|map)\b/i
const listWord = /\b(?:perhatikan|cermati|amati|berikut|dibawah|bawah|following)\b/i

// ===== langkah 1: merapikan baris =====

const isImageOnly = (line) => {
    return line.text.replaceAll(imageMark, '').trim() === ''
}

// ambil sebagian baris tanpa spasi di ujungnya, gaya huruf dan gambarnya ikut terpotong
const cutLine = (line, from, to = line.text.length) => {
    const start = from + line.text.slice(from, to).search(/\S|$/)
    const end = start + line.text.slice(start, to).trimEnd().length
    const countImages = (text) => text.split(imageMark).length - 1
    const firstImage = countImages(line.text.slice(0, start))

    return {
        ...line,
        text: line.text.slice(start, end),
        styles: line.styles.slice(start, end),
        images: line.images.slice(firstImage, firstImage + countImages(line.text.slice(start, end)))
    }
}

// deretan spasi atau tab yang sangat panjang dipendekkan, supaya pencarian pola tetap cepat
const shortenSpaces = (line) => {
    const parts = [...line.text.matchAll(/(\s{1,20})\s*|\S+/g)].map((match) => [match.index, match.index + (match[1] || match[0]).length])

    return {
        ...line,
        text: parts.map(([start, end]) => line.text.slice(start, end)).join(''),
        styles: parts.map(([start, end]) => line.styles.slice(start, end)).join('')
    }
}

// gambar di depan tulisan dipindah ke belakang, supaya nomor atau huruf pilihannya tetap di awal baris
const moveImages = (line) => {
    const marks = line.text.match(new RegExp(`^[${imageMark}\\s]*(?=[^${imageMark}\\s])`))[0]
    const total = marks.split(imageMark).length - 1

    return {
        ...line,
        text: `${line.text.slice(marks.length)}${imageMark.repeat(total)}`,
        styles: `${line.styles.slice(marks.length)}${' '.repeat(total)}`,
        images: [...line.images.slice(total), ...line.images.slice(0, total)]
    }
}

// nomor di awal baris: { value, style, rest }
const getNumber = (line) => {
    const match = line.text.match(numberPattern) || line.text.match(numberTitlePattern) || line.text.match(numberColumnPattern)

    return match && { value: Number(match[1]), style: match[2], rest: cutLine(line, match[0].length) }
}

// bentuk huruf pilihan, contoh: "A." dan "a)" berbeda
const getOptionStyle = (label) => {
    return label.replace('*', '').replace(/[a-e]/, 'a').replace(/[A-E]/, 'A')
}

// huruf pilihan di awal baris: { key, label, style, rest }
const getOption = (line) => {
    const match = line.text.match(optionPattern) || (line.hasOptionColumn && line.text.match(optionColumnPattern))

    if (!match) {
        return null
    }

    const label = `${match[1]}${match[2]}${match[3].trim() || '.'}`

    return { key: match[2].toUpperCase(), label, style: getOptionStyle(label), rest: cutLine(line, match[0].length) }
}

// pilihan terdekat di atas (step -1) atau di bawah (step 1) baris ini, berhenti di nomor soal
const findNearOption = (lines, index, step) => {
    for (let i = index + step; Math.abs(i - index) <= 3 && lines[i] && !getNumber(lines[i]); i += step) {
        const option = getOption(lines[i])

        if (option) {
            return option
        }
    }

    return null
}

// "B Jakarta" tanpa titik dianggap pilihan kalau baris-baris di dekatnya berurutan A, B, C
const fixLooseOption = (line, index, lines) => {
    const getKey = (el) => el && (getOption(el)?.key || el.text.match(optionLoosePattern)?.[1])
    const loose = line.isTable || getOption(line) || getNumber(line) ? null : line.text.match(optionLoosePattern)
    const first = index - optionKeys.indexOf(loose?.[1])

    if (!loose || !['A', 'B', 'C'].every((key, position) => getKey(lines[first + position]) === key)) {
        return line
    }

    return { ...line, text: `${loose[1]}. ${line.text.slice(loose[0].length)}`, styles: `  ${line.styles.slice(loose[0].length - 1)}` }
}

// baris tabel "A | Jakarta" adalah pilihan kalau kolomnya cuma dua dan hurufnya lengkap A sampai D,
// selain itu tabel data biasa
const markOptionColumns = (lines) => {
    const rows = lines.filter((line) => {
        return line.isTable && optionColumnPattern.test(line.text) && line.text.split('\t').filter((cell) => cell.trim()).length <= 2
    })
    const isOptions = rows.map((line) => line.text[0]).join('').startsWith('ABCD') && !lines.some((line) => getOption(line)?.key === 'A')

    return isOptions ? lines.map((line) => ({ ...line, hasOptionColumn: rows.includes(line) })) : lines
}

// semua huruf pilihan di satu baris, termasuk yang di tengah
const findMarks = (line, row) => {
    const marks = []

    for (const match of line.text.matchAll(optionMarkPattern)) {
        const start = match.index + match[1].length
        const end = start + match[2].length
        const last = marks.at(-1)

        marks.push({
            row,
            start,
            end,
            key: match[3].toUpperCase(),
            style: getOptionStyle(match[2]),
            isSeparated: match[1].includes('\t') || match[1].length > 1,
            // "C. B. J. Habibie": huruf tepat sesudah huruf pilihan biasanya isi pilihannya
            isAfterLabel: Boolean(last) && line.text.slice(last.end, start).trim() === '',
            isEmpty: line.text.slice(end).trim() === ''
        })
    }

    return marks
}

// memilih huruf yang benar-benar pilihan jawaban, dari semua huruf yang bentuknya sama di satu soal
const chooseMarks = (marks, hasOptionE) => {
    const isBefore = (a, b) => a.row < b.row || (a.row === b.row && a.start < b.start)
    // di satu baris hurufnya harus urut naik: "A. ... D. ..."
    const isInOrder = (mark, chosen) => {
        const sameRow = chosen.filter((el) => el.row === mark.row)

        return sameRow.every((el) => (el.start < mark.start) === (el.key < mark.key) && el.key !== mark.key)
            && (mark.key === 'A' || sameRow.some((el) => el.start < mark.start))
    }

    // 1. yang jelas: di awal baris, atau dipisah tab / spasi banyak
    const clear = []

    marks.forEach((mark) => {
        if (mark.start === 0 || (mark.isSeparated && !mark.isAfterLabel && !mark.isEmpty && mark.key !== 'A' && isInOrder(mark, clear))) {
            clear.push(mark)
        }
    })

    // 2. huruf yang masih kurang dicari di tengah baris: "adalah ... A. 2" lalu "B. 4" di bawahnya.
    // "D. bakteri E. coli" di ujian yang pilihannya cuma sampai D tidak dipecah
    const chosen = [...clear]
    const hasKey = (key) => clear.some((mark) => mark.key === key)

    optionKeys.filter((key) => !hasKey(key) && (key !== 'E' || hasOptionE || !hasKey('D'))).forEach((key) => {
        const firstB = marks.find((mark) => mark.key === 'B')
        const found = marks.filter((mark) => mark.key === key && (!mark.isEmpty || mark.isAfterLabel || mark.isSeparated) && isInOrder(mark, chosen)
            // A harus sebelum B, E harus sesudah D
            && (key !== 'A' || (firstB && isBefore(mark, firstB)))
            && (key !== 'E' || chosen.some((el) => el.key === 'D' && isBefore(el, mark))))

        if (found.length > 0) {
            chosen.push(key === 'A' ? found.at(-1) : found[0])
        }
    })

    const isComplete = optionKeys.slice(0, 4).every((key) => chosen.some((mark) => mark.key === key))

    return isComplete ? chosen : clear
}

// huruf salah ketik, contoh a, c, c, d, e: ada yang dobel padahal jumlahnya pas, jadi dibetulkan sesuai urutan
const fixOptionKeys = (lines) => {
    const options = lines.map((line) => getOption(line)).filter((option) => option)
    const keys = options.map((option) => option.key)
    const isRestarted = keys.some((key, index) => index > 0 && key === 'A' && index < keys.length - 1)
    const isWrong = new Set(keys).size < keys.length && new Set(options.map((option) => option.style)).size === 1

    if (![4, 5].includes(keys.length) || keys[0] !== 'A' || isRestarted || !isWrong) {
        return lines
    }

    let position = 0

    return lines.map((line) => {
        if (!getOption(line)) {
            return line
        }

        const key = optionKeys[position++]

        return { ...line, text: line.text.replace(/[a-e]/i, (letter) => letter < 'a' ? key : key.toLowerCase()) }
    })
}

// satu soal bisa berisi dua daftar: pilihan A yang muncul lagi di awal baris berarti daftar baru
const groupByList = (lines) => {
    const groups = [[]]

    lines.forEach((line) => {
        if (getOption(line)?.key === 'A' && groups.at(-1).some((el) => getOption(el))) {
            groups.push([])
        }

        groups.at(-1).push(line)
    })

    return groups
}

// memecah baris satu daftar: tiap pilihan dan baris kunci menjadi baris sendiri
const splitLines = (lines, hasOptionE) => {
    const marks = lines.flatMap((line, row) => keyListPattern.test(line.text) ? [] : findMarks(line, row))
    const chosen = [...new Set(marks.map((mark) => mark.style))].flatMap((style) => chooseMarks(marks.filter((mark) => mark.style === style), hasOptionE))

    return lines.flatMap((line, row) => {
        const starts = [0, ...chosen.filter((mark) => mark.row === row).map((mark) => mark.start)].sort((a, b) => a - b)
        const keyMark = line.text.search(keyMarkPattern)

        if (keyMark > starts.at(-1)) {
            starts.push(keyMark)
        }

        return starts
            .map((start, index) => cutLine(line, start, starts[index + 1]))
            .filter((part) => part.text)
    })
}

// baris-baris dikelompokkan per soal: dari satu nomor sampai sebelum nomor atau judul bagian berikutnya
const groupByNumber = (lines) => {
    const groups = [[]]

    lines.forEach((line) => {
        if (getNumber(line) || sectionPattern.test(line.text) || sectionOrderPattern.test(line.text)) {
            groups.push([])
        }

        groups.at(-1).push(line)
    })

    return groups
}

// judul bagian: { label, type }, kecuali tulisannya ternyata isi pilihan ("B. Uraian") atau pertanyaan ("5. Pilihlah ...")
const getTitle = (line, index, lines) => {
    const name = line.text.match(sectionPattern)
    const title = name || line.text.match(sectionOrderPattern)

    if (!title) {
        return null
    }

    if (line.option) {
        const position = optionKeys.indexOf(line.option.key)
        const isNear = (option, key) => option && option.key === key && option.style === line.option.style

        if (isNear(findNearOption(lines, index, -1), optionKeys[position - 1]) || isNear(findNearOption(lines, index, 1), optionKeys[position + 1])) {
            return null
        }
    }

    if (line.number) {
        const next = lines[index + 1] && getNumber(lines[index + 1])

        if (!next || next.value === line.number.value + 1) {
            return null
        }
    }

    return { label: title[1] || '', type: !name ? '' : name[2] ? 'pg' : 'essay' }
}

// memecah baris lalu menandai mana yang nomor, pilihan, dan judul bagian
const prepareLines = (wordLines) => {
    const tidyLines = wordLines
        .map((line) => cutLine({ ...shortenSpaces(line), source: line.text }, 0))
        .filter((line) => line.text)
        .map((line) => isImageOnly(line) ? line : moveImages(line))
        .map((line, index, all) => fixLooseOption(line, index, all))

    const hasOptionE = tidyLines.some((line, index) => getOption(line)?.key === 'E' && index > 0 && getOption(tidyLines[index - 1]))

    const lines = groupByNumber(tidyLines)
        .flatMap((group) => fixOptionKeys(groupByList(markOptionColumns(group)).flatMap((list) => splitLines(list, hasOptionE))))
        .map((line) => ({ ...line, number: getNumber(line), option: getOption(line) }))

    // kalimat perintah tanpa huruf atau angka di depannya baru dianggap judul kalau soal di atasnya sudah lengkap
    let isComplete = true

    return lines.map((line, index, all) => {
        const title = getTitle(line, index, all)

        if (title && (title.label || title.type || isComplete)) {
            isComplete = true

            return { ...line, title, number: null, option: null }
        }

        if (line.number) {
            isComplete = false
        } else if (line.option?.key === 'B' || keyPattern.test(line.text)) {
            isComplete = true
        }

        return line
    })
}

// teks akhir satu baris: tanda gambar dibuang, kata bergaris bawah menjadi rumus \underline
const toText = (line) => {
    const letters = [...line.styles].filter((style, index) => line.text[index].trim())
    const isAllUnderlined = letters.every((style) => style === 'u')

    // satu potongan = huruf berurutan yang gayanya sama
    const parts = [...line.styles.matchAll(/(.)\1*/g)].map((match) => {
        const part = line.text.slice(match.index, match.index + match[0].length)

        if (match[1] !== 'u' || isAllUnderlined) {
            return part
        }

        return part.replace(/[^\s$]+/g, (word) => {
            return `$\\underline{\\text{${word.replace(/\\/g, '').replace(/[{}#%_^~&]/g, '\\$&')}}}$`
        })
    })

    return parts.join('')
        .replaceAll(imageMark, '')
        .replaceAll('\t', line.isTable ? ' | ' : ' ')
        .replace(/ {2,}/g, ' ')
        // baris tabel yang selnya kosong semua
        .replace(/^[|\s]+$/, '')
        .trim()
}

// pilihan ditandai guru sebagai kunci: sebagian besar hurufnya tebal, berwarna, atau bergaris bawah
const isMarkedLine = (line) => {
    const letters = [...line.styles].filter((style, index) => line.text[index].trim())

    return letters.length > 0 && letters.filter((style) => style !== ' ').length >= letters.length / 2
}

// ===== langkah 2: mencari nomor soal =====

// nomor-nomor di tiap bagian ujian, lengkap dengan keadaan sampai nomor berikutnya:
// - isComplete    : sudah ada pilihan jawaban atau kunci
// - hasText       : ada tulisan lagi setelah lengkap, bisa jadi teks bacaan soal berikutnya
// - isExplaining  : tulisan itu jawaban atau pembahasan
// - isInstruction : daftar petunjuk ujian
const readNumbers = (lines) => {
    const sections = [[]]
    let headingIndex = -1

    lines.forEach((line, index) => {
        const { text, number, option, title } = line
        const numbers = sections.at(-1)
        const last = numbers.at(-1)

        if (title) {
            sections.push([])

            // nomor di atas judul bagian pertama ("A" / "I") pasti petunjuk kalau tidak ada pilihannya
            if (sections.length === 2 && /^(?:a|i|1)?$/i.test(title.label) && !numbers.some((el) => el.isComplete)) {
                numbers.forEach((el) => { el.isInstruction = true })
            }
        } else if (number && !keyListPattern.test(text)) {
            numbers.push({ index, value: number.value, style: number.style, listId: line.listId, isComplete: false, hasText: false, isExplaining: false, isInstruction: false })
        } else if (sections.length === 1 && !last && instructionPattern.test(text) && !orderPattern.test(text)) {
            headingIndex = index
        } else if (last && (option?.key === 'B' || keyPattern.test(text) || typePattern.test(text))) {
            last.isComplete = true
            last.hasText = false
        } else if (last && (answerPattern.test(text) || (last.isComplete && explanationPattern.test(text)))) {
            last.isComplete = true
            last.isExplaining = true
        } else if (last && !option) {
            last.hasText = true
        }
    })

    // daftar petunjuk: nomor yang urut di bawah judul "PETUNJUK", selesai kalau nomornya mulai lagi
    const first = sections[0]
    const end = first.findIndex((el, index) => index > 0 && el.value <= first[index - 1].value)
    const list = end === -1 ? first : first.slice(0, end)
    const isList = end !== -1 || sections.length > 1

    if (isList && !list.some((el) => el.isComplete) && (headingIndex !== -1 || list.some((el) => instructionLinePattern.test(lines[el.index].text)))) {
        list.forEach((el) => { el.isInstruction = true })
    }

    return sections
}

// kejanggalan kalau nomor ini adalah soal sesudah soal `from`
const getStepCost = (from, number) => {
    const instructionCost = number.isInstruction && !number.isComplete ? 6 : 0

    if (!from) {
        return instructionCost + (number.value === 1 ? 0 : 1)
    }

    const step = number.value - from.value

    if (step === 1) {
        return instructionCost + (number.style === from.style ? 0 : 1)
    }

    // nomor loncat atau dobel masih mungkin salah ketik, mundur ke 1 berarti bagian baru, selain itu aneh
    return instructionCost + (step >= 0 ? 4 : number.value === 1 ? 6 : 8)
}

// kejanggalan kalau nomor ini bukan soal, tapi daftar bernomor di dalam soal `from` atau di teks bacaan
const getListCost = (from, number, state) => {
    if (number.isInstruction) {
        return 0
    }

    const isSameList = Boolean(number.listId) && number.listId === from?.listId
    const isInOrder = number.value === 1 || number.value === state.lastItem?.value + 1
        || (Boolean(number.listId) && number.listId === state.lastItem?.listId)
    let cost = isSameList ? 6 : 0

    if (!state.isComplete) {
        // nomor yang pas untuk soal berikutnya malah dilewati
        const isSkipped = number.value === from.value + 1 && number.style === from.style

        return cost + (isInOrder ? 0 : 3) + (isSkipped ? 2 : 0)
    }

    // dua daftar pilihan di dalam satu soal
    if (number.isComplete) {
        cost += 8
    }

    if (state.isExplaining) {
        return cost + 1
    }

    // nomor tepat sesudah pilihan jawaban hampir pasti soal baru
    return cost + (state.hasText ? 2 : 8)
}

// memilih nomor mana yang benar-benar nomor soal: semua kemungkinan dinilai kejanggalannya,
// lalu diambil susunan yang paling wajar. Dengan begini satu nomor yang aneh tidak merusak soal lain
const findQuestionNumbers = (numbers) => {
    const hasOptions = numbers.some((el) => el.isComplete)
    // susunan terbaik yang berakhir di nomor ke-i: { cost, previous }
    const best = numbers.map(() => ({ cost: Infinity, previous: -1 }))
    let result = { cost: Infinity, last: -1 }

    // i = -1 berarti belum ada soal
    for (let i = -1; i < numbers.length; i++) {
        const from = numbers[i]
        const state = from ? { ...from, lastItem: null } : { isComplete: true, hasText: true, isExplaining: false, lastItem: null }
        let cost = from ? best[i].cost : 0
        let totalPassage = 0

        const getMissingCost = () => {
            if (!from || state.isComplete || !hasOptions) {
                return 0
            }

            return state.lastItem ? 3 : 1
        }

        for (let k = i + 1; k < numbers.length; k++) {
            const number = numbers[k]
            const total = cost + getMissingCost() + getStepCost(from, number)

            if (total < best[k].cost) {
                best[k] = { cost: total, previous: i }
            }

            cost += getListCost(from, number, state)

            if (state.isComplete && !state.isExplaining && !number.isInstruction) {
                totalPassage++
            }

            if (number.isComplete) {
                state.isComplete = true
                state.hasText = number.hasText
                state.isExplaining = number.isExplaining
            }

            state.lastItem = number
        }

        // teks bacaan harus punya soal sesudahnya, dan nomor yang mulai lagi dari 1 harus punya nomor 2
        cost += getMissingCost() + totalPassage * 7 + (from?.value === 1 && best[i].previous !== -1 ? 3 : 0)

        if (cost < result.cost) {
            result = { cost, last: i }
        }
    }

    const indexes = []

    for (let i = result.last; i !== -1; i = best[i].previous) {
        indexes.unshift(numbers[i].index)
    }

    return indexes
}

// ===== langkah 3: daftar kunci di akhir dokumen =====

// judul kolom dan teks sesudah hurufnya dibuang: "1. Jawaban: B" / "1. B. Jakarta" → "1. B"
const cleanKeyLine = (text) => {
    return text
        .replace(/\b(?:no|nomor|soal|kunci|jawaban|jawab)\b\.?/gi, ' ')
        .replace(/^(\s*\d{1,3}\s*[.):]*\s*[a-e]\s*[.)])\s*[^\s\d].*$/i, '$1')
}

const isKeyList = (text) => {
    return /^[\sa-e\d.,;:)(=|/–-]*$/i.test(cleanKeyLine(text)) || text.split('\t').some((cell) => tickPattern.test(cell.trim()))
}

// baris pertama daftar kunci mulai dari baris `from`, atau akhir dokumen kalau tidak ada
const findKeyStart = (lines, from) => {
    const index = lines.findIndex((line, i) => {
        if (i < from || !keyTitlePattern.test(line.text) || keyPattern.test(line.text) || !lines.slice(from, i).some((el) => el.number || el.option)) {
            return false
        }

        const rest = lines.slice(i + 1)
        const next = rest.find((el) => el.number)

        // "Kunci jawaban:" milik satu soal saja kalau di bawahnya masih ada soal lain
        return !next || next.number.value === 1 || isKeyList(next.text) || !rest.some((el) => el.option?.key === 'D')
    })

    return index === -1 ? lines.length : index
}

// baris sesudah daftar kunci. Di bawahnya bisa ada soal lain lagi: kelihatan dari banyaknya pilihan A B C D
// yang berurutan. Kalau cuma satu dua, itu isi jawaban essay
const findKeyEnd = (lines, keyStart) => {
    const isList = (line, index) => {
        const keys = lines.slice(index, index + 12).flatMap((el) => el.option ? [el.option.key] : [])

        return line.option?.key === 'A' && keys.slice(0, 4).join('') === 'ABCD'
    }
    const rest = lines.map((line, index) => index).slice(keyStart + 1)
    const lists = rest.filter((index) => isList(lines[index], index))
    const totalNumbers = rest.filter((index) => lines[index].number).length

    if (lists.length < 3 || lists.length < totalNumbers / 2) {
        return lines.length
    }

    // baris kunci terakhir sebelum soal baru, minimal ada satu hurufnya
    const isKeyLine = (line) => !line.option && isKeyList(line.text) && /[a-e]/i.test(cleanKeyLine(line.text))

    return rest.findLast((index) => index < lists[0] && isKeyLine(lines[index])) + 1 || keyStart + 1
}

// dokumen dipotong di tiap daftar kunci, supaya kunci hanya dipakai soal di atasnya
const splitByKeys = (lines) => {
    const parts = []

    for (let start = 0; start < lines.length;) {
        const keyStart = findKeyStart(lines, start)
        const keyEnd = keyStart === lines.length ? keyStart : findKeyEnd(lines, keyStart)

        parts.push({ lines: lines.slice(start, keyStart), keyLines: lines.slice(keyStart, keyEnd) })
        start = keyEnd
    }

    return parts
}

// tabel kunci yang dicentang: baris "A" dicentang di kolom nomor, atau baris nomor dicentang di kolom huruf
const readTickTable = (lines) => {
    const result = []
    // isi baris judul tabel: nomor soal, atau huruf A sampai E
    let columns = []

    for (const line of lines) {
        const cells = line.source.split('\t').map((el) => el.trim())
        const ticks = cells.map((el, index) => index).filter((index) => index > 0 && tickPattern.test(cells[index]) && columns[index])

        if (cells.filter((el) => /^\d{1,3}$/.test(el)).length >= 3 || optionKeys.slice(0, 4).every((key) => cells.includes(key))) {
            columns = cells
        } else if (/^(?:[a-e]|\d{1,3})[.)]?$/i.test(cells[0])) {
            ticks.forEach((index) => {
                const [number, key] = [cells[0], columns[index]].sort()

                result.push({ number: parseInt(number), key: key[0].toUpperCase() })
            })
        }
    }

    return result
}

// pasangan nomor dan kunci dari daftar kunci: [{ number, key }]. Bentuknya boleh "1. B  2. C", "1-5: ACBDA",
// atau tabel "1 | 2 | 3" lalu "B | C | A"
const readKeyList = (lines) => {
    const ticks = readTickTable(lines)

    if (ticks.length > 0) {
        return ticks
    }

    const result = []
    let numbers = []
    let letters = []
    // huruf yang tidak ada nomornya sama sekali
    const looseLetters = []
    // "1. a) Chest pass" di bagian jawaban essay bukan kunci pilihan ganda
    let isEssay = false

    // sederet nomor dipasangkan dengan sederet huruf sesudahnya
    const savePairs = () => {
        // "1-5" berarti nomor 1 sampai 5
        if (numbers.length === 2 && letters.length === numbers[1] - numbers[0] + 1) {
            numbers = letters.map((letter, index) => numbers[0] + index)
        }

        if (numbers.length === letters.length) {
            numbers.forEach((number, index) => result.push({ number, key: letters[index] }))
        } else if (numbers.length === 0) {
            looseLetters.push(...letters)
        }

        numbers = []
        letters = []
    }

    for (const line of lines) {
        if (/[a-z]{4}/i.test(line.text)) {
            isEssay = /\b(?:essays?|esai|essai|uraian|isian)\b/i.test(line.text) || (isEssay && !/\b(?:pilihan\s*ganda|pg|multiple)\b/i.test(line.text))
        }

        if (isEssay || !isKeyList(line.text)) {
            savePairs()
            continue
        }

        for (const item of cleanKeyLine(line.text).match(/\d+|[a-e]/gi) || []) {
            if (/\d/.test(item)) {
                if (letters.length > 0) {
                    savePairs()
                }

                numbers.push(Number(item))
            } else {
                letters.push(item.toUpperCase())
            }
        }
    }

    savePairs()

    return result.length > 0 ? result : looseLetters.map((key, index) => ({ number: index + 1, key }))
}

// ===== langkah 4: membaca soal dari atas ke bawah =====

const getOptionLines = (question) => {
    return question.options.filter((el) => el).map((el) => [el.label, el.lines.join('\n')].join(' ').trim())
}

const readQuestions = (lines) => {
    const numberIndexes = readNumbers(lines).flatMap((numbers) => findQuestionNumbers(numbers))
    // kop di awal dokumen, kadang diulang lagi di halaman berikutnya
    const headerEnd = lines.findIndex((line) => line.title || line.number || line.option || instructionPattern.test(line.text) || rangePattern.test(line.text) || stimulusPattern.test(line.text))
    const headerTexts = lines.slice(0, Math.max(headerEnd, 0)).map((line) => toText(line)).filter((text) => text.length >= 10)

    const questions = []
    // soal yang sedang dibaca
    let current = null
    let lastNumber = 0
    // jenis soal menurut judul bagian: '' / 'pg' / 'essay'
    let section = ''
    // sedang membaca pembahasan, isinya tidak dipakai
    let isExplaining = false
    // teks atau gambar untuk soal berikutnya: { lines, images, from, to }
    let stimulus = null
    let isReadingStimulus = false
    // baris yang belum jelas milik soal mana, dan baris yang pasti tidak dipakai (ditampilkan ke guru)
    let looseLines = []
    const skippedLines = []
    const keyLines = []

    // ----- keadaan soal yang sedang dibaca -----

    // pilihan sudah mulai atau sudah ada baris kunci
    const isComplete = () => {
        return !current || current.isClosed || current.options.length >= 2
    }

    // pilihan A sampai D sudah ada
    const isFull = () => {
        return !current || current.isClosed || current.options.length >= 4
    }

    // baris soal berikutnya di bagian yang sama
    const findNextQuestion = (index) => {
        const next = lines.findIndex((line, i) => i > index && (line.title || numberIndexes.includes(i)))

        return next === -1 ? lines.length : next
    }

    // pilihan A sampai D masih ada di bawah, sebelum soal berikutnya
    const hasOptionsAhead = (index) => {
        return lines.slice(index + 1, findNextQuestion(index)).some((line) => line.option?.key === 'D')
    }

    // pilihan A muncul lagi padahal pilihan soal ini sudah lengkap: ada soal yang nomornya tidak tertulis,
    // atau pilihan sebelumnya ternyata daftar pernyataan. Kelihatan dari nomor soal berikutnya
    const isMissingNumber = (index) => {
        const next = lines[findNextQuestion(index)]?.number

        if (current.isClosed || !next) {
            return current.isClosed || !listWord.test(current.lines.join(' '))
        }

        return next.value !== current.number + 1
    }

    const skipLooseLines = () => {
        skippedLines.push(...looseLines.map((el) => toText(el) || '[gambar]'))
        looseLines = []
    }

    // teks bacaan yang tidak punya soal
    const skipStimulus = () => {
        if (isReadingStimulus) {
            skippedLines.push(...stimulus.lines)
        }

        stimulus = null
        isReadingStimulus = false
    }

    // pertanyaan selesai dibaca, kecuali pilihannya masih ada di bawah
    const closeQuestion = (index) => {
        current.isClosed = current.options.length > 0 || !hasOptionsAhead(index)
    }

    // ----- mengisi soal -----

    const addText = (line) => {
        let text = toText(line)
        const point = text.match(pointSuffixPattern)

        if (point) {
            current.point = Number(point[1]) || 1
            text = text.replace(pointSuffixPattern, '')
        }

        if (text) {
            current.lines.push(text)
        }

        current.images.push(...line.images)
    }

    // "untuk menjawab soal nomor 5-7" dibuang karena nomor soal di aplikasi bisa diacak
    const startStimulus = (line, from = 0, to = 0) => {
        if (!isReadingStimulus) {
            stimulus = { lines: [], images: [], from: 0, to: 0 }
        }

        stimulus.from = from || stimulus.from
        stimulus.to = to || stimulus.to
        stimulus.images.push(...line.images)
        isReadingStimulus = true

        const text = toText(line).replace(rangePattern, '').replace(/\(\s*\)/g, '').replace(/\s+([!.,:])/g, '$1').replace(/^[\s,.:;]+/, '').trim()

        if (/[a-z]{3}/i.test(text)) {
            stimulus.lines.push(text[0].toUpperCase() + text.slice(1))
        }
    }

    const startQuestion = (number, style, rest) => {
        const text = toText(rest)
        const looseText = looseLines.map((el) => toText(el)).join('\n')

        // teks bacaan tanpa judul: soalnya bilang "teks di atas", atau teksnya panjang dan bukan pembahasan
        if (!stimulus && current && !isExplaining && looseText && (referencePattern.test(text) || (!current.isClosed && looseText.length >= 80))) {
            stimulus = { lines: looseText.split('\n'), images: looseLines.flatMap((el) => el.images), from: 0, to: 0 }
            looseLines = []
        }

        skipLooseLines()

        current = {
            number,
            numberStyle: style,
            section,
            type: '',
            lines: [],
            // urutan sesuai huruf: { label, style, lines, isMarked }
            options: [],
            lastOption: null,
            correctAnswer: '',
            hasTextAnswer: false,
            point: 1,
            images: [],
            skippedImages: 0,
            stimulus,
            isClosed: false
        }
        questions.push(current)

        if (stimulus) {
            // nomor di teks bacaan tidak cocok dengan nomor soalnya: jumlah soalnya yang dipakai
            if (isReadingStimulus && stimulus.from && (number < stimulus.from || number > stimulus.to)) {
                stimulus.to = number + stimulus.to - stimulus.from
            }

            current.images.push(...stimulus.images)

            if (number >= stimulus.to) {
                stimulus = null
            }
        }

        lastNumber = number
        isReadingStimulus = false
        isExplaining = false
        addText(rest)
    }

    const startSection = (line) => {
        skipLooseLines()
        skippedLines.push(toText(line))
        skipStimulus()
        section = line.title.type
        current = null
        lastNumber = 0
        isExplaining = false
    }

    // pilihan A muncul lagi: pilihan sebelumnya ternyata pernyataan di dalam soal
    const moveOptionsToText = () => {
        current.lines.push(...getOptionLines(current), ...(isReadingStimulus ? stimulus.lines : []))
        current.images.push(...(isReadingStimulus ? stimulus.images : []))
        looseLines.forEach((el) => addText(el))
        current.options = []
        looseLines = []
        stimulus = isReadingStimulus ? null : stimulus
        isReadingStimulus = false
    }

    // pilihan A muncul padahal belum ada nomor soal: baris di atasnya adalah pertanyaannya
    const startUnnumbered = (line) => {
        const textLines = current ? looseLines : looseLines.slice(-1)
        const typoNumber = new RegExp(`^${lastNumber + 1}\\s*[^\\w\\s]?\\s+`)

        looseLines = current ? [] : looseLines.slice(0, -1)
        startQuestion(lastNumber + 1, current?.numberStyle || '.', { ...line, text: '', styles: '', images: [] })
        textLines.forEach((el, position) => addText(position === 0 ? cutLine(el, el.text.match(typoNumber)?.[0].length || 0) : el))
    }

    // gambar di samping teks pilihan menjadi gambar soal, tapi pilihan yang isinya cuma gambar belum bisa dipakai
    const addOptionImages = (images) => {
        if (current.lastOption.lines.some((text) => text)) {
            current.images.push(...images)
        } else {
            current.skippedImages += images.length
        }
    }

    const addOption = (line, option) => {
        const { rest } = option
        // bintang di depan atau di belakang pilihan = kunci, kecuali isi pilihannya memang cuma "*"
        const isStarred = /^\*/.test(line.text) || /^\*.|.\*$/.test(rest.text)

        current.lastOption = {
            label: option.label,
            style: option.style,
            lines: [toText(rest)],
            isMarked: isStarred || isMarkedLine(rest),
            isStarred
        }
        current.options[optionKeys.indexOf(option.key)] = current.lastOption
        addOptionImages(rest.images)
    }

    // ----- menentukan arti satu baris -----

    // baris kunci, jenis, dan poin milik soal ini
    const readAnswer = (line, index) => {
        const { text } = line
        const key = text.match(keyPattern)
        const type = text.match(typePattern)
        const point = text.match(pointPattern)

        if (key) {
            // "Kunci: A dan C" punya dua jawaban, tidak bisa dipilihkan satu
            const isMultiple = /^\)?\s*(?:,|;|&|\/|dan\b|and\b)\s*\(?[a-e]\b(?!-)/i.test(text.slice(key.index + key[0].length))

            current.correctAnswer = isMultiple ? '' : (key[1] || key[2]).toUpperCase()
            closeQuestion(index)
        } else if (/^[a-e]\.?$/i.test(text) && !current.isClosed && isFull() && current.lastOption.lines[0] && index + 1 === findNextQuestion(index)) {
            // "B" sendirian setelah pilihan lengkap (kolom kunci di tabel)
            current.correctAnswer = text[0].toUpperCase()
            current.isClosed = true
        } else if (answerPattern.test(text) || (explanationPattern.test(text) && (isComplete() || !hasOptionsAhead(index)))) {
            // "Jawaban: Jakarta" tanpa huruf: dicari pilihan yang isinya sama persis
            const answer = text.replace(answerPattern, '').trim().toLowerCase()
            const position = current.options.findIndex((el) => answer && el?.lines.join(' ').toLowerCase() === answer)

            current.correctAnswer ||= optionKeys[position] || ''
            current.hasTextAnswer ||= Boolean(answer)
            closeQuestion(index)
            isExplaining = current.isClosed
            looseLines.push(line)
            skipLooseLines()
        } else if (type) {
            current.type = /^p/i.test(type[1]) ? 'pg' : 'essay'
            current.isClosed = current.type === 'essay' || current.options.length > 0
        } else if (point) {
            current.point = Number(point[1]) || 1
        } else {
            return false
        }

        return true
    }

    // teks atau gambar untuk soal berikutnya
    const readStimulus = (line) => {
        const { text, number, option } = line
        const range = !number && !option && !orderPattern.test(text) && text.match(rangePattern)
        const numbers = range ? range[1].match(/\d+/g).map(Number) : []

        if (numbers.length > 1 && Math.max(...numbers) - Math.min(...numbers) < 15) {
            startStimulus(line, Math.min(...numbers), Math.max(...numbers))
        } else if (isReadingStimulus && !(option?.key === 'A' && isFull() && !stimulus.from)) {
            stimulus.lines.push(...[toText(line)].filter((el) => el))
            stimulus.images.push(...line.images)
        } else if (!number && !option && isFull() && !isExplaining && stimulusPattern.test(text) && !referencePattern.test(text)) {
            startStimulus(line)
        } else if (isImageOnly(line) && current && isFull() && !isExplaining && (current.isClosed || current.lastOption.lines.some((el) => el))) {
            // gambar saja setelah pilihan: milik soal ini kalau soalnya menyebut gambar, selain itu milik soal berikutnya
            if (current.images.length === 0 && pictureWord.test(current.lines.join(' '))) {
                current.images.push(...line.images)
            } else {
                startStimulus(line)
            }
        } else {
            return false
        }

        return true
    }

    const readOption = (line, index) => {
        const { option } = line

        if (option?.key === 'A' && !isExplaining) {
            if (current?.options[0] && !current.isClosed && (!isFull() || current.options[0].style !== option.style || !isMissingNumber(index))) {
                moveOptionsToText()
            } else if (isFull() && (looseLines.length > 0 || isReadingStimulus)) {
                startUnnumbered(line)
            }
        }

        const position = optionKeys.indexOf(option?.key)

        // huruf pilihan harus mulai dari A dan belum terisi
        if (!option || !current || current.isClosed || isReadingStimulus || current.options[position] || (position > 0 && !current.options[0])) {
            return false
        }

        addOption(line, option)

        return true
    }

    // baris lanjutan pertanyaan atau pilihan
    const readRest = (line) => {
        if (!current || current.isClosed) {
            looseLines.push(line)

            if (isExplaining) {
                skipLooseLines()
            }
        } else if (current.options.length === 0) {
            addText(line)
        } else if (!isFull() || section === 'essay' || line.isWrapped || !current.lastOption.lines[0] || /^\p{Ll}/u.test(line.text)) {
            current.lastOption.lines.push(toText(line))
            addOptionImages(line.images)
        } else {
            // setelah pilihan D / E, paragraf baru yang tidak diawali huruf kecil bukan lanjutan pilihan
            looseLines.push(line)
        }
    }

    lines.forEach((line, index) => {
        const { text, title, number } = line

        if (title) {
            startSection(line)
        } else if (numberIndexes.includes(index)) {
            startQuestion(number.value, number.style, number.rest)
        } else if (closingPattern.test(text) || notePattern.test(text) || (questions.length > 0 && headerTexts.includes(toText(line)))) {
            skippedLines.push(toText(line))
        } else if (questions.length > 0 && isComplete() && keyListPattern.test(text)) {
            keyLines.push(line)
        } else if (!(current && readAnswer(line, index)) && !readStimulus(line) && !readOption(line, index)) {
            readRest(line)
        }
    })

    // gambar di bawah soal terakhir
    if (isReadingStimulus && current?.images.length === 0) {
        current.images.push(...stimulus.images)
    }

    skipStimulus()
    skipLooseLines()

    return { questions, skippedLines, keyLines }
}

// ===== langkah 5: melengkapi soal =====

// tanpa baris kunci: kunci diambil dari daftar kunci, lalu dari pilihan yang ditandai guru
const addKeys = (questions, keyLines) => {
    const list = readKeyList(keyLines)

    // nomor salah ketik dibetulkan dulu, contoh 5, 5, 7 menjadi 5, 6, 7
    questions.forEach((question, index) => {
        const last = questions[index - 1]?.number

        if (questions[index + 1]?.number === last + 2) {
            question.number = last + 1
        }
    })

    // tiap nomor: soal-soalnya (nomor yang sama bisa ada di dua bagian) dan huruf kuncinya di daftar
    const pairs = [...new Set(list.map((el) => el.number))].map((number) => ({
        items: questions.filter((question) => question.number === number && question.options.length > 0 && question.section !== 'essay' && !question.correctAnswer),
        keys: list.filter((el) => el.number === number).map((el) => el.key)
    })).filter((pair) => pair.items.length > 0)
    const isMatch = (pair) => pair.keys.length === pair.items.length || (pair.items.length === 1 && new Set(pair.keys).size === 1)

    // kalau banyak nomor yang kuncinya bentrok, daftarnya milik beberapa paket soal: lebih baik dikosongkan daripada salah
    if (pairs.filter(isMatch).length >= pairs.length * 0.8) {
        pairs.filter(isMatch).forEach((pair) => {
            pair.items.forEach((question, index) => {
                question.correctAnswer = pair.keys[index]
            })
        })
    }

    questions.forEach((question) => {
        const marked = question.options.filter((el) => el?.isMarked)

        if (!question.correctAnswer && marked.length === 1) {
            question.correctAnswer = optionKeys[question.options.indexOf(marked[0])]
        }
    })
}

// tiap soal membawa teks bacaannya sendiri, karena urutan soal bisa diacak
const addSources = (questions) => {
    let lastSource = { lines: [], images: [] }

    questions.forEach((question) => {
        // "teks di atas" / "gambar tersebut" tanpa teks sendiri: pakai milik soal sebelumnya
        if (question.stimulus) {
            lastSource = question.stimulus
        } else if (referencePattern.test(question.lines[0] || '') && question.images.length === 0) {
            question.stimulus = lastSource
            question.images.push(...lastSource.images)
        } else if (question.images.length > 0) {
            lastSource = { lines: [], images: question.images.slice(0, 1) }
        }

        if (question.stimulus?.lines.length > 0) {
            question.lines.unshift(...question.stimulus.lines, '')
        }
    })
}

const countOptions = (question) => {
    return question.options.filter((el) => el).length
}

// soal essay: tidak ada pilihan, atau huruf a b c di dalamnya ternyata anak soal
const isEssayQuestion = (question, index, questions) => {
    if (question.type) {
        return question.type === 'essay'
    }

    if (question.section === 'pg') {
        return false
    }

    // tanpa judul bagian, soal tanpa pilihan yang diapit banyak soal PG berarti pilihannya hilang (misalnya berupa gambar).
    // Tetap dianggap PG, supaya guru diminta melengkapinya
    const choices = questions.filter((el) => countOptions(el) >= 4)
    const isBetween = choices.length >= questions.length * 0.8 && questions.indexOf(choices.at(-1)) > index

    if (!question.section && !question.hasTextAnswer && isBetween) {
        return false
    }

    return countOptions(question) === 0 || ((countOptions(question) < 4 || question.section === 'essay') && !question.correctAnswer)
}

// baris lembar jawaban: isinya cuma titik-titik atau kolom "A | B | C | D"
const isBlankAnswer = (question) => {
    const text = question.lines.join(' ')
    const rest = text.replace(/\bA \| B \| C\b/g, '')

    return question.images.length === 0 && question.options.length === 0 && (!/[^\s|.…_–-]/.test(rest) || (rest !== text && !/[a-z]{2}/i.test(rest)))
}

// bentuk akhir satu soal, sama dengan kolom di tabel Questions
const toResult = (question, index, questions) => {
    const isEssay = isEssayQuestion(question, index, questions)
    const lines = isEssay ? [...question.lines, ...getOptionLines(question)] : question.lines
    const image = question.images.find((el) => el) || null
    const options = optionKeys.map((key, index) => {
        const option = question.options[index]
        const text = option?.lines.join(' ').trim() || ''

        return isEssay ? '' : option?.isStarred ? text.replace(/^\*\s*|\s*\*$/g, '') : text
    })

    return {
        type: isEssay ? 'essay' : 'pg',
        text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
        optionA: options[0],
        optionB: options[1],
        optionC: options[2],
        optionD: options[3],
        optionE: options[4],
        correctAnswer: isEssay ? '' : question.correctAnswer,
        point: question.point,
        image,
        // gambar yang dipotong atau diberi tulisan di Word: guru perlu mengecek tampilannya
        isImageChanged: Boolean(image?.isChanged),
        // satu soal hanya bisa punya satu gambar
        skippedImages: question.skippedImages + question.images.length - (image ? 1 : 0)
    }
}

// kisi-kisi berisi rencana soal, bukan soalnya
const isGridDocument = (lines, questions) => {
    return lines.slice(0, 15).some((line) => /\bkisi\s*-?\s*kisi\b/i.test(line.text)) && !questions.some((el) => el.optionA && el.optionB)
}

// mengubah isi file Word (.docx) menjadi daftar soal
// soal belum disimpan ke database, gambar dikembalikan sebagai buffer
const parseWordQuestion = async (buffer) => {
    const lines = prepareLines(await readWordLines(buffer))
    const questions = []
    const skippedLines = []

    for (const part of splitByKeys(lines)) {
        const result = readQuestions(part.lines)
        const blankAnswers = result.questions.filter((el) => isBlankAnswer(el))
        const filled = result.questions.filter((el) => !blankAnswers.includes(el))

        addKeys(filled, [...result.keyLines, ...part.keyLines])
        addSources(filled)
        questions.push(...filled.map((el, index) => toResult(el, index, filled)))
        skippedLines.push(
            ...result.skippedLines,
            ...blankAnswers.flatMap((el) => el.stimulus?.lines || []),
            ...part.keyLines.filter((line) => !isKeyList(line.text)).map((line) => toText(line))
        )
    }

    return {
        questions: isGridDocument(lines, questions) ? [] : questions,
        skippedLines,
        skippedImages: questions.reduce((total, el) => total + el.skippedImages, 0)
    }
}

module.exports = { parseWordQuestion }
