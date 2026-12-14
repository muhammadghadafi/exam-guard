import { useEffect, useState } from "react";
import { Link } from "react-router";
import { CalendarClock, ClipboardList, Clock, Plus, Search, Trash2, Users } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import { formatDate } from "../helpers/formatDate";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import ConfirmModal from "../components/ConfirmModal";
import Pagination from "../components/Pagination";
import StatusBadge from "../components/StatusBadge";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

export default function Exams() {
    const loginUser = JSON.parse(localStorage.getItem("user") || "null");
    const [exams, setExams] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [loading, setLoading] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const [error, setError] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [selectedSubject, setSelectedSubject] = useState("");
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Mengambil data ujian
    async function fetchExams() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get("/exams", {
                params: {
                    search: search || undefined,
                    subjectId: selectedSubject || undefined,
                    page,
                    limit: 9
                }
            });

            setExams(data.exams);
            setNow(Date.now());
            setTotalPages(data.totalPages);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data ujian.");
        } finally {
            setLoading(false);
        }
    }

    // Mengambil data mapel untuk filter
    async function fetchSubjects() {
        try {
            const { data } = await api.get("/subjects");

            setSubjects(data.subjects);
        } catch {
            setSubjects([]);
        }
    }

    useEffect(() => {
        fetchSubjects();
    }, []);

    useEffect(() => {
        fetchExams();
    }, [search, selectedSubject, page]);

    // Mencari berdasarkan judul
    function handleSearch(e) {
        e.preventDefault();
        setPage(1);
        setSearch(searchInput.trim());
    }

    // Menghapus ujian
    async function handleDelete() {
        try {
            setDeleting(true);

            await api.delete(`/exams/${deleteTarget.id}`);

            showNotification("Ujian berhasil dihapus.", "success");
            setDeleteTarget(null);

            if (exams.length === 1 && page > 1) {
                setPage(page - 1);
            } else {
                fetchExams();
            }
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menghapus ujian.");
        } finally {
            setDeleting(false);
        }
    }

    // Status waktu ujian: akan datang / berlangsung / berakhir
    function getStatus(exam) {
        if (now < new Date(exam.startTime).getTime()) {
            return "upcoming";
        }

        if (now > new Date(exam.endTime).getTime()) {
            return "ended";
        }

        return "active";
    }

    return (
        <>
            <title>Ujian · Ujian Online</title>
            {/* Header */}
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Ujian</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {loginUser?.role === "Admin" ? "Semua ujian dari seluruh guru." : "Ujian yang kamu buat."}
                    </p>
                </div>
                <Link
                    to="/exams/add"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-primary-800 dark:bg-primary-600 dark:hover:bg-primary-500"
                >
                    <Plus className="size-4" />
                    Buat Ujian
                </Link>
            </div>

            {/* Filter */}
            <div className="mb-4 grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:grid-cols-[1fr_220px] dark:bg-slate-900 dark:ring-slate-800">
                <form onSubmit={handleSearch} className="relative">
                    <label htmlFor="search" className="sr-only">Cari ujian</label>
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                        id="search"
                        type="search"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Cari judul ujian, tekan Enter"
                        className={`${inputClass} pl-10`}
                    />
                </form>
                <label htmlFor="subject-filter" className="sr-only">Filter mata pelajaran</label>
                <select
                    id="subject-filter"
                    value={selectedSubject}
                    onChange={(e) => {
                        setPage(1);
                        setSelectedSubject(e.target.value);
                    }}
                    className={inputClass}
                >
                    <option value="">Semua mata pelajaran</option>
                    {subjects.map((el) => (
                        <option key={el.id} value={el.id}>{el.name}</option>
                    ))}
                </select>
            </div>

            {loading ? (
                <Loading />
            ) : error ? (
                <ErrorMessage message={error} onRetry={fetchExams} />
            ) : exams.length === 0 ? (
                <EmptyState
                    icon={ClipboardList}
                    title="Belum ada ujian"
                    description={search || selectedSubject ? "Coba ubah kata kunci atau filter." : "Buat ujian pertama, lalu tambahkan soalnya."}
                />
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {exams.map((exam) => (
                            <article key={exam.id} className="group relative flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition hover:shadow-md hover:ring-primary-300 dark:bg-slate-900 dark:ring-slate-800 dark:hover:ring-primary-700">
                                <div className="mb-3 flex items-start justify-between gap-2">
                                    <span className="rounded-lg bg-primary-50 px-2 py-1 text-xs font-semibold text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                                        {exam.Subject?.name || "-"}
                                    </span>
                                    <StatusBadge status={getStatus(exam)} />
                                </div>

                                <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                                    <Link to={`/exams/${exam.id}`} className="after:absolute after:inset-0">
                                        {exam.title}
                                    </Link>
                                </h2>
                                {loginUser?.role === "Admin" && (
                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">oleh {exam.Teacher?.name || "-"}</p>
                                )}

                                <dl className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                                    <div className="flex items-center gap-2">
                                        <CalendarClock className="size-4 shrink-0 text-slate-400" />
                                        <dt className="sr-only">Jadwal</dt>
                                        <dd>{formatDate(exam.startTime)}</dd>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Clock className="size-4 shrink-0 text-slate-400" />
                                        <dt className="sr-only">Durasi</dt>
                                        <dd>{exam.duration} menit</dd>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Users className="size-4 shrink-0 text-slate-400" />
                                        <dt className="sr-only">Kelas</dt>
                                        <dd className="truncate">{exam.Classes?.map((el) => el.name).join(", ") || "-"}</dd>
                                    </div>
                                </dl>

                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget(exam)}
                                    className="relative z-10 mt-4 inline-flex items-center gap-1.5 self-end rounded-lg px-2 py-1.5 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                                    aria-label={`Hapus ${exam.title}`}
                                >
                                    <Trash2 className="size-4" />
                                    Hapus
                                </button>
                            </article>
                        ))}
                    </div>

                    <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
                </>
            )}

            <ConfirmModal
                open={!!deleteTarget}
                title={`Hapus ujian "${deleteTarget?.title}"?`}
                message="Semua soal ikut terhapus. Ujian yang sudah dikerjakan siswa tidak bisa dihapus."
                confirmName="Hapus"
                loading={deleting}
                onConfirm={handleDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </>
    );
}
