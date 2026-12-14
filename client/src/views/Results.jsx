import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, BarChart3, Download, Eye, PenLine, ShieldAlert } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import { downloadFile } from "../helpers/downloadFile";
import Button from "../components/Button";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import ScoreChart from "../components/ScoreChart";

const inputClass = "h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

export default function Results() {
    const { id } = useParams();
    const [exam, setExam] = useState(null);
    const [summary, setSummary] = useState(null);
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [sortBy, setSortBy] = useState("name");
    const [downloading, setDownloading] = useState(false);

    // Mengambil hasil ujian
    async function fetchResults() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get(`/exams/${id}/results`);

            setExam(data.exam);
            setSummary(data.summary);
            setResults(data.results);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat hasil ujian.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchResults();
    }, [id]);

    // Unduh nilai semua siswa ke Excel
    async function handleExport() {
        try {
            setDownloading(true);

            const response = await api.get(`/exams/${id}/results/export`, { responseType: "blob" });

            downloadFile(response, "nilai-ujian.xlsx");
        } catch {
            showNotification("Gagal mengunduh nilai.");
        } finally {
            setDownloading(false);
        }
    }

    if (loading) {
        return <Loading />;
    }

    if (error) {
        return <ErrorMessage message={error} onRetry={fetchResults} />;
    }

    if (!exam) {
        return null;
    }

    const finishedScores = results.filter((el) => el.status === "finished").map((el) => el.score);
    const totalPendingEssay = results.reduce((total, el) => total + el.pendingEssay, 0);
    const sortedResults = [...results].sort((a, b) => {
        if (sortBy === "score") {
            return (b.score ?? -1) - (a.score ?? -1);
        }

        return a.Student.name.localeCompare(b.Student.name);
    });

    const stats = [
        { label: "Selesai", value: summary.totalFinished },
        { label: "Rata-rata", value: summary.average },
        { label: "Tertinggi", value: summary.highest },
        { label: "Terendah", value: summary.lowest }
    ];

    return (
        <>
            <title>{`Hasil ${exam.title} · Ujian Online`}</title>
            <Link to={`/exams/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                <ArrowLeft className="size-4" />
                Detail ujian
            </Link>

            {/* Header */}
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Hasil Ujian</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{exam.title}</p>
                </div>
                <Button buttonName="Export Excel" type="button" variant="secondary" icon={Download} loading={downloading} onClick={handleExport} />
            </div>

            {totalPendingEssay > 0 && (
                <div className="mb-4 flex items-start gap-3 rounded-2xl bg-accent-100 p-4 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:ring-amber-900">
                    <PenLine className="mt-0.5 size-5 shrink-0" />
                    <p>Ada <b>{totalPendingEssay} jawaban essay</b> yang belum dinilai. Nilai siswa tersebut masih bisa naik setelah essay dinilai.</p>
                </div>
            )}

            {/* Statistik + grafik */}
            <div className="mb-6 grid gap-4 lg:grid-cols-[280px_1fr]">
                <div className="grid grid-cols-2 gap-3">
                    {stats.map((stat) => (
                        <div key={stat.label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                            <p className="mt-1 text-3xl font-bold text-slate-900 tabular-nums dark:text-slate-100">{stat.value}</p>
                        </div>
                    ))}
                </div>
                <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                    <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">Sebaran nilai</h2>
                    {finishedScores.length > 0 ? (
                        <ScoreChart scores={finishedScores} />
                    ) : (
                        <p className="flex h-64 items-center justify-center text-sm text-slate-500">Grafik muncul setelah ada siswa yang selesai.</p>
                    )}
                </section>
            </div>

            {/* Daftar nilai */}
            <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Nilai siswa</h2>
                <label htmlFor="sort" className="sr-only">Urutkan</label>
                <select id="sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={inputClass}>
                    <option value="name">Urut nama</option>
                    <option value="score">Nilai tertinggi</option>
                </select>
            </div>

            {results.length === 0 ? (
                <EmptyState icon={BarChart3} title="Belum ada yang mengerjakan" description="Nilai muncul setelah siswa mulai mengerjakan ujian." />
            ) : (
                <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                    <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:bg-slate-800/50 dark:text-slate-400">
                            <tr>
                                <th className="px-5 py-3">Siswa</th>
                                <th className="px-5 py-3">Kelas</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3">Pelanggaran</th>
                                <th className="px-5 py-3 text-right">Nilai</th>
                                <th className="px-5 py-3"><span className="sr-only">Aksi</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {sortedResults.map((result) => (
                                <tr key={result.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                    <td className="px-5 py-3">
                                        <p className="font-medium text-slate-800 dark:text-slate-100">{result.Student?.name}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">{result.Student?.username}</p>
                                    </td>
                                    <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{result.Student?.Class?.name || "-"}</td>
                                    <td className="px-5 py-3">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <StatusBadge status={result.status} />
                                            {result.pendingEssay > 0 && (
                                                <span className="rounded-full bg-accent-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                                    {result.pendingEssay} essay belum dinilai
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-5 py-3">
                                        <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${result.violationCount > 0 ? "text-red-600 dark:text-red-400" : "text-slate-400"}`}>
                                            <ShieldAlert className="size-4" />
                                            {result.violationCount}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3 text-right text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                                        {result.status === "finished" ? result.score : "-"}
                                    </td>
                                    <td className="px-5 py-2 text-right">
                                        <Link
                                            to={`/attempts/${result.id}`}
                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-950"
                                        >
                                            <Eye className="size-4" />
                                            {result.pendingEssay > 0 ? "Nilai essay" : "Jawaban"}
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </>
    );
}
