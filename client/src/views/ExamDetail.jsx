import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, BarChart3, CalendarClock, Clock, FileQuestion, FileUp, KeyRound, MonitorPlay, Pencil, Plus, RefreshCw, ShieldAlert, Shuffle, Trash2, Users } from "lucide-react";
import api from "../helpers/api";
import baseUrl from "../constants/baseUrl";
import { showNotification } from "../helpers/notification";
import { formatDate, formatTime } from "../helpers/formatDate";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import ConfirmModal from "../components/ConfirmModal";
import StatusBadge from "../components/StatusBadge";
import MathText from "../components/MathText";

const linkButtonClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800";

export default function ExamDetail() {
    const { id } = useParams();
    const loginUser = JSON.parse(localStorage.getItem("user") || "null");
    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [totalAttempts, setTotalAttempts] = useState(0);
    const [loading, setLoading] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const [error, setError] = useState("");
    const [token, setToken] = useState("");
    const [tokenExpiredAt, setTokenExpiredAt] = useState("");
    const [tokenLoading, setTokenLoading] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [keyTarget, setKeyTarget] = useState(null);
    const [newKey, setNewKey] = useState("");
    const [savingKey, setSavingKey] = useState(false);

    // Mengambil data ujian + soal
    async function fetchExam() {
        try {
            setLoading(true);
            setError("");

            const [examResponse, questionResponse] = await Promise.all([
                api.get(`/exams/${id}`),
                api.get(`/exams/${id}/questions`)
            ]);

            setExam(examResponse.data.exam);
            setTotalAttempts(examResponse.data.totalAttempts || 0);
            setNow(Date.now());
            setQuestions(questionResponse.data.questions);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data ujian.");
        } finally {
            setLoading(false);
        }
    }

    // Mengambil token ujian (dibuat ulang otomatis oleh server tiap 15 menit)
    async function fetchToken() {
        try {
            setTokenLoading(true);

            const { data } = await api.get(`/exams/${id}/token`);

            setToken(data.token);
            setTokenExpiredAt(data.expiredAt);
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal memuat token.");
        } finally {
            setTokenLoading(false);
        }
    }

    useEffect(() => {
        fetchExam();
        fetchToken();
    }, [id]);

    // Menghapus soal
    async function handleDelete() {
        try {
            setDeleting(true);

            await api.delete(`/questions/${deleteTarget.id}`);

            setQuestions((previousQuestions) => previousQuestions.filter((el) => el.id !== deleteTarget.id));
            showNotification("Soal berhasil dihapus.", "success");
            setDeleteTarget(null);
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menghapus soal.");
        } finally {
            setDeleting(false);
        }
    }

    // Membetulkan kunci jawaban yang salah, nilai siswa yang sudah selesai dihitung ulang oleh server
    async function handleAnswerKey() {
        try {
            setSavingKey(true);

            const { data } = await api.patch(`/questions/${keyTarget.id}/answer-key`, { correctAnswer: newKey });
            const scoreMessage = data.totalRecalculated > 0 ? ` Nilai ${data.totalRecalculated} siswa dihitung ulang.` : "";

            setQuestions((previousQuestions) => previousQuestions.map((el) => el.id === keyTarget.id ? data.question : el));
            showNotification(`Kunci soal nomor ${keyTarget.number} diganti ke ${newKey}.${scoreMessage}`, "success");
            setKeyTarget(null);
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal membetulkan kunci jawaban.");
        } finally {
            setSavingKey(false);
        }
    }

    // Status waktu ujian: akan datang / berlangsung / berakhir
    function getStatus() {
        if (now < new Date(exam.startTime).getTime()) {
            return "upcoming";
        }

        if (now > new Date(exam.endTime).getTime()) {
            return "ended";
        }

        return "active";
    }

    if (loading) {
        return <Loading />;
    }

    if (error) {
        return <ErrorMessage message={error} onRetry={fetchExam} />;
    }

    if (!exam) {
        return null;
    }

    const totalPoints = questions.reduce((total, el) => total + el.point, 0);

    return (
        <>
            <title>{`${exam.title} · Exam Guard`}</title>
            <Link to="/exams" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                <ArrowLeft className="size-4" />
                Semua ujian
            </Link>

            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                {/* Info ujian */}
                <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-primary-50 px-2 py-1 text-xs font-semibold text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                            {exam.Subject?.name || "-"}
                        </span>
                        <StatusBadge status={getStatus()} />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{exam.title}</h1>
                    {loginUser?.role === "Admin" && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">oleh {exam.Teacher?.name || "-"}</p>}

                    <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                        <div className="flex items-start gap-2.5">
                            <CalendarClock className="mt-0.5 size-4 shrink-0 text-slate-400" />
                            <div>
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Jadwal</dt>
                                <dd className="font-medium text-slate-800 dark:text-slate-200">{formatDate(exam.startTime)} – {formatDate(exam.endTime)}</dd>
                            </div>
                        </div>
                        <div className="flex items-start gap-2.5">
                            <Clock className="mt-0.5 size-4 shrink-0 text-slate-400" />
                            <div>
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Durasi</dt>
                                <dd className="font-medium text-slate-800 dark:text-slate-200">{exam.duration} menit</dd>
                            </div>
                        </div>
                        <div className="flex items-start gap-2.5">
                            <Users className="mt-0.5 size-4 shrink-0 text-slate-400" />
                            <div>
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Kelas</dt>
                                <dd className="font-medium text-slate-800 dark:text-slate-200">{exam.Classes?.map((el) => el.name).join(", ") || "-"}</dd>
                            </div>
                        </div>
                        <div className="flex items-start gap-2.5">
                            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-slate-400" />
                            <div>
                                <dt className="text-xs text-slate-500 dark:text-slate-400">Anti-curang</dt>
                                <dd className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                                    Kunci setelah {exam.maxViolation}× keluar
                                    {exam.isShuffle && <Shuffle className="size-4 text-primary-600" aria-label="Soal diacak" />}
                                </dd>
                            </div>
                        </div>
                    </dl>

                    <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-200 pt-5 dark:border-slate-800">
                        <Link to={`/exams/${id}/edit`} className={linkButtonClass}>
                            <Pencil className="size-4" />
                            Edit
                        </Link>
                        <Link to={`/exams/${id}/monitor`} className={linkButtonClass}>
                            <MonitorPlay className="size-4" />
                            Monitor
                        </Link>
                        <Link to={`/exams/${id}/results`} className={linkButtonClass}>
                            <BarChart3 className="size-4" />
                            Hasil
                        </Link>
                    </div>
                </section>

                {/* Token */}
                <section className="flex flex-col rounded-2xl bg-primary-900 p-5 text-white sm:p-6">
                    <div className="flex items-center gap-2 text-sm font-medium text-primary-200">
                        <KeyRound className="size-4" />
                        Token ujian
                    </div>
                    <p className="my-4 font-mono text-4xl font-bold tracking-[0.3em] text-accent-400">
                        {tokenLoading && !token ? "······" : token || "-"}
                    </p>
                    <p className="text-xs text-primary-200">
                        Berganti otomatis tiap 15 menit. Berlaku sampai {formatTime(tokenExpiredAt)}.
                    </p>
                    <div className="mt-auto flex gap-2 pt-5">
                        <button
                            type="button"
                            onClick={fetchToken}
                            disabled={tokenLoading}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-60"
                        >
                            <RefreshCw className={`size-4 ${tokenLoading ? "animate-spin" : ""}`} />
                            Cek
                        </button>
                        <Link
                            to={`/exams/${id}/token`}
                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 text-sm font-semibold text-primary-950 hover:bg-accent-400"
                        >
                            <MonitorPlay className="size-4" />
                            Mode proyektor
                        </Link>
                    </div>
                </section>
            </div>

            {/* Daftar soal */}
            <div className="mt-8 mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Soal</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{questions.length} soal · total {totalPoints} poin</p>
                </div>
                {totalAttempts === 0 && (
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                        <Link
                            to={`/exams/${id}/questions/import`}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 hover:bg-primary-50 dark:text-primary-300 dark:ring-primary-800 dark:hover:bg-primary-950"
                        >
                            <FileUp className="size-4" />
                            Import Word
                        </Link>
                        <Link
                            to={`/exams/${id}/questions/add`}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-primary-800 dark:bg-primary-600 dark:hover:bg-primary-500"
                        >
                            <Plus className="size-4" />
                            Tambah Soal
                        </Link>
                    </div>
                )}
            </div>

            {totalAttempts > 0 && (
                <div className="mb-4 flex gap-3 rounded-2xl bg-primary-50 p-4 text-sm text-primary-900 ring-1 ring-primary-200 dark:bg-primary-950 dark:text-primary-100 dark:ring-primary-800">
                    <KeyRound className="mt-0.5 size-4 shrink-0 text-primary-700 dark:text-primary-300" />
                    <p>Soal tidak bisa diubah lagi karena sudah ada siswa yang mulai. Kalau ada kunci yang salah, klik <b>Betulkan kunci</b>. Nilai siswa yang sudah selesai dihitung ulang otomatis.</p>
                </div>
            )}

            {questions.length === 0 ? (
                <EmptyState icon={FileQuestion} title="Belum ada soal" description="Tambahkan soal pilihan ganda atau essay. Setelah ada siswa yang mulai mengerjakan, hanya kunci jawaban yang masih bisa dibetulkan." />
            ) : (
                <ol className="space-y-4">
                    {questions.map((question, index) => (
                        <li key={question.id} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                            <div className="mb-3 flex flex-wrap items-center gap-2">
                                <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                    {index + 1}
                                </span>
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${question.type === "essay"
                                    ? "bg-accent-100 text-accent-600 dark:bg-amber-950 dark:text-amber-300"
                                    : "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300"}`}
                                >
                                    {question.type === "essay" ? "Essay" : "Pilihan ganda"}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">{question.point} poin</span>

                                {/* Setelah ada siswa yang mulai, hanya kunci yang masih bisa dibetulkan */}
                                {totalAttempts === 0 ? (
                                    <div className="ml-auto flex gap-1">
                                        <Link
                                            to={`/exams/${id}/questions/${question.id}/edit`}
                                            className="inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-primary-700 dark:hover:bg-slate-800 dark:hover:text-primary-300"
                                            aria-label={`Edit soal ${index + 1}`}
                                        >
                                            <Pencil className="size-4" />
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => setDeleteTarget({ ...question, number: index + 1 })}
                                            className="inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                                            aria-label={`Hapus soal ${index + 1}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </div>
                                ) : question.type === "pg" && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setNewKey(question.correctAnswer);
                                            setKeyTarget({ ...question, number: index + 1 });
                                        }}
                                        className="ml-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-primary-700 ring-1 ring-primary-200 hover:bg-primary-50 dark:text-primary-300 dark:ring-primary-800 dark:hover:bg-primary-950"
                                        aria-label={`Betulkan kunci soal ${index + 1}`}
                                    >
                                        <KeyRound className="size-4" />
                                        Betulkan kunci
                                    </button>
                                )}
                            </div>

                            <div className="text-slate-800 dark:text-slate-100">
                                <MathText text={question.text} />
                            </div>

                            {question.imgUrl && (
                                <img
                                    src={`${baseUrl}${question.imgUrl}`}
                                    alt={`Gambar soal ${index + 1}`}
                                    loading="lazy"
                                    className="mt-3 max-h-64 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700"
                                />
                            )}

                            {question.type === "pg" && (
                                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                                    {["A", "B", "C", "D", "E"].filter((key) => question[`option${key}`]).map((key) => {
                                        const isCorrect = question.correctAnswer === key;

                                        return (
                                            <li
                                                key={key}
                                                className={`flex items-start gap-2.5 rounded-xl px-3 py-2 text-sm ${isCorrect
                                                    ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-800"
                                                    : "bg-slate-50 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"}`}
                                            >
                                                <span className={`font-bold ${isCorrect ? "text-emerald-700 dark:text-emerald-300" : "text-slate-400"}`}>{key}.</span>
                                                <MathText text={question[`option${key}`]} />
                                                {isCorrect && <span className="sr-only">(kunci jawaban)</span>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </li>
                    ))}
                </ol>
            )}

            <ConfirmModal
                open={!!deleteTarget}
                title={`Hapus soal nomor ${deleteTarget?.number}?`}
                message="Soal dan gambarnya akan dihapus permanen."
                confirmName="Hapus"
                loading={deleting}
                onConfirm={handleDelete}
                onClose={() => setDeleteTarget(null)}
            />

            {/* Betulkan kunci jawaban */}
            <ConfirmModal
                open={!!keyTarget}
                title={`Betulkan kunci soal nomor ${keyTarget?.number}`}
                message="Pilih jawaban yang benar. Nilai siswa yang sudah selesai dihitung ulang otomatis."
                confirmName="Simpan kunci"
                variant="primary"
                loading={savingKey}
                disabled={newKey === keyTarget?.correctAnswer}
                onConfirm={handleAnswerKey}
                onClose={() => setKeyTarget(null)}
            >
                {keyTarget && (
                    <fieldset className="min-w-0 space-y-2 p-px">
                        <legend className="sr-only">Pilihan jawaban</legend>
                        {["A", "B", "C", "D", "E"].filter((key) => keyTarget[`option${key}`]).map((key) => (
                            <label
                                key={key}
                                className={`flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm ring-1 ${newKey === key
                                    ? "bg-emerald-50 text-emerald-900 ring-emerald-400 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-700"
                                    : "text-slate-700 ring-slate-200 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"}`}
                            >
                                <input
                                    type="radio"
                                    name="answerKey"
                                    checked={newKey === key}
                                    onChange={() => setNewKey(key)}
                                    className="mt-0.5 size-4 shrink-0 accent-emerald-600"
                                />
                                <span className="font-bold">{key}.</span>
                                <MathText text={keyTarget[`option${key}`]} className="min-w-0" />
                                {keyTarget.correctAnswer === key && <span className="ml-auto shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">Kunci sekarang</span>}
                            </label>
                        ))}
                    </fieldset>
                )}
            </ConfirmModal>
        </>
    );
}
