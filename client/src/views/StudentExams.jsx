import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { CalendarClock, ClipboardList, Clock, KeyRound, Lock, Play, RotateCw } from "lucide-react";
import api from "../helpers/api";
import isDemo from "../constants/isDemo";
import { showNotification } from "../helpers/notification";
import { formatDate } from "../helpers/formatDate";
import Button from "../components/Button";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";

// Pesan server diterjemahkan supaya mudah dipahami siswa
const messages = {
    "Invalid or expired token": "Token salah atau sudah berganti. Lihat token terbaru di layar pengawas.",
    "Exam has not started yet": "Ujian belum dimulai.",
    "Exam is closed": "Ujian sudah ditutup.",
    "Exam has no questions": "Ujian belum punya soal, hubungi guru.",
    "Please connect to the school WiFi": "Sambungkan HP ke WiFi sekolah dulu.",
    "Your exam is locked, please contact your teacher": "Ujian kamu terkunci. Hubungi guru pengawas.",
    "You have finished this exam": "Kamu sudah menyelesaikan ujian ini.",
    "Time is up": "Waktu ujian sudah habis."
};

export default function StudentExams() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const [exams, setExams] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [tokens, setTokens] = useState({});
    const [startingId, setStartingId] = useState(null);

    // Mengambil daftar ujian untuk kelas siswa
    async function fetchExams() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get("/student/exams");

            setExams(data.exams);

            // versi demo: token dikirim server, jadi langsung diisikan
            if (isDemo) {
                setTokens(Object.fromEntries(data.exams.map((exam) => [exam.id, exam.token || ""])));
            }
        } catch (error) {
            const message = error.response?.data?.message;
            const offlineMessage = isDemo ? "Tidak bisa terhubung ke server demo. Tunggu sebentar, lalu coba lagi." : "Tidak bisa terhubung ke server. Pastikan HP tersambung ke WiFi sekolah.";

            setError(error.response ? messages[message] || message || "Gagal memuat ujian." : offlineMessage);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchExams();
    }, []);

    // Mengisi token per ujian (huruf besar, maksimal 6)
    function handleToken(value, examId) {
        setTokens((oldValue) => {
            return {
                ...oldValue,
                [examId]: value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)
            };
        });
    }

    // Mulai ujian dengan token
    async function handleStart(e, examId) {
        e.preventDefault();

        if (!tokens[examId] || tokens[examId].length < 6) {
            showNotification("Masukkan 6 karakter token dari pengawas.");
            return;
        }

        try {
            setStartingId(examId);

            const { data } = await api.post(`/student/exams/${examId}/start`, { token: tokens[examId] });

            // login baru dari server, supaya tidak habis di tengah ujian
            localStorage.setItem("token", data.access_token);
            navigate(`/student/attempts/${data.attempt.id}`);
        } catch (error) {
            const message = error.response?.data?.message;

            // versi demo: token sudah berganti, ambil dan isikan yang baru
            if (isDemo && message === "Invalid or expired token") {
                showNotification("Token sudah berganti dan diisi ulang. Tekan Mulai sekali lagi.", "warning");
                fetchExams();
                return;
            }

            showNotification(error.response ? messages[message] || message || "Gagal memulai ujian." : "Tidak bisa terhubung ke server.");
        } finally {
            setStartingId(null);
        }
    }

    // Status yang ditampilkan: status pengerjaan kalau sudah mulai, kalau belum pakai status jadwal
    function getStatus(exam) {
        if (exam.attempt) {
            return exam.attempt.status;
        }

        if (exam.examStatus === "open") {
            return "active";
        }

        return exam.examStatus === "upcoming" ? "upcoming" : "ended";
    }

    return (
        <>
            <title>Daftar Ujian · Exam Guard</title>
            {/* Sapaan */}
            <section className="mb-6 rounded-3xl bg-primary-800 p-6 text-white">
                <p className="text-sm text-primary-200">Selamat datang,</p>
                <h1 className="mt-0.5 text-2xl font-bold">{user?.name}</h1>
                <p className="mt-3 text-sm text-primary-100">
                    {isDemo
                        ? "Versi demo: token sudah terisi, tinggal tekan Mulai. Di sekolah, token dibagikan pengawas di depan kelas."
                        : "Minta token ke pengawas, lalu masukkan di ujian yang sedang berlangsung. Jangan keluar dari halaman ujian sampai selesai."}
                </p>
            </section>

            <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Ujian kamu</h2>
                <button
                    type="button"
                    onClick={fetchExams}
                    disabled={loading}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-60"
                >
                    <RotateCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
                    Muat ulang
                </button>
            </div>

            {loading && exams.length === 0 ? (
                <Loading text="Memuat ujian..." />
            ) : error ? (
                <ErrorMessage message={error} onRetry={fetchExams} />
            ) : exams.length === 0 ? (
                <EmptyState icon={ClipboardList} title="Belum ada ujian" description="Ujian untuk kelasmu akan muncul di sini." />
            ) : (
                <ul className="space-y-4">
                    {exams.map((exam) => {
                        const status = getStatus(exam);
                        const canStart = !exam.attempt && exam.examStatus === "open";
                        const canContinue = exam.attempt && exam.attempt.status !== "finished";

                        return (
                            <li key={exam.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                                <div className="mb-2 flex items-start justify-between gap-2">
                                    <span className="rounded-lg bg-primary-50 px-2 py-1 text-xs font-semibold text-primary-700">{exam.Subject?.name || "-"}</span>
                                    <StatusBadge status={status} />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900">{exam.title}</h3>
                                <p className="text-sm text-slate-500">{exam.Teacher?.name}</p>

                                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                                    <span className="flex items-center gap-1.5"><CalendarClock className="size-4 text-slate-400" />{formatDate(exam.startTime)} – {formatDate(exam.endTime)}</span>
                                    <span className="flex items-center gap-1.5"><Clock className="size-4 text-slate-400" />{exam.duration} menit</span>
                                </div>

                                {/* Input token */}
                                {canStart && (
                                    <form onSubmit={(e) => handleStart(e, exam.id)} className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
                                        <div className="relative flex-1">
                                            <label htmlFor={`token-${exam.id}`} className="sr-only">Token ujian</label>
                                            <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" />
                                            <input
                                                id={`token-${exam.id}`}
                                                value={tokens[exam.id] || ""}
                                                onChange={(e) => handleToken(e.target.value, exam.id)}
                                                placeholder="TOKEN"
                                                autoComplete="off"
                                                autoCapitalize="characters"
                                                spellCheck="false"
                                                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-11 font-mono text-lg font-bold tracking-[0.3em] text-slate-900 uppercase outline-none placeholder:tracking-[0.2em] placeholder:text-slate-300 focus:border-primary-500 focus:ring-4 focus:ring-primary-100"
                                            />
                                        </div>
                                        <Button buttonName="Mulai" icon={Play} loading={startingId === exam.id} className="h-12 px-5" />
                                    </form>
                                )}

                                {/* Lanjutkan / terkunci */}
                                {canContinue && (
                                    <div className="mt-4 border-t border-slate-100 pt-4">
                                        <Button
                                            buttonName={exam.attempt.status === "locked" ? "Terkunci, cek status" : "Lanjutkan mengerjakan"}
                                            type="button"
                                            variant={exam.attempt.status === "locked" ? "danger" : "primary"}
                                            icon={exam.attempt.status === "locked" ? Lock : Play}
                                            onClick={() => navigate(`/student/attempts/${exam.attempt.id}`)}
                                            className="h-12 w-full"
                                        />
                                    </div>
                                )}

                                {exam.attempt?.status === "finished" && (
                                    <p className="mt-4 rounded-xl bg-primary-50 px-4 py-3 text-sm font-medium text-primary-800">Sudah dikerjakan. Nilai akan diumumkan guru.</p>
                                )}
                                {!exam.attempt && exam.examStatus === "upcoming" && (
                                    <p className="mt-4 rounded-xl bg-accent-100 px-4 py-3 text-sm font-medium text-accent-600">Dibuka {formatDate(exam.startTime)}</p>
                                )}
                                {!exam.attempt && exam.examStatus === "closed" && (
                                    <p className="mt-4 rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-600">Ujian sudah ditutup, kamu tidak mengerjakan.</p>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}
