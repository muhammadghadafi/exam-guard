import { useEffect, useState } from "react";
import { Link } from "react-router";
import { FileSpreadsheet, Pencil, Search, Trash2, UserPlus, Users as UsersIcon } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import ConfirmModal from "../components/ConfirmModal";
import Pagination from "../components/Pagination";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

const roleColors = {
    Admin: "bg-accent-100 text-accent-600 dark:bg-amber-950 dark:text-amber-300",
    Guru: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
    Siswa: "bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
};

export default function Users() {
    const loginUser = JSON.parse(localStorage.getItem("user") || "null");
    const [users, setUsers] = useState([]);
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [selectedRole, setSelectedRole] = useState("");
    const [selectedClass, setSelectedClass] = useState("");
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [totalUsers, setTotalUsers] = useState(0);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Mengambil data pengguna sesuai filter
    async function fetchUsers() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get("/users", {
                params: {
                    search: search || undefined,
                    role: selectedRole || undefined,
                    classId: selectedClass || undefined,
                    page,
                    limit: 10
                }
            });

            setUsers(data.users);
            setTotalPages(data.totalPages);
            setTotalUsers(data.totalUsers);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data pengguna.");
        } finally {
            setLoading(false);
        }
    }

    // Mengambil data kelas untuk filter
    async function fetchClasses() {
        try {
            const { data } = await api.get("/classes");

            setClasses(data.classes);
        } catch {
            setClasses([]);
        }
    }

    useEffect(() => {
        fetchClasses();
    }, []);

    useEffect(() => {
        fetchUsers();
    }, [search, selectedRole, selectedClass, page]);

    // Mencari berdasarkan nama / username
    function handleSearch(e) {
        e.preventDefault();
        setPage(1);
        setSearch(searchInput.trim());
    }

    // Menghapus pengguna
    async function handleDelete() {
        try {
            setDeleting(true);

            await api.delete(`/users/${deleteTarget.id}`);

            showNotification("Pengguna berhasil dihapus.", "success");
            setDeleteTarget(null);

            // kalau halaman jadi kosong, mundur satu halaman
            if (users.length === 1 && page > 1) {
                setPage(page - 1);
            } else {
                fetchUsers();
            }
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menghapus pengguna.");
        } finally {
            setDeleting(false);
        }
    }

    const actionButtons = (user) => (
        <>
            <div className="flex items-center gap-1">
                <Link
                    to={`/users/${user.id}/edit`}
                    className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-primary-700 dark:hover:bg-slate-800 dark:hover:text-primary-300"
                    aria-label={`Edit ${user.name}`}
                >
                    <Pencil className="size-4" />
                </Link>
                {loginUser?.id !== user.id && (
                    <button
                        type="button"
                        onClick={() => setDeleteTarget(user)}
                        className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                        aria-label={`Hapus ${user.name}`}
                    >
                        <Trash2 className="size-4" />
                    </button>
                )}
            </div>
        </>
    );

    return (
        <>
            <title>Pengguna · Exam Guard</title>
            {/* Header */}
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Pengguna</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {totalUsers} akun admin, guru, dan siswa.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Link
                        to="/users/import"
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 sm:flex-none dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800"
                    >
                        <FileSpreadsheet className="size-4" />
                        Import Excel
                    </Link>
                    <Link
                        to="/users/add"
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-primary-800 sm:flex-none dark:bg-primary-600 dark:hover:bg-primary-500"
                    >
                        <UserPlus className="size-4" />
                        Tambah
                    </Link>
                </div>
            </div>

            {/* Filter */}
            <div className="mb-4 grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 md:grid-cols-[1fr_160px_180px] dark:bg-slate-900 dark:ring-slate-800">
                <form onSubmit={handleSearch} className="relative">
                    <label htmlFor="search" className="sr-only">Cari pengguna</label>
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                        id="search"
                        type="search"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Cari nama atau username, tekan Enter"
                        className={`${inputClass} pl-10`}
                    />
                </form>
                <label htmlFor="role-filter" className="sr-only">Filter role</label>
                <select
                    id="role-filter"
                    value={selectedRole}
                    onChange={(e) => {
                        setPage(1);
                        setSelectedRole(e.target.value);
                    }}
                    className={inputClass}
                >
                    <option value="">Semua role</option>
                    <option value="Admin">Admin</option>
                    <option value="Guru">Guru</option>
                    <option value="Siswa">Siswa</option>
                </select>
                <label htmlFor="class-filter" className="sr-only">Filter kelas</label>
                <select
                    id="class-filter"
                    value={selectedClass}
                    onChange={(e) => {
                        setPage(1);
                        setSelectedClass(e.target.value);
                    }}
                    className={inputClass}
                >
                    <option value="">Semua kelas</option>
                    {classes.map((el) => (
                        <option key={el.id} value={el.id}>{el.name}</option>
                    ))}
                </select>
            </div>

            {loading ? (
                <Loading />
            ) : error ? (
                <ErrorMessage message={error} onRetry={fetchUsers} />
            ) : users.length === 0 ? (
                <EmptyState
                    icon={UsersIcon}
                    title="Pengguna tidak ditemukan"
                    description={search || selectedRole || selectedClass ? "Coba ubah kata kunci atau filter." : "Tambahkan pengguna atau import siswa dari Excel."}
                />
            ) : (
                <>
                    {/* Tabel (desktop) */}
                    <div className="hidden overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 md:block dark:bg-slate-900 dark:ring-slate-800">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:bg-slate-800/50 dark:text-slate-400">
                                <tr>
                                    <th className="px-5 py-3">Nama</th>
                                    <th className="px-5 py-3">Username / NIS</th>
                                    <th className="px-5 py-3">Role</th>
                                    <th className="px-5 py-3">Kelas</th>
                                    <th className="px-5 py-3"><span className="sr-only">Aksi</span></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                {users.map((user) => (
                                    <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-100">
                                            {user.name}
                                            {loginUser?.id === user.id && <span className="ml-2 text-xs text-slate-400">(kamu)</span>}
                                        </td>
                                        <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{user.username}</td>
                                        <td className="px-5 py-3">
                                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${roleColors[user.role]}`}>{user.role}</span>
                                        </td>
                                        <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{user.Class?.name || "-"}</td>
                                        <td className="px-5 py-2">
                                            <div className="flex justify-end">{actionButtons(user)}</div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Kartu (HP) */}
                    <ul className="space-y-3 md:hidden">
                        {users.map((user) => (
                            <li key={user.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{user.name}</p>
                                    <p className="truncate text-sm text-slate-500 dark:text-slate-400">
                                        {user.username}{user.Class?.name ? ` · ${user.Class.name}` : ""}
                                    </p>
                                    <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleColors[user.role]}`}>{user.role}</span>
                                </div>
                                {actionButtons(user)}
                            </li>
                        ))}
                    </ul>

                    <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
                </>
            )}

            <ConfirmModal
                open={!!deleteTarget}
                title={`Hapus ${deleteTarget?.name}?`}
                message={deleteTarget?.role === "Siswa"
                    ? "Akun akan dihapus permanen, termasuk semua jawaban dan nilai ujiannya."
                    : "Akun akan dihapus permanen. Guru yang masih punya ujian tidak bisa dihapus."}
                confirmName="Hapus"
                loading={deleting}
                onConfirm={handleDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </>
    );
}
