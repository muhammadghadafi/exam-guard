import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Check, Save } from "lucide-react";
import api from "../helpers/api";
import Button from "./Button";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300";

// Mengubah tanggal ISO ke format input datetime-local (waktu lokal)
function toLocalInput(value) {
    if (!value) {
        return "";
    }

    const date = new Date(value);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());

    return date.toISOString().slice(0, 16);
}

export default function ExamForm({ formName, handleSubmit, exam, loading = false, cancelPath = "/exams" }) {
    const [form, setForm] = useState({
        title: "",
        subjectId: "",
        classIds: [],
        duration: 90,
        startTime: "",
        endTime: "",
        maxViolation: 3,
        isShuffle: true
    });
    const [subjects, setSubjects] = useState([]);
    const [classes, setClasses] = useState([]);

    // Mengubah nilai form berdasarkan input
    function handleForm(value, fieldName) {
        setForm((oldValue) => {
            return {
                ...oldValue,
                [fieldName]: value
            };
        });
    }

    // Centang / hapus centang kelas peserta
    function handleClass(classId) {
        setForm((oldValue) => {
            const isSelected = oldValue.classIds.includes(classId);

            return {
                ...oldValue,
                classIds: isSelected ? oldValue.classIds.filter((el) => el !== classId) : [...oldValue.classIds, classId]
            };
        });
    }

    // Mengambil pilihan mapel dan kelas
    async function fetchOptions() {
        try {
            const [subjectResponse, classResponse] = await Promise.all([api.get("/subjects"), api.get("/classes")]);

            setSubjects(subjectResponse.data.subjects);
            setClasses(classResponse.data.classes);
        } catch {
            setSubjects([]);
            setClasses([]);
        }
    }

    useEffect(() => {
        fetchOptions();
    }, []);

    useEffect(() => {
        if (exam) {
            setForm({
                title: exam.title || "",
                subjectId: exam.subjectId || "",
                classIds: exam.Classes?.map((el) => el.id) || [],
                duration: exam.duration || 90,
                startTime: toLocalInput(exam.startTime),
                endTime: toLocalInput(exam.endTime),
                maxViolation: exam.maxViolation || 3,
                isShuffle: exam.isShuffle ?? true
            });
        }
    }, [exam]);

    return (
        <>
            <form onSubmit={(e) => handleSubmit(e, form)} className="space-y-6 rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
                {/* Info ujian */}
                <div className="grid gap-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <label htmlFor="title" className={labelClass}>Judul ujian</label>
                        <input
                            id="title"
                            value={form.title}
                            onChange={(e) => handleForm(e.target.value, "title")}
                            placeholder="Contoh: PAS Matematika Semester Ganjil"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label htmlFor="subjectId" className={labelClass}>Mata pelajaran</label>
                        <select id="subjectId" value={form.subjectId} onChange={(e) => handleForm(e.target.value, "subjectId")} className={inputClass}>
                            <option value="">Pilih mata pelajaran</option>
                            {subjects.map((el) => (
                                <option key={el.id} value={el.id}>{el.name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="duration" className={labelClass}>Durasi (menit)</label>
                        <input
                            id="duration"
                            type="number"
                            min="1"
                            value={form.duration}
                            onChange={(e) => handleForm(e.target.value, "duration")}
                            className={inputClass}
                        />
                    </div>
                </div>

                {/* Kelas peserta */}
                <fieldset>
                    <legend className={labelClass}>Kelas peserta</legend>
                    {classes.length === 0 ? (
                        <p className="text-sm text-slate-500">Belum ada kelas.</p>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            {classes.map((el) => {
                                const isSelected = form.classIds.includes(el.id);

                                return (
                                    <button
                                        key={el.id}
                                        type="button"
                                        onClick={() => handleClass(el.id)}
                                        aria-pressed={isSelected}
                                        className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium ring-1 transition ${isSelected
                                            ? "bg-primary-700 text-white ring-primary-700 dark:bg-primary-600 dark:ring-primary-600"
                                            : "text-slate-600 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"}`}
                                    >
                                        {isSelected && <Check className="size-4" />}
                                        {el.name}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </fieldset>

                {/* Jadwal */}
                <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                        <label htmlFor="startTime" className={labelClass}>Mulai bisa dikerjakan</label>
                        <input
                            id="startTime"
                            type="datetime-local"
                            value={form.startTime}
                            onChange={(e) => handleForm(e.target.value, "startTime")}
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label htmlFor="endTime" className={labelClass}>Batas akhir</label>
                        <input
                            id="endTime"
                            type="datetime-local"
                            value={form.endTime}
                            onChange={(e) => handleForm(e.target.value, "endTime")}
                            className={inputClass}
                        />
                    </div>
                    <p className="-mt-2 text-xs text-slate-500 sm:col-span-2 dark:text-slate-400">
                        Siswa bisa mulai kapan saja di antara jam mulai dan batas akhir. Waktu habis = durasi atau batas akhir, mana yang lebih dulu.
                    </p>
                </div>

                {/* Anti-curang */}
                <div className="grid gap-5 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2 dark:bg-slate-800/50">
                    <div>
                        <label htmlFor="maxViolation" className={labelClass}>Batas pelanggaran</label>
                        <input
                            id="maxViolation"
                            type="number"
                            min="1"
                            value={form.maxViolation}
                            onChange={(e) => handleForm(e.target.value, "maxViolation")}
                            className={inputClass}
                        />
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ujian terkunci kalau siswa keluar halaman sebanyak ini.</p>
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 sm:pt-7">
                        <input
                            type="checkbox"
                            checked={form.isShuffle}
                            onChange={(e) => handleForm(e.target.checked, "isShuffle")}
                            className="mt-0.5 size-5 rounded accent-primary-700"
                        />
                        <span>
                            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">Acak soal dan pilihan</span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">Urutan berbeda untuk setiap siswa.</span>
                        </span>
                    </label>
                </div>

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
