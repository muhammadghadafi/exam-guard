import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ImagePlus, Save, X } from "lucide-react";
import baseUrl from "../constants/baseUrl";
import { showNotification } from "../helpers/notification";
import Button from "./Button";
import MathText from "./MathText";

const inputClass = "w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300";
const optionKeys = ["A", "B", "C", "D", "E"];
const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export default function QuestionForm({ formName, handleSubmit, question, loading = false, cancelPath }) {
    const [form, setForm] = useState({
        type: "pg",
        text: "",
        optionA: "",
        optionB: "",
        optionC: "",
        optionD: "",
        optionE: "",
        correctAnswer: "",
        point: 1,
        image: null
    });
    const [imagePreview, setImagePreview] = useState("");

    // Mengubah nilai form berdasarkan input
    function handleForm(value, fieldName) {
        setForm((oldValue) => {
            return {
                ...oldValue,
                [fieldName]: value
            };
        });
    }

    // Memilih gambar soal (jpg/png/webp, maksimal 2MB)
    function handleImage(file) {
        if (!file) {
            return;
        }

        if (!imageTypes.includes(file.type)) {
            showNotification("Gambar harus jpg, png, atau webp.");
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            showNotification("Ukuran gambar maksimal 2MB.");
            return;
        }

        handleForm(file, "image");
        setImagePreview(URL.createObjectURL(file));
    }

    // Batal memilih gambar baru
    function handleRemoveImage() {
        handleForm(null, "image");
        setImagePreview(question?.imgUrl ? `${baseUrl}${question.imgUrl}` : "");
    }

    useEffect(() => {
        if (question) {
            setForm({
                type: question.type || "pg",
                text: question.text || "",
                optionA: question.optionA || "",
                optionB: question.optionB || "",
                optionC: question.optionC || "",
                optionD: question.optionD || "",
                optionE: question.optionE || "",
                correctAnswer: question.correctAnswer || "",
                point: question.point || 1,
                image: null
            });
            setImagePreview(question.imgUrl ? `${baseUrl}${question.imgUrl}` : "");
        }
    }, [question]);

    return (
        <>
            <form onSubmit={(e) => handleSubmit(e, form)} className="space-y-6 rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
                {/* Jenis + poin */}
                <div className="grid gap-5 sm:grid-cols-[1fr_140px]">
                    <fieldset>
                        <legend className={labelClass}>Jenis soal</legend>
                        <div className="grid grid-cols-2 gap-2">
                            {[{ value: "pg", label: "Pilihan ganda" }, { value: "essay", label: "Essay" }].map((type) => (
                                <label
                                    key={type.value}
                                    className={`flex h-11 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold ring-1 transition ${form.type === type.value
                                        ? "bg-primary-700 text-white ring-primary-700 dark:bg-primary-600 dark:ring-primary-600"
                                        : "text-slate-600 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"}`}
                                >
                                    <input
                                        type="radio"
                                        name="type"
                                        value={type.value}
                                        checked={form.type === type.value}
                                        onChange={(e) => handleForm(e.target.value, "type")}
                                        className="sr-only"
                                    />
                                    {type.label}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <div>
                        <label htmlFor="point" className={labelClass}>Poin</label>
                        <input
                            id="point"
                            type="number"
                            min="1"
                            value={form.point}
                            onChange={(e) => handleForm(e.target.value, "point")}
                            className={`${inputClass} h-11`}
                        />
                    </div>
                </div>

                {/* Pertanyaan */}
                <div>
                    <label htmlFor="text" className={labelClass}>Pertanyaan</label>
                    <textarea
                        id="text"
                        rows="4"
                        value={form.text}
                        onChange={(e) => handleForm(e.target.value, "text")}
                        placeholder="Tulis pertanyaan di sini"
                        className={inputClass}
                    />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Rumus ditulis di antara tanda $, contoh: <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">$x^2 + \frac{1}{2}$</code>
                    </p>
                    {form.text.includes("$") && (
                        <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
                            <p className="mb-1 text-xs font-semibold text-slate-500 uppercase dark:text-slate-400">Pratinjau</p>
                            <MathText text={form.text} />
                        </div>
                    )}
                </div>

                {/* Gambar */}
                <div>
                    <p className={labelClass}>Gambar (opsional)</p>
                    {imagePreview ? (
                        <div className="relative inline-block">
                            <img src={imagePreview} alt="Pratinjau gambar soal" className="max-h-56 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700" />
                            {form.image && (
                                <button
                                    type="button"
                                    onClick={handleRemoveImage}
                                    className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-lg bg-slate-900/70 text-white hover:bg-slate-900"
                                    aria-label="Batal pilih gambar"
                                >
                                    <X className="size-4" />
                                </button>
                            )}
                            <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300">
                                <ImagePlus className="size-4" />
                                Ganti gambar
                                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImage(e.target.files[0])} className="sr-only" />
                            </label>
                        </div>
                    ) : (
                        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-6 py-8 text-center transition hover:border-primary-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                            <ImagePlus className="mb-2 size-7 text-primary-600 dark:text-primary-400" />
                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Pilih gambar</span>
                            <span className="text-xs text-slate-500">jpg, png, webp, maksimal 2MB</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handleImage(e.target.files[0])} className="sr-only" />
                        </label>
                    )}
                </div>

                {/* Pilihan jawaban (PG) */}
                {form.type === "pg" && (
                    <fieldset>
                        <legend className={labelClass}>Pilihan jawaban <span className="font-normal text-slate-500">(klik huruf untuk menandai kunci jawaban, E boleh kosong)</span></legend>
                        <div className="space-y-2">
                            {optionKeys.map((key) => {
                                const isCorrect = form.correctAnswer === key;

                                return (
                                    <div key={key} className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleForm(key, "correctAnswer")}
                                            aria-pressed={isCorrect}
                                            aria-label={`Jadikan ${key} kunci jawaban`}
                                            className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold ring-1 transition ${isCorrect
                                                ? "bg-emerald-600 text-white ring-emerald-600"
                                                : "text-slate-600 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"}`}
                                        >
                                            {key}
                                        </button>
                                        <label htmlFor={`option${key}`} className="sr-only">Pilihan {key}</label>
                                        <input
                                            id={`option${key}`}
                                            value={form[`option${key}`]}
                                            onChange={(e) => handleForm(e.target.value, `option${key}`)}
                                            placeholder={key === "E" ? "Pilihan E (opsional)" : `Pilihan ${key}`}
                                            className={`${inputClass} h-11 ${isCorrect ? "border-emerald-500 ring-2 ring-emerald-100 dark:ring-emerald-900" : ""}`}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </fieldset>
                )}

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end dark:border-slate-800">
                    <Link
                        to={cancelPath}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
                    >
                        Batal
                    </Link>
                    <Button buttonName={formName} icon={Save} loading={loading} />
                </div>
            </form>
        </>
    );
}
