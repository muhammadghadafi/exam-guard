const fs = require('fs')
const JSZip = require('jszip')
const { DOMParser } = require('@xmldom/xmldom')
const { mathToLatex } = require('../helpers/wordMath')
const { parseWordQuestion } = require('../helpers/wordQuestion')

// ===== pembuat file Word kecil di memori =====

// potongan teks, contoh props: '<w:b/>' = tebal. \n = Shift+Enter, \t = tab
const run = (text, props = '') => {
    const content = text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replace(/[^\n\t]+/g, '<w:t>$&</w:t>')
        .replaceAll('\n', '<w:br/>')
        .replaceAll('\t', '<w:tab/>')

    return `<w:r><w:rPr>${props}</w:rPr>${content}</w:r>`
}

// satu paragraf berisi teks biasa atau potongan XML
const paragraph = (content, list = 0, level = 0) => {
    const numbering = list ? `<w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${list}"/></w:numPr></w:pPr>` : ''

    return `<w:p>${numbering}${content.startsWith('<w:') ? content : run(content)}</w:p>`
}

// isi sel: teks biasa, atau array kalau lebih dari satu paragraf
const table = (rows) => {
    const cell = (content) => `<w:tc>${[content].flat().map((el) => paragraph(el)).join('')}</w:tc>`

    return `<w:tbl>${rows.map((row) => `<w:tr>${row.map(cell).join('')}</w:tr>`).join('')}</w:tbl>`
}

const image = (id = 'png', crop = '') => `<w:r><w:drawing><a:blip r:embed="${id}"/>${crop}</w:drawing></w:r>`
const textBox = (...lines) => `<w:txbxContent>${lines.map((line) => paragraph(line)).join('')}</w:txbxContent>`
const equation = (content) => `<w:r><m:oMath>${content}</m:oMath></w:r>`
const mathText = (text) => `<m:r><m:t>${text}</m:t></m:r>`
const sub = (text) => run(text, '<w:vertAlign w:val="subscript"/>')
const sup = (text) => run(text, '<w:vertAlign w:val="superscript"/>')

// isi awal file gambar, cukup untuk mengenali jenisnya
const pictures = {
    png: Buffer.from('89504e470d0a1a0a', 'hex'),
    jpg: Buffer.from('ffd8ffe000104a46', 'hex'),
    webp: Buffer.from('RIFF0000WEBPVP8 '),
    wmf: Buffer.from('d7cdc69a00000000', 'hex')
}

// blocks: paragraf (teks biasa boleh langsung ditulis) dan tabel
// lists : { nomor daftar: ['decimal %1.', 'lowerLetter %2.'] }, atau nomor daftar lain untuk mengulang dari awal
// styles: XML gaya paragraf
const createWord = (blocks, lists = {}, styles = '') => {
    const zip = new JSZip()
    const open = (name) => `<${name} ${['w', 'r', 'm', 'a', 'v', 'o', 'mc', 'wpg'].map((el) => `xmlns:${el}="${el}"`).join(' ')}>`
    const body = blocks.map((el) => /^<w:(p|tbl)>/.test(el) ? el : paragraph(el)).join('')
    const templates = Object.entries(lists).filter(([, levels]) => Array.isArray(levels)).map(([id, levels]) => {
        const content = levels.map((el, index) => {
            const [format, text] = el.split(' ')

            return `<w:lvl w:ilvl="${index}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/></w:lvl>`
        })

        return `<w:abstractNum w:abstractNumId="${id}">${content.join('')}</w:abstractNum>`
    })
    const numbers = Object.entries(lists).map(([id, levels]) => {
        const restart = Array.isArray(levels) ? '' : '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>'

        return `<w:num w:numId="${id}"><w:abstractNumId w:val="${Array.isArray(levels) ? id : levels}"/>${restart}</w:num>`
    })

    zip.file('word/document.xml', `${open('w:document')}<w:body>${body}</w:body></w:document>`)
    zip.file('word/numbering.xml', `${open('w:numbering')}${templates.join('')}${numbers.join('')}</w:numbering>`)
    zip.file('word/styles.xml', `${open('w:styles')}${styles}</w:styles>`)
    zip.file('word/_rels/document.xml.rels', `<Relationships>
        <Relationship Id="list" Type="x/numbering" Target="numbering.xml"/>
        <Relationship Id="style" Type="x/styles" Target="styles.xml"/>
        ${Object.keys(pictures).map((type) => `<Relationship Id="${type}" Type="x/image" Target="media/image.${type}"/>`).join('')}
    </Relationships>`)
    Object.entries(pictures).forEach(([type, content]) => zip.file(`word/media/image.${type}`, content))

    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

// ===== bantuan menulis tes =====

// baris pilihan "A. a1" sampai "D. d1", isinya bisa ditulis sebagai angka 1 di pg()
const options = (number) => ['A', 'B', 'C', 'D'].map((key) => `${key}. ${key.toLowerCase()}${number}`)
const pg = (text, optionList, correctAnswer = '') => ({
    type: 'pg',
    text,
    options: Array.isArray(optionList) ? optionList : ['a', 'b', 'c', 'd'].map((el) => `${el}${optionList}`),
    correctAnswer
})
const essay = (text) => ({ type: 'essay', text, options: [], correctAnswer: '' })
// "Soal 1" sampai "Soal n" lengkap dengan pilihannya
const list = (first, last) => Array.from({ length: last - first + 1 }, (el, index) => first + index)
const pgLines = (first, last) => list(first, last).flatMap((el) => [`${el}. Soal ${el}`, ...options(el)])
const pgList = (first, last, keys = '') => list(first, last).map((el, index) => pg(`Soal ${el}`, el, keys[index]))

const read = async (blocks, lists, styles) => parseWordQuestion(await createWord(blocks, lists, styles))

const toShort = (question) => {
    const optionList = ['A', 'B', 'C', 'D', 'E'].map((key) => question[`option${key}`])

    return {
        type: question.type,
        text: question.text,
        options: optionList.slice(0, optionList.findLastIndex((el) => el) + 1),
        correctAnswer: question.correctAnswer
    }
}

// cases: { nama: [isi Word, soal yang seharusnya terbaca, daftar penomoran] }
const testCases = (cases) => {
    test.each(Object.entries(cases))('%s', async (name, [blocks, expected, lists]) => {
        const { questions } = await read(blocks, lists)

        expect(questions.map(toShort)).toEqual(expected)
    })
}

// ===== tes =====

describe('question numbers', () => {
    testCases({
        'typed numbers, options, key, and essay': [
            ['1. Soal 1', ...options(1), 'Kunci: B', '2. Jelaskan fotosintesis!', 'Jenis: Essay'],
            [pg('Soal 1', 1, 'B'), essay('Jelaskan fotosintesis!')]
        ],
        'Shift+Enter instead of new paragraphs': [
            ['1. Soal 1\nA. a1\nB. b1\nC. c1\nD. d1\nKunci: A', '2. Soal 2\nA. a2\nB. b2\nC. c2\nD. d2\nKunci: B'],
            [pg('Soal 1', 1, 'A'), pg('Soal 2', 2, 'B')]
        ],
        '1.) with a.) and "Soal 2" as a title': [
            ['1.) Soal 1', 'a.) a1', 'b.) b1', 'c.) c1', 'd.) d1', 'Soal 2', 'Ibu kota Malaysia adalah ...', ...options(2)],
            [pg('Soal 1', 1), pg('Ibu kota Malaysia adalah ...', 2)]
        ],
        'skipped number (1 2 4) and thousands at the start of a line': [
            [...pgLines(1, 2), '4. Kolam berisi', '2.500 liter air. Berapa m3?', ...options(4)],
            [...pgList(1, 2), pg('Kolam berisi\n2.500 liter air. Berapa m3?', 4)]
        ],
        'mistyped number (2, instead of 2.)': [
            [...pgLines(1, 1), '2, Soal 2', ...options(2), ...pgLines(3, 3)],
            pgList(1, 3)
        ],
        'no numbers at all': [
            ['Ulangan Harian', 'Ibu kota Indonesia adalah ...', ...options(1), 'Kunci: A', 'Ibu kota Malaysia adalah ...', ...options(2), 'Kunci: B'],
            [pg('Ibu kota Indonesia adalah ...', 1, 'A'), pg('Ibu kota Malaysia adalah ...', 2, 'B')]
        ],
        'numbered statements inside a question': [
            ['1. Perhatikan pernyataan berikut!', '1. Air mendidih', '2. Kertas terbakar', '3. Es mencair', 'Perubahan fisika adalah ...', 'A. 1 dan 2', 'B. 1 dan 3', 'C. 2 dan 3', 'D. semua', ...pgLines(2, 2)],
            [pg('Perhatikan pernyataan berikut!\n1. Air mendidih\n2. Kertas terbakar\n3. Es mencair\nPerubahan fisika adalah ...', ['1 dan 2', '1 dan 3', '2 dan 3', 'semua']), ...pgList(2, 2)]
        ],
        'stray number 1 between questions 2 and 3': [
            [...pgLines(1, 2), 'Kunci: B', '1. bukan soal baru', '3. Jelaskan bilangan prima!', '4. Sebutkan sifat komutatif.', 'Jenis: Essay'],
            [pg('Soal 1', 1), pg('Soal 2', 2, 'B'), essay('Jelaskan bilangan prima!'), essay('Sebutkan sifat komutatif.')]
        ],
        'automatic numbering for questions, options, and statements': [
            [paragraph('Perhatikan pernyataan berikut!', 1), paragraph('Air mendidih', 3), paragraph('Es mencair', 3), 'Yang benar adalah ...', ...['a1', 'b1', 'c1', 'd1'].map((el) => paragraph(el, 2)), paragraph('Soal 2', 1), ...['a2', 'b2', 'c2', 'd2'].map((el) => paragraph(el, 12)), paragraph('', 1)],
            [pg('Perhatikan pernyataan berikut!\n(1) Air mendidih\n(2) Es mencair\nYang benar adalah ...', 1), pg('Soal 2', 2)],
            { 1: ['decimal %1.'], 2: ['upperLetter %1.'], 3: ['decimal (%1)'], 12: 2 }
        ],
        'multilevel list: I. then 1. then a.': [
            [paragraph('PILIHAN GANDA', 1), paragraph('Soal 1', 1, 1), ...['a1', 'b1', 'c1', 'd1'].map((el) => paragraph(el, 1, 2)), paragraph('Soal 2', 1, 1), ...['a2', 'b2', 'c2', 'd2'].map((el) => paragraph(el, 1, 2)), paragraph('ESSAY', 1), paragraph('Jelaskan fotosintesis!', 1, 1)],
            [...pgList(1, 2), essay('Jelaskan fotosintesis!')],
            { 1: ['upperRoman %1.', 'decimal %2.', 'lowerLetter %3.'] }
        ]
    })

    test('numbering from a paragraph style', async () => {
        const lines = [...pgLines(1, 1).slice(1), 'Soal 2', ...options(2)].map((el) => {
            return el === 'Soal 2' ? `<w:p><w:pPr><w:pStyle w:val="Turunan"/></w:pPr>${run(el)}</w:p>` : el
        })
        const styles = '<w:style w:styleId="Soal"><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style><w:style w:styleId="Turunan"><w:basedOn w:val="Soal"/></w:style>'
        const { questions } = await read([`<w:p><w:pPr><w:pStyle w:val="Soal"/></w:pPr>${run('Soal 1')}</w:p>`, ...lines], { 1: ['decimal %1.'] }, styles)

        expect(questions.map(toShort)).toEqual(pgList(1, 2))
    })
})

describe('options', () => {
    testCases({
        'one line with tabs, spaces, or one space': [
            ['1. Soal 1', 'A. a1\tB. b1\tC. c1\tD. d1', '2. Soal 2', 'A. a2    B. b2    C. c2    D. d2', '3. Soal 3', 'a. a3 b. b3 c. c3 d. d3', '4. Soal 4 A. a4 B. b4 C. c4 D. d4'],
            pgList(1, 4)
        ],
        'two columns (A C / B D)': [
            ['1. Soal 1', 'A. a1\tC. c1', 'B. b1\tD. d1', '2. She ... the bus.', 'A. Take D. Took', 'B. Takes E. Is taken', 'C. Taken'],
            [pg('Soal 1', 1), pg('She ... the bus.', ['Take', 'Takes', 'Taken', 'Took', 'Is taken'])]
        ],
        'option A at the end of the question line': [
            ['1. Hasil dari 5 x 10 adalah .... A. 50', 'B. 100', 'C. 300', 'D. 500', ...pgLines(2, 2)],
            [pg('Hasil dari 5 x 10 adalah ....', ['50', '100', '300', '500']), ...pgList(2, 2)]
        ],
        'letters that are part of the answer': [
            ['1. Buah jeruk mengandung ...', 'A. Vitamin C. Baik untuk imun', 'B. E. B. White', 'C. B. J. Habibie', 'D. bakteri E. coli', '2. Perhatikan bakteri berikut!', 'E. coli hidup di usus besar.', 'Perannya adalah ...', ...options(2)],
            [pg('Buah jeruk mengandung ...', ['Vitamin C. Baik untuk imun', 'E. B. White', 'B. J. Habibie', 'bakteri E. coli']), pg('Perhatikan bakteri berikut!\nE. coli hidup di usus besar.\nPerannya adalah ...', 2)]
        ],
        'mistyped letters': [
            ['1. Soal 1', 'a. a1', 'c. b1', 'c. c1', 'd. d1', '2. Soal 2', 'A, a2', 'B. b2', 'C. c2', 'D. d2', '3. Soal 3', 'A a3', 'B b3', 'C c3', 'D d3'],
            pgList(1, 3)
        ],
        'long options that continue on the next line': [
            ['1. Soal 1', 'A. pilihan yang panjang', 'sampai turun baris', 'B. b1', 'C. c1', 'D. pilihan terakhir\nJuga turun baris'],
            [pg('Soal 1', ['pilihan yang panjang sampai turun baris', 'b1', 'c1', 'pilihan terakhir Juga turun baris'])]
        ],
        'statements a b c, then options A B C D': [
            ['1. Perhatikan pernyataan berikut!', 'a. Air mendidih', 'b. Kertas terbakar', 'c. Es mencair', 'Yang benar adalah ...', 'A. a dan b', 'B. a dan c', 'C. b dan c', 'D. semua'],
            [pg('Perhatikan pernyataan berikut!\na. Air mendidih\nb. Kertas terbakar\nc. Es mencair\nYang benar adalah ...', ['a dan b', 'a dan c', 'b dan c', 'semua'])]
        ],
        'missing options between multiple choice questions stay pg': [
            [...pgLines(1, 5), '6. Grafik yang tepat adalah …', ...pgLines(7, 10), '11. Jelaskan fotosintesis!'],
            [...pgList(1, 5), pg('Grafik yang tepat adalah …', []), ...pgList(7, 10), essay('Jelaskan fotosintesis!')]
        ]
    })
})

describe('tables', () => {
    testCases({
        'options inside a table': [
            ['1. Soal 1', table([['A.', 'a1', 'C.', 'c1'], ['B.', 'b1', 'D.', 'd1']]), '2. Soal 2', table([['A', 'a2'], ['B', 'b2'], ['C', 'c2'], ['D', 'd2']])],
            pgList(1, 2)
        ],
        'questions inside a table': [
            [table([['No', 'Soal', 'Kunci'], ['1', ['Soal 1', ...options(1)], 'B'], ['2', ['Soal 2', ...options(2)], 'C']])],
            pgList(1, 2, 'BC')
        ],
        'data table with numbers': [
            ['1. Perhatikan tabel berikut!', table([['Nilai', 'Frekuensi'], ['1', '3'], ['2', '7'], ['', '']]), 'Modusnya adalah ...', ...options(1)],
            [pg('Perhatikan tabel berikut!\nNilai | Frekuensi\n1 | 3\n2 | 7\nModusnya adalah ...', 1)]
        ],
        'data table with rows named A and B': [
            ['1. Perhatikan data dua trafo!', table([['Trafo', 'Vp', 'Vs'], ['A', '240', '150'], ['B', '100', '360']]), '1) Trafo A step up', '2) Trafo B step up', 'Yang benar adalah ....', ...options(1), ...pgLines(2, 2)],
            [pg('Perhatikan data dua trafo!\nTrafo | Vp | Vs\nA | 240 | 150\nB | 100 | 360\n1) Trafo A step up\n2) Trafo B step up\nYang benar adalah ....', 1), ...pgList(2, 2)]
        ],
        'cells with several paragraphs are read side by side': [
            ['1. Perhatikan tabel berikut!', table([['Bulan', 'IHK'], [['Januari', 'Februari'], ['104,69', '107,00']]]), 'Laju inflasinya adalah ....', ...options(1)],
            [pg('Perhatikan tabel berikut!\nBulan | IHK\nJanuari | 104,69\nFebruari | 107,00\nLaju inflasinya adalah ....', 1)]
        ]
    })
})

describe('answer keys', () => {
    testCases({
        'many ways to write a key': [
            [...pgLines(1, 1), 'Jawaban: B', ...pgLines(2, 2), 'Kunci Jawaban C', ...pgLines(3, 3), 'Jwb : (D)', ...pgLines(4, 4), 'KUNCI: A. a4', ...pgLines(5, 5), 'Ans. E', ...pgLines(6, 6), 'Jawaban ; C', '7. Soal 7', 'A. a7   B. b7   C. c7   D. d7   Kunci: A'],
            [...pgList(1, 4, 'BCDA'), pg('Soal 5', 5, 'E'), ...pgList(6, 7, 'CA')]
        ],
        'key written before the options': [
            ['1. Soal 1', 'Kunci: B', ...options(1), '2. Soal 2', 'Jawaban:', ...options(2), 'Kunci: C'],
            pgList(1, 2, 'BC')
        ],
        'answer text instead of a letter': [
            ['1. Ibu kota Jepang adalah …', 'A. Seoul', 'B. Tokyo', 'C. Beijing', 'D. Hanoi', 'Jawaban: Tokyo', ...pgLines(2, 2), 'Jawaban: tidak ada di pilihan'],
            [pg('Ibu kota Jepang adalah …', ['Seoul', 'Tokyo', 'Beijing', 'Hanoi'], 'B'), pg('Soal 2', 2)]
        ],
        'two answers cannot be chosen → empty key': [
            [...pgLines(1, 1), 'Kunci: A dan C'],
            pgList(1, 1)
        ],
        'key marked with bold, highlight, color, or a star': [
            ['1. Soal 1', 'A. a1', paragraph(run('B. b1', '<w:b/>')), 'C. c1', 'D. d1', '2. Soal 2', 'A. a2', 'B. b2', paragraph(run('C. c2', '<w:highlight w:val="yellow"/>')), 'D. d2', '3. Soal 3', paragraph(run('A. a3', '<w:color w:val="FF0000"/>')), 'B. b3', 'C. c3', 'D. d3', '4. Soal 4', 'A. a4', 'B. b4', 'C. c4', '*D. d4'],
            pgList(1, 4, 'BCAD')
        ],
        'key list at the end, one per line': [
            [...pgLines(1, 2), 'KUNCI JAWABAN', '1. B', '2. D. d2'],
            pgList(1, 2, 'BD')
        ],
        'key list at the end, one line': [
            [...pgLines(1, 3), 'Kunci Jawaban:', '1. C   2. A   3. D'],
            pgList(1, 3, 'CAD')
        ],
        'key list without numbers': [
            [...pgLines(1, 3), 'KUNCI JAWABAN', 'B', 'D', 'A'],
            pgList(1, 3, 'BDA')
        ],
        'key list as a range (1-3 : ACD)': [
            [...pgLines(1, 3), 'KUNCI JAWABAN PAKET A', '1-3 : ACD'],
            pgList(1, 3, 'ACD')
        ],
        'key list with automatic numbers': [
            [...pgLines(1, 2), 'KUNCI JAWABAN', paragraph('C', 1), paragraph('D', 1)],
            pgList(1, 2, 'CD'),
            { 1: ['decimal %1.'] }
        ],
        'key table, two pairs of columns': [
            [...pgLines(1, 4), 'Kunci Jawaban', table([['No', 'Kunci', 'No', 'Kunci'], ['1', 'A', '3', 'C'], ['2', 'B', '4', 'D']])],
            pgList(1, 4, 'ABCD')
        ],
        'key table, numbers above letters': [
            [...pgLines(1, 3), 'KUNCI JAWABAN', table([['No', '1', '2', '3'], ['Kunci', 'C', 'A', 'D']])],
            pgList(1, 3, 'CAD')
        ],
        'key table with check marks': [
            [...pgLines(1, 3), 'KUNCI JAWABAN', table([['No', 'A', 'B', 'C', 'D'], ['1', '', '√', '', ''], ['2', '', '', '', '√'], ['3', '√', '', '', '']])],
            pgList(1, 3, 'BDA')
        ],
        'keys and explanations at the end': [
            [...pgLines(1, 2), 'KUNCI JAWABAN DAN PEMBAHASAN', '1. Jawaban: B', 'Karena b1 benar.', '2. C. c2', 'Pembahasan: c2 paling tepat'],
            pgList(1, 2, 'BC')
        ],
        'two sets of questions, each with its own key list': [
            [...pgLines(1, 3), 'KUNCI JAWABAN', '1. A  2. B  3. C', 'Contoh Soal Lainnya', ...pgLines(1, 3), 'KUNCI JAWABAN', '1. D  2. C  3. B'],
            [...pgList(1, 3, 'ABC'), ...pgList(1, 3, 'DCB')]
        ],
        'keys of several sets contradict each other → empty keys': [
            [...pgLines(1, 3), 'KUNCI JAWABAN', 'Paket 1', '1. A  2. B  3. C', 'Paket 2', '1. D  2. C  3. A'],
            pgList(1, 3)
        ],
        'essay answers in the key list are not keys': [
            [...pgLines(1, 2), 'B. ESSAY', '1. Sebutkan teknik operan!', 'KUNCI JAWABAN', 'Pilihan Ganda', '1. A  2. B', 'Essay', '1. a) Chest pass', 'b) Bounce pass'],
            [...pgList(1, 2, 'AB'), essay('Sebutkan teknik operan!')]
        ],
        'explanations never leak into questions': [
            [...pgLines(1, 1), 'Kunci: A', 'Pembahasan:', '1. Hitung luas', '2. Bagi dua', ...pgLines(2, 2), 'Pembahasan: karena c2 benar', 'Kunci: C', '3. Sebutkan contoh energi!', 'Jawaban: air dan angin'],
            [...pgList(1, 2, 'AC'), essay('Sebutkan contoh energi!')]
        ]
    })
})

describe('sections and instructions', () => {
    testCases({
        'pg and essay sections, numbers start again': [
            ['ULANGAN AKHIR SEMESTER', 'A. PILIHAN GANDA', ...pgLines(1, 2), 'B. ESSAY', '1. Jelaskan fotosintesis!', '2. Perhatikan gambar sel!', 'a. Sebutkan bagiannya', 'b. Jelaskan fungsinya', 'Selamat mengerjakan'],
            [...pgList(1, 2), essay('Jelaskan fotosintesis!'), essay('Perhatikan gambar sel!\na. Sebutkan bagiannya\nb. Jelaskan fungsinya')]
        ],
        'section titles written as instructions': [
            ['I. Berilah tanda silang (X) pada huruf a, b, c, atau d!', ...pgLines(1, 2), 'II. Jawablah pertanyaan berikut dengan singkat!', '1. Jelaskan fotosintesis!'],
            [...pgList(1, 2), essay('Jelaskan fotosintesis!')]
        ],
        'English titles': [
            ['A. Choose A, B, C, or D for the correct answer!', ...pgLines(1, 2), 'II. COMPLEX MULTIPLE CHOICE', ...pgLines(3, 3)],
            pgList(1, 3)
        ],
        'section words that are only part of a question or an option': [
            ['1. Soal yang jawabannya dipilih siswa disebut ...', 'A. Uraian', 'B. Pilihan ganda', 'C. Isian', 'D. Essay', '2. Pilihlah kalimat yang baku!', ...options(2), ...pgLines(3, 3)],
            [pg('Soal yang jawabannya dipilih siswa disebut ...', ['Uraian', 'Pilihan ganda', 'Isian', 'Essay']), pg('Pilihlah kalimat yang baku!', 2), ...pgList(3, 3)]
        ],
        'numbered instructions above the questions': [
            ['PETUNJUK UMUM', '1. Tulis nama di lembar jawaban', '2. Bacalah soal dengan teliti', 'PILIHAN GANDA', 'Pilihlah jawaban yang paling tepat!', ...pgLines(1, 2)],
            pgList(1, 2)
        ],
        'numbered instructions without a section title': [
            ['PETUNJUK:', '1. Tulis nama', '2. Baca soal dengan teliti', ...pgLines(1, 2)],
            pgList(1, 2)
        ],
        'instructions, then essays only': [
            ['Petunjuk: Jawablah pertanyaan berikut!', '1. Jelaskan fotosintesis!', '2. Jelaskan istilah berikut!', '1) Inflasi', '2) Deflasi', '3. Jelaskan respirasi!'],
            [essay('Jelaskan fotosintesis!'), essay('Jelaskan istilah berikut!\n1) Inflasi\n2) Deflasi'), essay('Jelaskan respirasi!')]
        ],
        'answer sheet and signature at the end': [
            [...pgLines(1, 2), 'Mengetahui,', table([['Kepala Sekolah', 'Guru Mata Pelajaran'], ['Budi', 'Andi']]), 'LEMBAR JAWABAN', '1. ....................', '2. ....................'],
            pgList(1, 2)
        ],
        'question plan (kisi-kisi) is not a list of questions': [
            ['KISI-KISI PENULISAN SOAL', table([['No', 'Kompetensi Dasar', 'Indikator'], ['1.', 'Menganalisis flora', 'Siswa dapat mengidentifikasi flora'], ['2.', 'Menganalisis fauna', 'Siswa dapat menentukan fauna']])],
            []
        ]
    })
})

describe('reading texts', () => {
    testCases({
        // nomor soalnya dibuang karena urutan soal di ujian bisa diacak
        'one text for two questions is copied to both': [
            [...pgLines(1, 1), 'Bacalah teks berikut untuk menjawab soal nomor 2 dan 3!', 'Pak Budi pergi ke pasar.', ...pgLines(2, 4)],
            [...pgList(1, 1), ...[2, 3].map((el) => pg(`Bacalah teks berikut!\nPak Budi pergi ke pasar.\n\nSoal ${el}`, el)), ...pgList(4, 4)]
        ],
        'English text': [
            ['Read the following text to answer questions number 1 to 2!', 'Budi goes to school.', ...pgLines(1, 3)],
            [...[1, 2].map((el) => pg(`Read the following text!\nBudi goes to school.\n\nSoal ${el}`, el)), ...pgList(3, 3)]
        ],
        'two texts in a row': [
            ['Teks berikut untuk soal no. 1 - 2', 'Isi teks satu.', ...pgLines(1, 2), 'Bacaan berikut untuk soal nomor 3-4', 'Isi teks dua.', ...pgLines(3, 4)],
            [...[1, 2].map((el) => pg(`Teks berikut\nIsi teks satu.\n\nSoal ${el}`, el)), ...[3, 4].map((el) => pg(`Bacaan berikut\nIsi teks dua.\n\nSoal ${el}`, el))]
        ],
        'question about the text above': [
            ['Bacalah teks berikut!', 'Pak Budi pergi ke pasar.', ...pgLines(1, 1), '2. Tokoh pada teks di atas adalah ...', ...options(2)],
            [pg('Bacalah teks berikut!\nPak Budi pergi ke pasar.\n\nSoal 1', 1), pg('Bacalah teks berikut!\nPak Budi pergi ke pasar.\n\nTokoh pada teks di atas adalah ...', 2)]
        ]
    })
})

describe('Word content', () => {
    testCases({
        'equations become LaTeX': [
            [paragraph(run('1. Hasil dari ') + equation(`<m:f><m:num>${mathText('1')}</m:num><m:den>${mathText('2')}</m:den></m:f>${mathText('+')}<m:sSup><m:e>${mathText('x')}</m:e><m:sup>${mathText('2')}</m:sup></m:sSup>`) + run(' adalah ...')), ...options(1)],
            [pg('Hasil dari $\\frac{1}{2}+x^{2}$ adalah ...', 1)]
        ],
        'roots, sums, matrices, and brackets': [
            [paragraph(run('1. ') + equation([
                `<m:rad><m:deg>${mathText('3')}</m:deg><m:e>${mathText('8')}</m:e></m:rad>`,
                `<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${mathText('i=1')}</m:sub><m:sup>${mathText('n')}</m:sup><m:e>${mathText('i')}</m:e></m:nary>`,
                `<m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr><m:e><m:m><m:mr><m:e>${mathText('1')}</m:e><m:e>${mathText('2')}</m:e></m:mr></m:m></m:e></m:d>`,
                `<m:func><m:fName>${mathText('sin')}</m:fName><m:e>${mathText('30°')}</m:e></m:func>`
            ].join('')))],
            [essay('$\\sqrt[3]{8}\\sum_{i=1}^{n} i\\left[\\begin{matrix}1 & 2\\end{matrix}\\right]\\sin 30°$')]
        ],
        'old equations cannot be read, but are not dropped silently': [
            [paragraph(run('1. Hasil dari ') + '<w:r><w:object><v:imagedata r:id="wmf"/><o:OLEObject ProgID="Equation.3"/></w:object></w:r>' + run(' adalah ...')), ...options(1)],
            [pg('Hasil dari [rumus tidak terbaca] adalah ...', 1)]
        ],
        'subscript, superscript, symbols, and blanks': [
            [paragraph(run('1. Reaksi 2H') + sub('2') + run(' + O') + sub('2') + run(' ') + '<w:r><w:sym w:font="Wingdings" w:char="F0E0"/></w:r>' + run(' 2H') + sub('2') + run('O, 10') + sup('-3') + run(', e') + sup('2x') + run(', sudut ') + run('a', '<w:rFonts w:ascii="Symbol"/>') + run(' adalah') + run('      ', '<w:u w:val="single"/>')), ...options(1)],
            [pg('Reaksi 2H₂ + O₂ → 2H₂O, 10⁻³, e$^{2x}$, sudut α adalah______', 1)]
        ],
        'underlined word': [
            [paragraph(run('1. Makna kata ') + run('bijak', '<w:u w:val="single"/>') + run(' adalah ...')), ...options(1)],
            [pg('Makna kata $\\underline{\\text{bijak}}$ adalah ...', 1)]
        ],
        'text box, not read twice': [
            [paragraph(run('1. Perhatikan teks di dalam kotak!') + `<w:r><mc:AlternateContent><mc:Choice><w:drawing>${textBox('Isi kotak')}</w:drawing></mc:Choice><mc:Fallback><w:pict>${textBox('Isi kotak')}</w:pict></mc:Fallback></mc:AlternateContent></w:r>`), ...options(1)],
            [pg('Perhatikan teks di dalam kotak!\nIsi kotak', 1)]
        ],
        'deleted text from Track Changes and hidden text': [
            [paragraph(run('1. Ibu kota ') + '<w:del><w:r><w:t>Malaysia</w:t></w:r></w:del><w:ins>' + run('Indonesia') + '</w:ins>' + run(' (cek lagi)', '<w:vanish/>') + run(' adalah ...')), ...options(1)],
            [pg('Ibu kota Indonesia adalah ...', 1)]
        ]
    })
})

describe('equations to LaTeX', () => {
    const el = (name, ...content) => `<m:${name}>${content.join('')}</m:${name}>`
    const set = (name, value) => `<m:${name} m:val="${value}"/>`
    const t = mathText

    test.each([
        ['\\frac{a}{b}', el('f', el('num', t('a')), el('den', t('b')))],
        ['{a}/{b}', el('f', el('fPr', set('type', 'lin')), el('num', t('a')), el('den', t('b')))],
        ['\\left(\\genfrac{}{}{0pt}{}{n}{k}\\right)', el('d', el('e', el('f', el('fPr', set('type', 'noBar')), el('num', t('n')), el('den', t('k')))))],
        ['\\sqrt{x+1}', el('rad', el('radPr', set('degHide', '1')), el('deg'), el('e', t('x+1')))],
        ['\\int_{0}^{1} x^{2}dx', el('nary', el('sub', t('0')), el('sup', t('1')), el('e', el('sSup', el('e', t('x')), el('sup', t('2'))), t('dx')))],
        ['\\lim\\limits_{x→∞} \\frac{1}{x}', el('func', el('fName', el('limLow', el('e', t('lim')), el('lim', t('x→∞')))), el('e', el('f', el('num', t('1')), el('den', t('x')))))],
        ['{}^{2}\\log \\ 8', el('sPre', el('sub'), el('sup', t('2')), el('e', t('log 8')))],
        ['\\left\\{\\begin{gathered}x+y=5 \\\\ x-y=1\\end{gathered}\\right.', el('d', el('dPr', set('begChr', '{'), set('endChr', '')), el('e', el('eqArr', el('e', t('x+y=5')), el('e', t('x-y=1')))))],
        ['\\begin{aligned}2x&=6 \\\\ x&=3\\end{aligned}', el('eqArr', el('e', t('2x&amp;=6')), el('e', t('x&amp;=3')))],
        ['\\overrightarrow{AB}\\hat{i}\\overline{x}', el('acc', el('accPr', set('chr', '\u20D7')), el('e', t('AB'))), el('acc', el('e', t('i'))), el('bar', el('barPr', set('pos', 'top')), el('e', t('x')))],
        ['A\\xrightarrow{Δ}B\\underset{n}{C}', t('A'), el('limUpp', el('e', t('→')), el('lim', t('Δ'))), t('B'), el('limLow', el('e', t('C')), el('lim', t('n')))],
        ['\\xrightarrow{H₂SO₄}\\underbrace{a+b}\\overbrace{c}', el('groupChr', el('groupChrPr', set('chr', '→')), el('e', t('H₂SO₄'))), el('groupChr', el('e', t('a+b'))), el('groupChr', el('groupChrPr', set('chr', '⏞')), el('e', t('c')))],
        ['\\boxed{x_{1}^{2}}y_{2}', el('borderBox', el('e', el('sSubSup', el('e', t('x')), el('sub', t('1')), el('sup', t('2'))))), el('sSub', el('e', t('y')), el('sub', t('2')))],
        ['5\\text{ cm/s}', t('5'), el('r', el('rPr', '<m:nor/>'), el('t', ' cm/s'))],
        ['x+α\\perp 50\\%\\text{\\textdollar}', t('𝑥+𝛼⊥50%$')],
        ['2\\sin 30+\\cos x+logam', t('2sin30+cosx+logam')],
        ['\\frac{5}{x}', el('f', el('num', t('5\u00A0')), el('den', t('x')))]
    ])('%s', (latex, ...content) => {
        const xml = new DOMParser().parseFromString(`<m:oMath xmlns:m="m">${content.join('')}</m:oMath>`, 'text/xml')

        expect(mathToLatex(xml.documentElement)).toBe(latex)
    })
})

describe('points, pictures, and skipped lines', () => {
    test('points', async () => {
        const { questions } = await read(['1. Soal 1', ...options(1), 'Poin: 2', '2. Jelaskan fotosintesis! (skor 10)', '3. Sebutkan contoh energi!'])

        expect(questions.map((el) => el.point)).toEqual([2, 10, 1])
        expect(questions[1].text).toBe('Jelaskan fotosintesis!')
    })

    test('picture above, below, and shared by several questions', async () => {
        const { questions } = await read([
            ...pgLines(1, 1),
            paragraph(image()), '2. Gambar di atas adalah ...', ...options(2),
            '3. Perhatikan gambar di bawah ini!', ...options(3), paragraph(image()),
            'Perhatikan gambar berikut untuk soal nomor 4-5!', paragraph(image()), ...pgLines(4, 6)
        ])

        expect(questions.map((el) => el.image?.contentType || null)).toEqual([null, 'image/png', 'image/png', 'image/png', 'image/png', null])
        expect(questions.every((el) => el.skippedImages === 0)).toBe(true)
    })

    test('png, jpg, and webp can be used', async () => {
        const { questions } = await read(['1. Soal 1', paragraph(image('png')), '2. Soal 2', paragraph(image('jpg')), '3. Soal 3', paragraph(image('webp'))])

        expect(questions.map((el) => el.image.contentType)).toEqual(['image/png', 'image/jpeg', 'image/webp'])
    })

    test('separator lines, dots, and braces are not pictures', async () => {
        const separator = '<w:r><w:pict><v:line from="0,9pt" to="7in,9pt"/></w:pict></w:r>'
        const columnLine = '<w:r><w:pict><v:rect style="position:absolute;width:0;height:590pt"/></w:pict></w:r>'
        const dot = '<w:r><w:pict><v:group style="width:3.6pt;height:3.4pt"/></w:pict></w:r>'
        const brace = '<w:r><w:pict><v:shape type="#_x0000_t87" style="width:7.15pt;height:37.5pt"/></w:pict></w:r>'
        const { questions } = await read(['1. Soal 1', paragraph(separator), '2. Soal 2', paragraph(columnLine), '3. Soal 3', paragraph(dot), '4. Soal 4', paragraph(brace)])

        expect(questions.map((el) => el.skippedImages)).toEqual([0, 0, 0, 0])
    })

    test('arrows, root signs, and slanted lines drawn in Word are counted as skipped pictures', async () => {
        const arrow = '<w:r><w:pict><v:line from="10pt,9pt" to="46pt,9pt"/></w:pict></w:r>'
        const rootSign = '<w:r><w:pict><v:group style="width:12.85pt;height:12.05pt"/></w:pict></w:r>'
        const slantedLine = '<w:r><w:pict><v:line from="0,0" to="1in,3in"/></w:pict></w:r>'
        const { questions } = await read(['1. Soal 1', paragraph(arrow), '2. Soal 2', paragraph(rootSign), '3. Soal 3', paragraph(slantedLine)])

        expect(questions.map((el) => el.skippedImages)).toEqual([1, 1, 1])
    })

    test('pictures that cannot be used are counted', async () => {
        const chart = '<w:r><w:drawing><a:graphicData/></w:drawing></w:r>'
        const drawing = `<w:r><w:pict><v:group>${textBox('v (m/s)')}${textBox('t (s)')}</v:group></w:pict></w:r>`
        const { questions, skippedImages } = await read([
            '1. Dua gambar', paragraph(image() + image()), ...options(1),
            '2. Format WMF', paragraph(image('wmf')), ...options(2),
            '3. Grafik Word', paragraph(chart), ...options(3),
            '4. Gambar buatan Word', paragraph(drawing), ...options(4)
        ])

        expect(questions.map((el) => el.skippedImages)).toEqual([1, 1, 1, 1])
        expect(questions.map((el) => Boolean(el.image))).toEqual([true, false, false, false])
        expect(questions[3].text).toBe('Gambar buatan Word')
        expect(skippedImages).toBe(4)
    })

    test('picture options stay empty, so the teacher completes them', async () => {
        const { questions } = await read(['1. Bentuk lingkaran adalah ...', ...['A', 'B', 'C', 'D'].map((key) => paragraph(run(`${key}. `) + image())), 'Kunci: B', '2. Segitiga adalah ...', table(['A', 'B', 'C', 'D'].map((key) => [key, image()])), ...pgLines(3, 4)])

        expect(questions.map(toShort)).toEqual([pg('Bentuk lingkaran adalah ...', [], 'B'), pg('Segitiga adalah ...', []), ...pgList(3, 4)])
        expect(questions.map((el) => el.skippedImages)).toEqual([4, 4, 0, 0])
    })

    test('cropped picture or picture with text on it is marked', async () => {
        const { questions } = await read(['1. Gambar dipotong', paragraph(image('png', '<a:srcRect l="25000"/>')), '2. Gambar diberi tulisan', paragraph(image('png', textBox('A'))), '3. Gambar biasa', paragraph(image())])

        expect(questions.map((el) => el.isImageChanged)).toEqual([true, true, false])
        expect(questions.map((el) => el.text)).toEqual(['Gambar dipotong', 'Gambar diberi tulisan', 'Gambar biasa'])
    })

    test('lines that are not used are reported', async () => {
        const { questions, skippedLines } = await read(['ULANGAN HARIAN', ...pgLines(1, 2), 'Bacalah teks berikut untuk menjawab soal nomor 3-4!', 'Teks yang soalnya tidak ada.', 'B. ESSAY', '1. Jelaskan fotosintesis!', 'Jawaban: proses membuat makanan'])

        expect(questions).toHaveLength(3)
        expect(skippedLines).toEqual(expect.arrayContaining(['ULANGAN HARIAN', 'Teks yang soalnya tidak ada.', 'Jawaban: proses membuat makanan']))
    })
})

describe('files', () => {
    test('template from the client', async () => {
        const { questions } = await parseWordQuestion(fs.readFileSync(`${__dirname}/../../client/public/template-soal.docx`))

        expect(questions.map((el) => [el.type, el.correctAnswer, el.point])).toEqual([['pg', 'B', 2], ['pg', 'B', 1], ['pg', 'A', 1], ['essay', '', 10]])
        expect(questions.filter((el) => el.type === 'pg').every((el) => el.optionA && el.optionB && el.optionC && el.optionD)).toBe(true)
    })

    test('not a Word file → error', async () => {
        await expect(parseWordQuestion(Buffer.from('bukan word'))).rejects.toThrow()
        await expect(parseWordQuestion(await new JSZip().file('a.txt', 'x').generateAsync({ type: 'nodebuffer' }))).rejects.toThrow()
    })

    // file kecil yang isinya raksasa tidak boleh membuat server macet saat siswa ujian
    test.each([
        ['too many lines', Array(6000).fill('A. a')],
        ['one very long line', ['A. b '.repeat(50000)]],
        ['too much XML', Array(60000).fill('x')]
    ])('%s → rejected quickly', async (name, blocks) => {
        const word = await createWord(blocks)
        const startTime = Date.now()

        await expect(parseWordQuestion(word)).rejects.toMatchObject({ name: 'BadRequest', message: 'Word file is too long, maximum 100 questions per file' })
        expect(Date.now() - startTime).toBeLessThan(5000)
    })

    test('long spaces and repeated words are still fast', async () => {
        const word = await createWord([`1. Soal${' '.repeat(15000)}satu`, 'soal  '.repeat(3000), ...options(1)])
        const startTime = Date.now()
        const { questions } = await parseWordQuestion(word)

        expect(questions).toHaveLength(1)
        expect(Date.now() - startTime).toBeLessThan(5000)
    })
})
