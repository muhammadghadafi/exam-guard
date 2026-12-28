import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, CircleAlert, Download, FileText, ImageOff, ImagePlus, LoaderCircle, RotateCcw, Save, Trash2, Upload, X } from "lucide-react";
import api from "../helpers/api";
import baseUrl from "../constants/baseUrl";
import { showNotification } from "../helpers/notification";
import Button from "../components/Button";
import MathText from "../components/MathText";

const maxFileSize = 5 * 1024 * 1024;
const maxImageSize = 2 * 1024 * 1024;
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const optionKeys = ["A", "B", "C", "D", "E"];
// Tulisan dari server untuk rumus Word versi lama yang tidak bisa dibaca
const unreadableMath = "[rumus tidak terbaca]";
const inputClass = "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

// Pilihan A sampai D yang masih kosong
function getEmptyOptions(question) {
    return ["A", "B", "C", "D"].filter((key) => !question[`option${key}`].trim());
}

// Mengecek soal yang belum lengkap, hasilnya daftar pesan
function getQuestionErrors(question) {
    const errors = [];
    const optionTexts = question.type === "pg" ? optionKeys.map((key) => question[`option${key}`]) : [];

    if (!question.text.trim()) {
        errors.push("Pertanyaan masih kosong.");
    }

    if (!Number.isInteger(Number(question.point)) || Number(question.point) < 1) {
        errors.push("Poin harus angka bulat, minimal 1.");
    }

    if ([question.text, ...optionTexts].some((text) => text.includes(unreadableMath))) {
        errors.push(`Ganti tulisan ${unreadableMath} dengan rumusnya, diketik di antara tanda $. Contoh: $\\frac{1}{2}$`);
    }

    if (question.type === "pg") {
        const emptyOptions = getEmptyOptions(question);

        if (emptyOptions.length > 0) {
            errors.push(`Pilihan ${emptyOptions.join(", ")} masih kosong.`);
        }

        if (!question.correctAnswer) {
            errors.push("Kunci jawaban belum dipilih.");
        } else if (!question[`option${question.correctAnswer}`].trim()) {
            errors.push(`Kunci ${question.correctAnswer} menunjuk pilihan yang kosong.`);
        }
    }

    return errors;
}

// Catatan yang perlu dicek guru, tapi soalnya tetap bisa disimpan
function getQuestionNotes(question) {
    const notes = [];
    const hasImage = question.skippedImages > 0 || question.imgUrl;

    if (hasImage && question.type === "pg" && getEmptyOptions(question).length > 0) {
        notes.push("Pilihannya berupa gambar? Isi dengan \"Gambar A\", \"Gambar B\", dan seterusnya, lalu pasang satu gambar berisi semua pilihannya.");
    } else if (question.skippedImages > 0) {
        notes.push("Ada gambar, panah, atau garis di Word yang tidak ikut masuk. Cocokkan dengan Word-nya, lalu pasang gambarnya. Satu soal satu gambar.");
    }

    if (question.imgUrl && question.isImageChanged) {
        notes.push("Di Word, gambar ini dipotong atau diberi tulisan, jadi tampilannya di sini bisa beda. Ganti gambarnya kalau perlu.");
    }

    return notes;
}

export default function ImportQuestions() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const [reading, setReading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [questions, setQuestions] = useState([]);
    const [skippedLines, setSkippedLines] = useState([]);

    const totalErrors = questions.filter((question) => getQuestionErrors(question).length > 0).length;
    // Nomor soal yang gambarnya harus dipasang sendiri
    const imageNumbers = questions.flatMap((question, index) => question.skippedImages > 0 ? [index + 1] : []);
    const isUploading = questions.some((question) => question.isUploading);
    const totalPoints = questions.reduce((total, question) => total + (Number(question.point) || 0), 0);

    // Memilih file, hanya .docx maksimal 5MB
    function handleFile(selectedFile) {
        if (!selectedFile) {
            return;
        }

        if (!selectedFile.name.toLowerCase().endsWith(".docx")) {
            showNotification("File harus berformat .docx (Word). File .doc lama atau PDF buka dulu di Word, lalu simpan sebagai .docx.");
            return;
        }

        if (selectedFile.size > maxFileSize) {
            showNotification("Ukuran file maksimal 5MB.");
            return;
        }

        setFile(selectedFile);
    }

    // Upload Word, server membaca soal lalu ditampilkan untuk dicek
    async function handleRead(e) {
        e.preventDefault();

        if (!file) {
            showNotification("Pilih file Word dulu.");
            return;
        }

        try {
            setReading(true);

            const formData = new FormData();
            formData.append("document", file);

            const { data } = await api.post(`/exams/${id}/questions/import/preview`, formData);

            // key dipakai React untuk daftar, tidak dikirim ke server
            setQuestions(data.questions.map((question, index) => ({ ...question, key: `${Date.now()}-${index}` })));
            setSkippedLines(data.skippedLines);
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal membaca file Word.");
        } finally {
            setReading(false);
        }
    }

    // Mengubah isi satu soal di pratinjau
    function handleQuestion(index, value, fieldName) {
        setQuestions((oldQuestions) => {
            return oldQuestions.map((question, questionIndex) => {
                if (questionIndex !== index) {
                    return question;
                }

                return {
                    ...question,
                    [fieldName]: value
                };
            });
        });
    }

    // Upload gambar untuk satu soal. Soal dicari lewat key karena nomornya bisa bergeser selama upload
    async function handleImage(file, question) {
        if (!file || question.isUploading) {
            return;
        }

        if (!imageTypes.includes(file.type)) {
            showNotification("Gambar harus jpg, png, atau webp.");
            return;
        }

        if (file.size > maxImageSize) {
            showNotification("Ukuran gambar maksimal 2MB.");
            return;
        }

        function changeQuestion(changes) {
            setQuestions((oldQuestions) => oldQuestions.map((el) => (el.key === question.key ? { ...el, ...changes } : el)));
        }

        try {
            changeQuestion({ isUploading: true });

            const formData = new FormData();
            formData.append("image", file);

            const { data } = await api.post(`/exams/${id}/questions/import/image`, formData);

            // Catatan gambar dari Word ikut hilang karena sudah dipasang guru
            changeQuestion({ imgUrl: data.imgUrl, skippedImages: 0, isImageChanged: false });
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal mengupload gambar.");
        } finally {
            changeQuestion({ isUploading: false });
        }
    }

    // Tempel gambar (Ctrl + V), misalnya potongan layar dari grafik di Word
    function handlePaste(e, question) {
        const image = [...e.clipboardData.files].find((file) => file.type.startsWith("image/"));

        // Kalau ada teksnya (misalnya salinan dari Excel), tetap ditempel sebagai teks
        if (image && !e.clipboardData.getData("text/plain")) {
            e.preventDefault();
            handleImage(image, question);
        }
    }

    // Menghapus soal dari pratinjau
    function handleDelete(index) {
        setQuestions((oldQuestions) => oldQuestions.filter((question, questionIndex) => questionIndex !== index));
    }

    // Kembali ke langkah upload
    function handleReset() {
        setQuestions([]);
        setSkippedLines([]);
        setFile(null);
    }

    // Menyimpan semua soal sekaligus
    async function handleSave() {
        if (saving || isUploading) {
            return;
        }

        if (totalErrors > 0) {
            showNotification(`Masih ada ${totalErrors} soal yang belum lengkap.`);
            return;
        }

        try {
            setSaving(true);

            const body = questions.map((question) => ({
                type: question.type,
                text: question.text.trim(),
                optionA: question.optionA.trim(),
                optionB: question.optionB.trim(),
                optionC: question.optionC.trim(),
                optionD: question.optionD.trim(),
                optionE: question.optionE.trim(),
                correctAnswer: question.correctAnswer,
                point: Number(question.point),
                imgUrl: question.imgUrl
            }));

            const { data } = await api.post(`/exams/${id}/questions/import`, { questions: body });

            showNotification(`${data.totalImported} soal berhasil disimpan.`, "success");
            navigate(`/exams/${id}`);
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menyimpan soal.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <title>Import Soal dari Word · Ujian Online</title>
            <div className="mx-auto max-w-3xl">
                <Link to={`/exams/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Import Soal dari Word</h1>
                <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400">
                    {questions.length === 0
                        ? "Upload naskah soal dari Word, cek hasil bacanya, lalu simpan."
                        : "Cek soal hasil baca. Semua bisa diubah atau dihapus sebelum disimpan."}
                </p>

                {questions.length === 0 ? (
                    <div className="space-y-4">
                        {/* Langkah 1 */}
                        <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:flex-row sm:items-center dark:bg-slate-900 dark:ring-slate-800">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-sm font-bold text-white">1</span>
                            <div className="flex-1">
                                <h2 className="font-semibold text-slate-800 dark:text-slate-100">Siapkan naskah soal</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                    Naskah ujian yang sudah ada bisa langsung dipakai, termasuk gambar, tabel, dan rumusnya. Supaya kunci jawaban ikut terbaca, tulis <b>Kunci: B</b> di bawah soal atau buat daftar <b>KUNCI JAWABAN</b> di akhir. Kalau baru mau menulis, pakai template.
                                </p>
                            </div>
                            <a
                                href="/template-soal.docx"
                                download="template-soal.docx"
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800"
                            >
                                <Download className="size-4" />
                                Template
                            </a>
                        </section>

                        {/* Langkah 2 */}
                        <form onSubmit={handleRead} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                            <div className="mb-4 flex items-center gap-4">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-sm font-bold text-white">2</span>
                                <div>
                                    <h2 className="font-semibold text-slate-800 dark:text-slate-100">Upload file soal</h2>
                                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Format .docx, maksimal 5MB, maksimal 100 soal.</p>
                                </div>
                            </div>

                            {/* Area upload */}
                            <label
                                htmlFor="document"
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setIsDragging(true);
                                }}
                                onDragLeave={() => setIsDragging(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setIsDragging(false);
                                    handleFile(e.dataTransfer.files[0]);
                                }}
                                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${isDragging
                                    ? "border-primary-500 bg-primary-50 dark:bg-primary-950"
                                    : "border-slate-300 hover:border-primary-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"}`}
                            >
                                <Upload className="mb-3 size-8 text-primary-600 dark:text-primary-400" />
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Klik untuk pilih file atau tarik ke sini</p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">.docx</p>
                                <input
                                    id="document"
                                    type="file"
                                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                    onChange={(e) => {
                                        handleFile(e.target.files[0]);
                                        e.target.value = "";
                                    }}
                                    className="sr-only"
                                />
                            </label>

                            {/* File terpilih */}
                            {file && (
                                <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
                                    <FileText className="size-6 shrink-0 text-sky-600" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{file.name}</p>
                                        <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setFile(null)}
                                        className="inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                                        aria-label="Hapus file"
                                    >
                                        <X className="size-4" />
                                    </button>
                                </div>
                            )}

                            <Button buttonName={reading ? "Membaca soal..." : "Baca soal"} icon={FileText} loading={reading} disabled={!file} className="mt-4 w-full" />
                        </form>
                    </div>
                ) : (
                    <>
                        {/* Ringkasan */}
                        <section className="mb-4 flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between dark:bg-slate-900 dark:ring-slate-800">
                            <div>
                                <p className="font-semibold text-slate-800 dark:text-slate-100">{questions.length} soal terbaca · {totalPoints} poin</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    {questions.filter((question) => question.type === "pg").length} pilihan ganda, {questions.filter((question) => question.type === "essay").length} essay
                                </p>
                            </div>
                            <Button buttonName="Ganti file" type="button" variant="secondary" icon={RotateCcw} onClick={handleReset} />
                        </section>

                        {totalErrors > 0 && (
                            <div className="mb-4 flex gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200 dark:bg-red-950/40 dark:text-red-300 dark:ring-red-900/60" role="alert">
                                <CircleAlert className="size-5 shrink-0" />
                                <p><b>{totalErrors} soal</b> belum lengkap (ditandai merah). Lengkapi atau hapus dulu sebelum disimpan.</p>
                            </div>
                        )}

                        {imageNumbers.length > 0 && (
                            <div className="mb-4 flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/60">
                                <ImageOff className="size-5 shrink-0" />
                                <div>
                                    <p>Di soal nomor <b>{imageNumbers.join(", ")}</b> ada gambar, panah, atau garis dari Word yang tidak ikut masuk. Cocokkan dengan Word-nya, lalu klik <b>Pasang gambar</b> di soalnya.</p>
                                    <p className="mt-1 hidden sm:block">Di laptop Windows bisa juga dari potongan layar: tekan <b>Win + Shift + S</b>, klik kotak soalnya, lalu <b>Ctrl + V</b>.</p>
                                </div>
                            </div>
                        )}

                        {/* Baris Word yang tidak dipakai */}
                        {skippedLines.length > 0 && (
                            <details className="mb-4 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                                <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-200">
                                    {skippedLines.length} baris di Word tidak dijadikan soal
                                </summary>
                                <p className="mt-2 text-slate-500 dark:text-slate-400">Biasanya judul, petunjuk, atau pembahasan. Cek di sini kalau ada soal yang kurang.</p>
                                <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto border-l-2 border-slate-200 pl-3 text-slate-700 dark:border-slate-700 dark:text-slate-300">
                                    {skippedLines.map((line, index) => (
                                        <li key={index}><MathText text={line} /></li>
                                    ))}
                                </ul>
                            </details>
                        )}

                        {/* Daftar soal */}
                        <ol className="space-y-4">
                            {questions.map((question, index) => {
                                const errors = getQuestionErrors(question);
                                const notes = getQuestionNotes(question);

                                return (
                                    <li
                                        key={question.key}
                                        onPaste={(e) => handlePaste(e, question)}
                                        className={`rounded-2xl bg-white p-4 ring-1 sm:p-5 dark:bg-slate-900 ${errors.length > 0
                                            ? "ring-2 ring-red-400 dark:ring-red-700"
                                            : "ring-slate-200 dark:ring-slate-800"}`}
                                    >
                                        {/* Nomor, jenis, poin, hapus */}
                                        <div className="mb-3 flex flex-wrap items-center gap-2">
                                            <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                                {index + 1}
                                            </span>
                                            <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                                                {[{ value: "pg", label: "PG" }, { value: "essay", label: "Essay" }].map((type) => (
                                                    <button
                                                        key={type.value}
                                                        type="button"
                                                        onClick={() => handleQuestion(index, type.value, "type")}
                                                        aria-pressed={question.type === type.value}
                                                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${question.type === type.value
                                                            ? "bg-white text-primary-700 shadow-sm dark:bg-slate-950 dark:text-primary-300"
                                                            : "text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                                                    >
                                                        {type.label}
                                                    </button>
                                                ))}
                                            </div>
                                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                                Poin
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={question.point}
                                                    onChange={(e) => handleQuestion(index, e.target.value, "point")}
                                                    className="h-9 w-16 rounded-xl border border-slate-300 bg-white px-2 text-center text-sm text-slate-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900"
                                                />
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(index)}
                                                className="ml-auto inline-flex size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                                aria-label={`Hapus soal nomor ${index + 1}`}
                                            >
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>

                                        {/* Pertanyaan, kotaknya ikut tinggi isi supaya guru bisa langsung cek semuanya */}
                                        <label htmlFor={`text-${question.key}`} className="sr-only">Pertanyaan nomor {index + 1}</label>
                                        <textarea
                                            id={`text-${question.key}`}
                                            rows="3"
                                            value={question.text}
                                            onChange={(e) => handleQuestion(index, e.target.value, "text")}
                                            className={`${inputClass} block field-sizing-content max-h-96 min-h-20`}
                                        />
                                        {question.text.includes("$") && (
                                            <div className="mt-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
                                                <MathText text={question.text} />
                                            </div>
                                        )}

                                        {/* Gambar */}
                                        {question.imgUrl && (
                                            <div>
                                                <div className="relative mt-3 inline-block">
                                                    <img src={`${baseUrl}${question.imgUrl}`} alt={`Gambar soal nomor ${index + 1}`} loading="lazy" className="max-h-48 min-h-24 min-w-24 rounded-xl bg-slate-50 object-contain ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700" />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleQuestion(index, null, "imgUrl")}
                                                        className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-lg bg-slate-900/70 text-white hover:bg-slate-900"
                                                        aria-label={`Hapus gambar soal nomor ${index + 1}`}
                                                    >
                                                        <X className="size-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                        <label className={`mt-2 inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ring-1 transition focus-within:ring-2 focus-within:ring-primary-500 ${question.isUploading
                                            ? "cursor-wait text-slate-500 ring-slate-200 dark:text-slate-400 dark:ring-slate-800"
                                            : "cursor-pointer text-slate-700 ring-slate-300 hover:bg-slate-50 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800"}`}
                                        >
                                            {question.isUploading ? <LoaderCircle className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                                            {question.isUploading ? "Mengupload gambar..." : question.imgUrl ? "Ganti gambar" : "Pasang gambar"}
                                            <span className="sr-only">soal nomor {index + 1}</span>
                                            <input
                                                type="file"
                                                accept={imageTypes.join(",")}
                                                disabled={question.isUploading}
                                                onChange={(e) => {
                                                    handleImage(e.target.files[0], question);
                                                    e.target.value = "";
                                                }}
                                                className="sr-only"
                                            />
                                        </label>

                                        {/* Pilihan jawaban */}
                                        {question.type === "pg" && (
                                            <div className="mt-3 space-y-2">
                                                {optionKeys.map((key) => {
                                                    const isCorrect = question.correctAnswer === key;
                                                    const optionText = question[`option${key}`];

                                                    return (
                                                        <div key={key}>
                                                            <div className="flex items-start gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleQuestion(index, key, "correctAnswer")}
                                                                    aria-pressed={isCorrect}
                                                                    aria-label={`Jadikan ${key} kunci jawaban soal nomor ${index + 1}`}
                                                                    className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ring-1 transition ${isCorrect
                                                                        ? "bg-emerald-600 text-white ring-emerald-600"
                                                                        : "text-slate-600 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"}`}
                                                                >
                                                                    {key}
                                                                </button>
                                                                <label htmlFor={`option${key}-${question.key}`} className="sr-only">Pilihan {key} soal nomor {index + 1}</label>
                                                                <textarea
                                                                    id={`option${key}-${question.key}`}
                                                                    rows="1"
                                                                    value={optionText}
                                                                    onChange={(e) => handleQuestion(index, e.target.value, `option${key}`)}
                                                                    placeholder={key === "E" ? "Pilihan E (opsional)" : `Pilihan ${key}`}
                                                                    className={`${inputClass} block field-sizing-content max-h-60 min-h-10 py-2 supports-[field-sizing:content]:resize-none ${isCorrect ? "border-emerald-500" : ""}`}
                                                                />
                                                            </div>
                                                            {optionText.includes("$") && (
                                                                <div className="mt-1 ml-12 rounded-xl bg-slate-50 px-3.5 py-2 text-sm text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
                                                                    <MathText text={optionText} />
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* Pesan soal belum lengkap */}
                                        {errors.length > 0 && (
                                            <ul className="mt-3 space-y-1 text-sm text-red-600 dark:text-red-400">
                                                {errors.map((message) => (
                                                    <li key={message} className="flex items-start gap-1.5">
                                                        <CircleAlert className="mt-0.5 size-4 shrink-0" />
                                                        {message}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}

                                        {/* Catatan gambar */}
                                        {notes.length > 0 && (
                                            <ul className="mt-3 space-y-1 text-sm text-amber-700 dark:text-amber-300">
                                                {notes.map((message) => (
                                                    <li key={message} className="flex items-start gap-1.5">
                                                        <ImageOff className="mt-0.5 size-4 shrink-0" />
                                                        {message}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>

                        {/* Tombol simpan menempel di bawah */}
                        <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-4 dark:border-slate-800 dark:bg-slate-950/95">
                            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <Link
                                    to={`/exams/${id}`}
                                    className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-100 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
                                >
                                    Batal
                                </Link>
                                <Button
                                    buttonName={saving ? "Menyimpan..." : isUploading ? "Menunggu gambar..." : `Simpan ${questions.length} soal`}
                                    type="button"
                                    icon={Save}
                                    loading={saving}
                                    disabled={totalErrors > 0 || isUploading}
                                    onClick={handleSave}
                                />
                            </div>
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
