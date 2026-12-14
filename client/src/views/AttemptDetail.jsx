import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Check, CircleMinus, ShieldAlert, X } from "lucide-react";
import api from "../helpers/api";
import baseUrl from "../constants/baseUrl";
import { showNotification } from "../helpers/notification";
import { formatDate, formatTime } from "../helpers/formatDate";
import Button from "../components/Button";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import MathText from "../components/MathText";

const violationLabels = {
    tab: "Pindah tab / aplikasi",
    blur: "Keluar dari halaman",
    fullscreen: "Keluar layar penuh"
};

export default function AttemptDetail() {
    const { id } = useParams();
    const [attempt, setAttempt] = useState(null);
    const [exam, setExam] = useState(null);
    const [student, setStudent] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [violations, setViolations] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [scores, setScores] = useState({});
    const [savingId, setSavingId] = useState(null);

    // Mengambil jawaban siswa
    async function fetchAttempt() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get(`/attempts/${id}`);

            setAttempt(data.attempt);
            setExam(data.exam);
            setStudent(data.student);
            setQuestions(data.questions);
            setViolations(data.violations);

            // isi awal input nilai essay
            const initialScores = {};
            data.questions.forEach((el) => {
                if (el.type === "essay" && el.answer) {
                    initialScores[el.answer.id] = el.answer.score ?? "";
                }
            });
            setScores(initialScores);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat jawaban siswa.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchAttempt();
    }, [id]);

    // Mengubah input nilai essay
    function handleScore(value, answerId) {
        setScores((oldValue) => {
            return {
                ...oldValue,
                [answerId]: value
            };
        });
    }

    // Menyimpan nilai essay, nilai akhir dihitung ulang oleh server
    async function handleSaveScore(e, question) {
        e.preventDefault();

        const score = scores[question.answer.id];

        if (score === "" || Number(score) < 0 || Number(score) > question.point) {
            showNotification(`Nilai harus antara 0 dan ${question.point}.`);
            return;
        }

        try {
            setSavingId(question.answer.id);

            const { data } = await api.patch(`/answers/${question.answer.id}/score`, { score: Number(score) });

            setQuestions((oldValue) => oldValue.map((el) => (el.questionId === question.questionId ? { ...el, answer: { ...el.answer, score: data.answer.score } } : el)));
            setAttempt((oldValue) => ({ ...oldValue, score: data.attemptScore }));
            showNotification("Nilai essay tersimpan.", "success");
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menyimpan nilai.");
        } finally {
            setSavingId(null);
        }
    }

    if (loading) {
        return <Loading />;
    }

    if (error) {
        return <ErrorMessage message={error} onRetry={fetchAttempt} />;
    }

    if (!attempt) {
        return null;
    }

    const isFinished = attempt.status === "finished";

    return (
        <>
            <title>{`Jawaban ${student?.name || "Siswa"} · Ujian Online`}</title>
            <Link to={`/exams/${exam.id}/results`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                <ArrowLeft className="size-4" />
                Hasil ujian
            </Link>

            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                {/* Info siswa */}
                <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
                    <p className="text-sm text-slate-500 dark:text-slate-400">{exam.title}</p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{student?.name}</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{student?.username} · {student?.Class?.name || "-"}</p>

                    <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-5 text-sm dark:border-slate-800">
                        <StatusBadge status={attempt.status} />
                        <span className="text-slate-600 dark:text-slate-400">Mulai {formatDate(attempt.startedAt)}</span>
                        {attempt.finishedAt && <span className="text-slate-600 dark:text-slate-400">Selesai {formatTime(attempt.finishedAt)}</span>}
                    </div>
                </section>

                {/* Nilai */}
                <section className="flex flex-col items-center justify-center rounded-2xl bg-primary-900 p-6 text-center text-white">
                    <p className="text-sm font-medium text-primary-200">Nilai akhir</p>
                    <p className="mt-1 text-6xl font-bold text-accent-400 tabular-nums">{isFinished ? attempt.score : "-"}</p>
                    {!isFinished && <p className="mt-2 text-xs text-primary-200">Nilai muncul setelah siswa selesai.</p>}
                </section>
            </div>

            {/* Pelanggaran */}
            <section className="mt-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    <ShieldAlert className={`size-5 ${violations.length > 0 ? "text-red-600" : "text-slate-400"}`} />
                    Pelanggaran ({attempt.violationCount})
                </h2>
                {violations.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Tidak ada pelanggaran.</p>
                ) : (
                    <ol className="mt-3 space-y-2">
                        {violations.map((violation, index) => (
                            <li key={violation.id} className="flex items-center gap-3 text-sm">
                                <span className="flex size-6 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-700 dark:bg-red-950 dark:text-red-300">{index + 1}</span>
                                <span className="text-slate-700 dark:text-slate-300">{violationLabels[violation.type] || violation.type}</span>
                                <span className="ml-auto text-slate-500 tabular-nums dark:text-slate-400">{formatTime(violation.createdAt)}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </section>

            {/* Jawaban */}
            <h2 className="mt-8 mb-4 text-lg font-bold text-slate-900 dark:text-slate-100">Jawaban</h2>
            <ol className="space-y-4">
                {questions.map((question) => {
                    const studentAnswer = question.answer?.answer;
                    const isCorrect = question.type === "pg" && studentAnswer === question.correctAnswer;

                    let resultBadge = { label: "Kosong", icon: CircleMinus, className: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" };

                    if (question.type === "pg" && studentAnswer) {
                        resultBadge = isCorrect
                            ? { label: "Benar", icon: Check, className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" }
                            : { label: "Salah", icon: X, className: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" };
                    }

                    return (
                        <li key={question.questionId} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                            <div className="mb-3 flex flex-wrap items-center gap-2">
                                <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                    {question.number}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                    {question.type === "essay" ? "Essay" : "Pilihan ganda"} · {question.point} poin
                                </span>
                                {question.type === "pg" && (
                                    <span className={`ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${resultBadge.className}`}>
                                        <resultBadge.icon className="size-3.5" />
                                        {resultBadge.label}
                                    </span>
                                )}
                            </div>

                            <div className="text-slate-800 dark:text-slate-100">
                                <MathText text={question.text} />
                            </div>

                            {question.imgUrl && (
                                <img
                                    src={`${baseUrl}${question.imgUrl}`}
                                    alt={`Gambar soal ${question.number}`}
                                    loading="lazy"
                                    className="mt-3 max-h-56 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700"
                                />
                            )}

                            {/* Pilihan ganda: hijau = kunci, merah = jawaban siswa yang salah */}
                            {question.type === "pg" && (
                                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                                    {["A", "B", "C", "D", "E"].filter((key) => question[`option${key}`]).map((key) => {
                                        const isKey = question.correctAnswer === key;
                                        const isChosen = studentAnswer === key;

                                        let optionClass = "bg-slate-50 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300";

                                        if (isChosen && !isKey) {
                                            optionClass = "bg-red-50 text-red-900 ring-1 ring-red-300 dark:bg-red-950 dark:text-red-100 dark:ring-red-800";
                                        }

                                        if (isKey) {
                                            optionClass = "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-800";
                                        }

                                        return (
                                            <li key={key} className={`flex items-start gap-2.5 rounded-xl px-3 py-2 text-sm ${optionClass}`}>
                                                <span className="font-bold">{key}.</span>
                                                <MathText text={question[`option${key}`]} />
                                                {isChosen && <span className="ml-auto shrink-0 text-xs font-semibold">Dipilih</span>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}

                            {/* Essay + penilaian */}
                            {question.type === "essay" && (
                                <div className="mt-4">
                                    <p className="mb-1.5 text-xs font-semibold text-slate-500 uppercase dark:text-slate-400">Jawaban siswa</p>
                                    {studentAnswer ? (
                                        <p className="rounded-xl bg-slate-50 p-4 text-sm whitespace-pre-wrap text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">{studentAnswer}</p>
                                    ) : (
                                        <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 italic dark:bg-slate-800/60">Tidak dijawab (nilai 0).</p>
                                    )}

                                    {question.answer && studentAnswer && (
                                        isFinished ? (
                                            <form onSubmit={(e) => handleSaveScore(e, question)} className="mt-3 flex flex-wrap items-center gap-2">
                                                <label htmlFor={`score-${question.answer.id}`} className="text-sm font-medium text-slate-700 dark:text-slate-300">Nilai</label>
                                                <input
                                                    id={`score-${question.answer.id}`}
                                                    type="number"
                                                    min="0"
                                                    max={question.point}
                                                    step="0.5"
                                                    value={scores[question.answer.id] ?? ""}
                                                    onChange={(e) => handleScore(e.target.value, question.answer.id)}
                                                    className="h-11 w-24 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900"
                                                />
                                                <span className="text-sm text-slate-500">/ {question.point}</span>
                                                <Button buttonName="Simpan" loading={savingId === question.answer.id} />
                                                {question.answer.score === null && (
                                                    <span className="rounded-full bg-accent-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">Belum dinilai</span>
                                                )}
                                            </form>
                                        ) : (
                                            <p className="mt-3 text-xs text-slate-500">Essay bisa dinilai setelah siswa selesai.</p>
                                        )
                                    )}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ol>
        </>
    );
}
