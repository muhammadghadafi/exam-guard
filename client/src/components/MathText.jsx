import katex from "katex";
import "katex/dist/katex.min.css";

// Menampilkan teks soal: rumus di antara $...$ (sebaris) atau $$...$$ (baris sendiri) dirender KaTeX.
// Teks biasa dirender React (aman dari XSS); KaTeX dengan trust: false hanya menghasilkan HTML rumus.
export default function MathText({ text = "", className = "" }) {
    const parts = String(text).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);

    return (
        <>
            <span className={`whitespace-pre-wrap break-words ${className}`}>
                {parts.map((part, index) => {
                    const isBlock = part.startsWith("$$") && part.endsWith("$$") && part.length > 4;
                    const isInline = !isBlock && part.startsWith("$") && part.endsWith("$") && part.length > 2;

                    if (!isBlock && !isInline) {
                        return <span key={index}>{part}</span>;
                    }

                    const html = katex.renderToString(isBlock ? part.slice(2, -2) : part.slice(1, -1), {
                        displayMode: isBlock,
                        throwOnError: false,
                        trust: false
                    });

                    return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />;
                })}
            </span>
        </>
    );
}
