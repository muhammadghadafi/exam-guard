import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Eye, LockOpen, RotateCw, Search, ShieldAlert, Users, Wifi, WifiOff } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import { formatTime } from "../helpers/formatDate";
import { socket } from "../socket/socket";
import isDemo from "../constants/isDemo";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

const summaryCards = [
    { status: "notStarted", label: "Belum mulai", className: "text-slate-700 dark:text-slate-200" },
    { status: "ongoing", label: "Mengerjakan", className: "text-sky-700 dark:text-sky-300" },
    { status: "locked", label: "Terkunci", className: "text-red-600 dark:text-red-400" },
    { status: "finished", label: "Selesai", className: "text-primary-700 dark:text-primary-300" }
];

export default function Monitor() {
    const { id } = useParams();
    const [exam, setExam] = useState(null);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [isConnected, setIsConnected] = useState(false);
    const [search, setSearch] = useState("");
    const [selectedClass, setSelectedClass] = useState("");
    const [selectedStatus, setSelectedStatus] = useState("");
    const [unlockingId, setUnlockingId] = useState(null);
    const studentsRef = useRef([]);

    useEffect(() => {
        studentsRef.current = students;
    }, [students]);

    // Mengambil data monitor. isRefresh = muat ulang diam-diam tanpa loading besar
    async function fetchMonitor(isRefresh = false) {
        try {
            if (!isRefresh) {
                setLoading(true);
            }

            setError("");

            const { data } = await api.get(`/exams/${id}/monitor`);

            // siswa yang terkunci saat socket putus (atau di versi demo yang tanpa socket) dicari dari data terbaru
            if (isRefresh) {
                data.students.forEach((el) => {
                    const student = studentsRef.current.find((oldStudent) => oldStudent.id === el.id);

                    if (student && student.attempt?.status !== "locked" && el.attempt?.status === "locked") {
                        showNotification(`${el.name} terkunci karena keluar halaman.`, "warning");
                    }
                });
            }

            setExam(data.exam);
            setStudents(data.students);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data monitor.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchMonitor();
    }, [id]);

    // Realtime: dengarkan perubahan status siswa lewat socket
    useEffect(() => {
        // hosting demo tidak cocok untuk socket yang tersambung terus, jadi memakai muat ulang di bawah
        if (isDemo) {
            return;
        }

        function handleConnect() {
            setIsConnected(true);
            socket.emit("monitor:join", Number(id));
        }

        // perubahan selama socket putus tidak dikirim ulang server, jadi data terbaru diambil begitu tersambung
        function handleJoined() {
            fetchMonitor(true);
        }

        function handleDisconnect() {
            setIsConnected(false);
        }

        function handleAttemptUpdate(data) {
            if (data.examId !== Number(id)) {
                return;
            }

            const student = studentsRef.current.find((el) => el.id === data.studentId);

            if (data.status === "locked" && student?.attempt?.status !== "locked") {
                showNotification(`${student?.name || "Siswa"} terkunci karena keluar halaman.`, "warning");
            }

            setStudents((oldValue) => oldValue.map((el) => (el.id === data.studentId ? { ...el, attempt: { ...el.attempt, ...data } } : el)));
        }

        function handleMonitorError(data) {
            showNotification(data?.message || "Gagal terhubung ke monitor.");
        }

        socket.auth = { access_token: localStorage.getItem("token") };
        socket.on("connect", handleConnect);
        socket.on("monitor:joined", handleJoined);
        socket.on("disconnect", handleDisconnect);
        socket.on("connect_error", handleDisconnect);
        socket.on("attempt:update", handleAttemptUpdate);
        socket.on("monitor:error", handleMonitorError);
        socket.connect();

        return () => {
            socket.emit("monitor:leave", Number(id));
            socket.off("connect", handleConnect);
            socket.off("monitor:joined", handleJoined);
            socket.off("disconnect", handleDisconnect);
            socket.off("connect_error", handleDisconnect);
            socket.off("attempt:update", handleAttemptUpdate);
            socket.off("monitor:error", handleMonitorError);
            socket.disconnect();
        };
    }, [id]);

    // Kalau socket putus, muat ulang otomatis tiap 30 detik (versi demo tiap 5 detik, selama tab-nya dilihat)
    useEffect(() => {
        if (isConnected) {
            return;
        }

        const timer = setInterval(() => {
            if (isDemo && document.hidden) {
                return;
            }

            fetchMonitor(true);
        }, isDemo ? 5000 : 30000);

        return () => clearInterval(timer);
    }, [isConnected, id]);

    // Membuka kunci ujian siswa
    async function handleUnlock(student) {
        try {
            setUnlockingId(student.attempt.id);

            const { data } = await api.patch(`/attempts/${student.attempt.id}/unlock`);

            setStudents((oldValue) => oldValue.map((el) => (el.id === student.id ? { ...el, attempt: { ...el.attempt, status: data.attempt.status } } : el)));

            if (data.attempt.status === "finished") {
                showNotification(`Waktu ${student.name} sudah habis, ujiannya langsung diselesaikan.`, "warning");
            } else {
                showNotification(`Kunci ${student.name} dibuka. Minta siswa menekan "Cek lagi".`, "success");
            }
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal membuka kunci.");
        } finally {
            setUnlockingId(null);
        }
    }

    if (loading && !exam) {
        return <Loading />;
    }

    if (error && !exam) {
        return <ErrorMessage message={error} onRetry={() => fetchMonitor()} />;
    }

    if (!exam) {
        return null;
    }

    // Ringkasan dihitung dari data terbaru (ikut berubah saat ada update realtime)
    const summary = { notStarted: 0, ongoing: 0, locked: 0, finished: 0 };
    students.forEach((el) => {
        summary[el.attempt?.status || "notStarted"]++;
    });

    const keyword = search.trim().toLowerCase();
    const filteredStudents = students.filter((el) => {
        const status = el.attempt?.status || "notStarted";

        return (!keyword || el.name.toLowerCase().includes(keyword) || el.username.toLowerCase().includes(keyword))
            && (!selectedClass || el.Class?.id === Number(selectedClass))
            && (!selectedStatus || status === selectedStatus);
    });

    const unlockButton = (student) => (
        <>
            <button
                type="button"
                onClick={() => handleUnlock(student)}
                disabled={unlockingId === student.attempt.id}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
                <LockOpen className="size-4" />
                Buka kunci
            </button>
        </>
    );

    const detailLink = (student) => (
        <>
            <Link
                to={`/attempts/${student.attempt.id}`}
                className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-primary-700 dark:hover:bg-slate-800 dark:hover:text-primary-300"
                aria-label={`Lihat jawaban ${student.name}`}
            >
                <Eye className="size-4" />
            </Link>
        </>
    );

    return (
        <>
            <title>{`Monitor ${exam.title} · Exam Guard`}</title>
            <Link to={`/exams/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                <ArrowLeft className="size-4" />
                Detail ujian
            </Link>

            {/* Header */}
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Monitor Ujian</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{exam.title}</p>
                </div>
                <div className="flex items-center gap-2">
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${isConnected || isDemo
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}
                    >
                        {isConnected || isDemo ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
                        {isConnected && "Realtime"}
                        {!isConnected && (isDemo ? "Diperbarui tiap 5 detik" : "Offline, muat ulang tiap 30 detik")}
                    </span>
                    <button
                        type="button"
                        onClick={() => fetchMonitor(true)}
                        className="inline-flex size-10 items-center justify-center rounded-xl text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
                        aria-label="Muat ulang"
                    >
                        <RotateCw className="size-4" />
                    </button>
                </div>
            </div>

            {/* Ringkasan (klik untuk filter) */}
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {summaryCards.map((card) => (
                    <button
                        key={card.status}
                        type="button"
                        onClick={() => setSelectedStatus(selectedStatus === card.status ? "" : card.status)}
                        aria-pressed={selectedStatus === card.status}
                        className={`rounded-2xl bg-white p-4 text-left ring-1 transition hover:ring-primary-300 dark:bg-slate-900 ${selectedStatus === card.status
                            ? "ring-2 ring-primary-600 dark:ring-primary-500"
                            : "ring-slate-200 dark:ring-slate-800"}`}
                    >
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                        <p className={`mt-1 text-3xl font-bold tabular-nums ${card.className}`}>{summary[card.status]}</p>
                    </button>
                ))}
            </div>

            {/* Filter */}
            <div className="mb-4 grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:grid-cols-[1fr_200px] dark:bg-slate-900 dark:ring-slate-800">
                <div className="relative">
                    <label htmlFor="search" className="sr-only">Cari siswa</label>
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                        id="search"
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Cari nama atau NIS"
                        className={`${inputClass} pl-10`}
                    />
                </div>
                <label htmlFor="class-filter" className="sr-only">Filter kelas</label>
                <select id="class-filter" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className={inputClass}>
                    <option value="">Semua kelas</option>
                    {exam.Classes?.map((el) => (
                        <option key={el.id} value={el.id}>{el.name}</option>
                    ))}
                </select>
            </div>

            {filteredStudents.length === 0 ? (
                <EmptyState icon={Users} title="Tidak ada siswa" description={students.length ? "Coba ubah filter." : "Belum ada siswa di kelas peserta."} />
            ) : (
                <>
                    {/* Tabel (desktop) */}
                    <div className="hidden overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 md:block dark:bg-slate-900 dark:ring-slate-800">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:bg-slate-800/50 dark:text-slate-400">
                                <tr>
                                    <th className="px-5 py-3">Siswa</th>
                                    <th className="px-5 py-3">Kelas</th>
                                    <th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3">Pelanggaran</th>
                                    <th className="px-5 py-3">Mulai</th>
                                    <th className="px-5 py-3">Selesai</th>
                                    <th className="px-5 py-3"><span className="sr-only">Aksi</span></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                {filteredStudents.map((student) => {
                                    const status = student.attempt?.status || "notStarted";

                                    return (
                                        <tr key={student.id} className={status === "locked" ? "bg-red-50/60 dark:bg-red-950/30" : ""}>
                                            <td className="px-5 py-3">
                                                <p className="font-medium text-slate-800 dark:text-slate-100">{student.name}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{student.username}</p>
                                            </td>
                                            <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{student.Class?.name || "-"}</td>
                                            <td className="px-5 py-3"><StatusBadge status={status} /></td>
                                            <td className="px-5 py-3">
                                                <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${student.attempt?.violationCount > 0 ? "text-red-600 dark:text-red-400" : "text-slate-400"}`}>
                                                    <ShieldAlert className="size-4" />
                                                    {student.attempt?.violationCount || 0}/{exam.maxViolation}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3 text-slate-600 tabular-nums dark:text-slate-400">{formatTime(student.attempt?.startedAt)}</td>
                                            <td className="px-5 py-3 text-slate-600 tabular-nums dark:text-slate-400">{formatTime(student.attempt?.finishedAt)}</td>
                                            <td className="px-5 py-2">
                                                <div className="flex items-center justify-end gap-1">
                                                    {status === "locked" && unlockButton(student)}
                                                    {student.attempt && detailLink(student)}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Kartu (HP) */}
                    <ul className="space-y-3 md:hidden">
                        {filteredStudents.map((student) => {
                            const status = student.attempt?.status || "notStarted";

                            return (
                                <li
                                    key={student.id}
                                    className={`rounded-2xl p-4 ring-1 ${status === "locked"
                                        ? "bg-red-50 ring-red-200 dark:bg-red-950/40 dark:ring-red-900"
                                        : "bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"}`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{student.name}</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{student.username} · {student.Class?.name || "-"}</p>
                                        </div>
                                        <StatusBadge status={status} />
                                    </div>
                                    <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                                        <span className={`inline-flex items-center gap-1 font-semibold ${student.attempt?.violationCount > 0 ? "text-red-600 dark:text-red-400" : ""}`}>
                                            <ShieldAlert className="size-3.5" />
                                            {student.attempt?.violationCount || 0}/{exam.maxViolation}
                                        </span>
                                        {student.attempt?.startedAt && <span>Mulai {formatTime(student.attempt.startedAt)}</span>}
                                        <div className="ml-auto flex items-center gap-1">
                                            {status === "locked" && unlockButton(student)}
                                            {student.attempt && detailLink(student)}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </>
    );
}
