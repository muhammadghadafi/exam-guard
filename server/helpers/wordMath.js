// mengubah rumus Word (Equation) menjadi LaTeX, supaya bisa ditampilkan KaTeX di antara tanda $...$

// nama fungsi ditulis tegak: sin, log, lim, ... boleh diikuti satu huruf ("cosx"), tapi bukan awal kata ("logam")
const functionPattern = /(^|[^a-zA-Z\\])(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|log|lim|max|min|det|ln)(?![a-zA-Z]{2})/g

// integral, sigma, dan sejenisnya
const bigOperators = {
    '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint',
    '∑': '\\sum', '∏': '\\prod', '⋃': '\\bigcup', '⋂': '\\bigcap'
}

// tanda di atas huruf: [untuk satu huruf, untuk beberapa huruf]
const accents = {
    '\u0302': ['\\hat', '\\widehat'],
    '\u0303': ['\\tilde', '\\widetilde'],
    '\u0304': ['\\bar', '\\overline'],
    '\u0305': ['\\overline', '\\overline'],
    '\u0307': ['\\dot', '\\dot'],
    '\u0308': ['\\ddot', '\\ddot'],
    '\u20D6': ['\\overleftarrow', '\\overleftarrow'],
    '\u20D7': ['\\vec', '\\overrightarrow'],
    '\u20E1': ['\\overleftrightarrow', '\\overleftrightarrow']
}

// panah yang bisa diberi tulisan di atasnya (reaksi kimia)
const arrows = { '→': '\\xrightarrow', '←': '\\xleftarrow', '↔': '\\xleftrightarrow', '⇒': '\\xRightarrow', '⇌': '\\xrightleftharpoons' }

const brackets = { '{': '\\{', '}': '\\}', '‖': '\\|', '⟨': '\\langle ', '⟩': '\\rangle ', '〈': '\\langle ', '〉': '\\rangle ', '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ' }

// karakter yang punya arti khusus di LaTeX, dan simbol yang tidak dikenal KaTeX
const specialChars = {
    '\\': '\\backslash ', '{': '\\{', '}': '\\}', '#': '\\#', '%': '\\%', '_': '\\_', '&': '\\&',
    '^': '\\wedge ', '~': '\\sim ', '$': '\\text{\\textdollar}',
    '∅': '\\varnothing ', '⊥': '\\perp ', '∥': '\\parallel ', '√': '\\surd ', '△': '\\triangle ', '•': '\\bullet ',
    '′': '\'', '″': '\'\'', '–': '-', '—': '-', '∕': '/', '⁄': '/', '∆': 'Δ', 'µ': 'μ'
}
const specialPattern = new RegExp(`[${Object.keys(specialChars).map((char) => `\\${char}`).join('')}]`, 'g')

const child = (node, name) => {
    return Array.from(node?.childNodes || []).find((el) => el.nodeName === name)
}

// isi salah satu bagian rumus, contoh: pembilang (m:num), pangkat (m:sup)
const part = (node, name) => {
    return convertChildren(child(node, name)).trim()
}

// pengaturan rumus, contoh: <m:dPr><m:begChr m:val="["/></m:dPr>
const setting = (node, groupName, name) => {
    const element = child(child(node, groupName), name)

    if (!element) {
        return undefined
    }

    return element.getAttribute('m:val') || ''
}

const isOn = (value) => value !== undefined && !['0', 'off', 'false'].includes(value)

// x^{2} cukup, tapi {ab}^{2} harus dikurung kurawal
const base = (latex) => {
    return /^(\w|\\[a-zA-Z]+)$/.test(latex) ? latex : `{${latex}}`
}

const convertText = (node) => {
    const text = Array.from(node.childNodes)
        .filter((el) => el.nodeName === 'm:t')
        .map((el) => el.textContent)
        .join('')
        // huruf miring khusus rumus (𝑥) menjadi huruf biasa (x)
        .replace(/[\u{1D400}-\u{1D7FF}]/gu, (char) => char.normalize('NFKC'))
        // karakter tak terlihat
        .replace(/[\u200B-\u200D\u2060-\u2064\uFEFF]/g, '')
        .replace(/\u00A0/g, ' ')

    // teks biasa di dalam rumus, contoh: satuan "cm"
    if (isOn(setting(node, 'm:rPr', 'm:nor')) && /[a-z]/i.test(text)) {
        return `\\text{${text.replace(/[\\{}#%_^~$&]/g, (char) => char === '\\' ? '' : `\\${char}`)}}`
    }

    return text
        // spasi antar kata dipertahankan
        .replace(/([\p{L}\p{N},.])\s+(?=[\p{L}\p{N}])/gu, '$1\u00A0')
        .replace(specialPattern, (char) => specialChars[char])
        .replace(/\u00A0/g, '\\ ')
        .replace(functionPattern, '$1\\$2 ')
}

// indeks dan pangkat, yang kosong tidak ditulis
const scripts = (lower, upper) => {
    return `${lower ? `_{${lower}}` : ''}${upper ? `^{${upper}}` : ''}`
}

const convertFraction = (node) => {
    const top = part(node, 'm:num')
    const bottom = part(node, 'm:den')
    const type = setting(node, 'm:fPr', 'm:type')

    if (type === 'lin' || type === 'skw') {
        return `{${top}}/{${bottom}}`
    }

    // tanpa garis, contoh: kombinasi
    if (type === 'noBar') {
        return `\\genfrac{}{}{0pt}{}{${top}}{${bottom}}`
    }

    return `\\frac{${top}}{${bottom}}`
}

const convertRoot = (node) => {
    const degree = part(node, 'm:deg')

    return degree && !isOn(setting(node, 'm:radPr', 'm:degHide'))
        ? `\\sqrt[${degree}]{${part(node, 'm:e')}}`
        : `\\sqrt{${part(node, 'm:e')}}`
}

const convertBigOperator = (node) => {
    const char = setting(node, 'm:naryPr', 'm:chr') ?? '∫'
    const lower = part(node, 'm:sub')
    const upper = part(node, 'm:sup')
    const isLimits = setting(node, 'm:naryPr', 'm:limLoc') === 'undOvr'

    return `${bigOperators[char] || char}${isLimits && bigOperators[char] ? '\\limits' : ''}${scripts(lower, upper)} ${part(node, 'm:e')}`
}

const convertBracket = (node) => {
    const left = setting(node, 'm:dPr', 'm:begChr') ?? '('
    const right = setting(node, 'm:dPr', 'm:endChr') ?? ')'
    const separator = setting(node, 'm:dPr', 'm:sepChr') ?? '|'
    const content = Array.from(node.childNodes)
        .filter((el) => el.nodeName === 'm:e')
        .map((el) => convertChildren(el).trim())
        .join(separator)

    return `\\left${brackets[left] || left || '.'}${content}\\right${brackets[right] || right || '.'}`
}

const convertAccent = (node) => {
    const content = part(node, 'm:e')
    const [single, wide] = accents[setting(node, 'm:accPr', 'm:chr') ?? '\u0302'] || accents['\u0302']

    return `${content.length > 1 ? wide : single}{${content}}`
}

// limit di bawah (lim) atau tulisan di atas simbol
const convertLimit = (node) => {
    const content = part(node, 'm:e')
    const limit = part(node, 'm:lim')
    const isUpper = node.nodeName === 'm:limUpp'

    if (/^\\(lim|max|min)$/.test(content)) {
        return `${content}\\limits${isUpper ? '^' : '_'}{${limit}}`
    }

    // reaksi kimia: tulisan di atas panah
    if (isUpper && arrows[content]) {
        return `${arrows[content]}{${limit}}`
    }

    return `${isUpper ? '\\overset' : '\\underset'}{${limit}}{${content}}`
}

const convertGroupChar = (node) => {
    const char = setting(node, 'm:groupChrPr', 'm:chr') ?? '⏟'
    const content = part(node, 'm:e')

    if (arrows[char]) {
        return `${arrows[char]}{${content}}`
    }

    return char === '⏞' ? `\\overbrace{${content}}` : `\\underbrace{${content}}`
}

// matriks (m:m → m:mr → m:e) dan persamaan bertingkat (m:eqArr → m:e)
const convertMatrix = (node) => {
    const rows = Array.from(node.childNodes)
        .filter((el) => el.nodeName === 'm:mr')
        .map((row) => Array.from(row.childNodes).filter((el) => el.nodeName === 'm:e').map((el) => convertChildren(el).trim()).join(' & '))

    return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`
}

const convertEquationArray = (node) => {
    const rows = Array.from(node.childNodes)
        .filter((el) => el.nodeName === 'm:e')
        // tanda & di sini memang untuk meluruskan baris
        .map((el) => convertChildren(el).replaceAll('\\&', '&').trim())

    // sama seperti di Word: lurus di tanda &, kalau tidak ada tandanya rata tengah
    const name = rows.some((row) => row.includes('&')) ? 'aligned' : 'gathered'

    return `\\begin{${name}}${rows.join(' \\\\ ')}\\end{${name}}`
}

const converters = {
    'm:r': convertText,
    'm:f': convertFraction,
    'm:rad': convertRoot,
    'm:nary': convertBigOperator,
    'm:d': convertBracket,
    'm:acc': convertAccent,
    'm:limLow': convertLimit,
    'm:limUpp': convertLimit,
    'm:groupChr': convertGroupChar,
    'm:m': convertMatrix,
    'm:eqArr': convertEquationArray,
    'm:sSup': (node) => `${base(part(node, 'm:e'))}^{${part(node, 'm:sup')}}`,
    'm:sSub': (node) => `${base(part(node, 'm:e'))}_{${part(node, 'm:sub')}}`,
    'm:sSubSup': (node) => `${base(part(node, 'm:e'))}${scripts(part(node, 'm:sub'), part(node, 'm:sup'))}`,
    'm:sPre': (node) => `{}${scripts(part(node, 'm:sub'), part(node, 'm:sup'))}${part(node, 'm:e')}`,
    'm:func': (node) => `${part(node, 'm:fName')} ${part(node, 'm:e')}`,
    'm:bar': (node) => `${setting(node, 'm:barPr', 'm:pos') === 'top' ? '\\overline' : '\\underline'}{${part(node, 'm:e')}}`,
    'm:borderBox': (node) => `\\boxed{${part(node, 'm:e')}}`
}

const convertChildren = (node) => {
    return Array.from(node?.childNodes || []).map((el) => {
        if (converters[el.nodeName]) {
            return converters[el.nodeName](el)
        }

        // pengaturan (m:rPr, m:fPr, ...) dan teks yang sudah dihapus dilewati, pembungkus lain dibaca isinya
        return el.nodeName.endsWith('Pr') || el.nodeName === 'w:del' ? '' : convertChildren(el)
    }).join('')
}

const mathToLatex = (node) => {
    return convertChildren(node).replace(/\s+/g, ' ').trim()
}

module.exports = { mathToLatex }
