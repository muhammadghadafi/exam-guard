import { useEffect, useState } from "react";
import { Check, Pencil, Plus, School, Trash2, X } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import Button from "../components/Button";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import ConfirmModal from "../components/ConfirmModal";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

export default function Classes() {
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [name, setName] = useState("");
    const [saving, setSaving] = useState(false);
    const [editId, setEditId] = useState(null);
    const [editName, setEditName] = useState("");
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Mengambil data kelas
    async function fetchClasses() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get("/classes");

            setClasses(data.classes);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data kelas.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchClasses();
    }, []);

    // Menambah kelas
    async function handleSubmit(e) {
        e.preventDefault();

        if (!name.trim()) {
            showNotification("Nama kelas wajib diisi.");
            return;
        }

        try {
            setSaving(true);

            const { data } = await api.post("/classes", { name: name.trim() });

            setClasses((previousClasses) => [...previousClasses, data.class].sort((a, b) => a.name.localeCompare(b.name)));
            setName("");
            showNotification("Kelas berhasil ditambahkan.", "success");
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal menambah kelas.");
        } finally {
            setSaving(false);
        }
    }

    // Menyimpan perubahan nama kelas
    async function handleUpdate(id) {
        // cegah simpan dobel (misalnya Enter ditekan berkali-kali)
        if (saving) {
            return;
        }

        if (!editName.trim()) {
            showNotification("Nama kelas wajib diisi.");
            return;
        }

        try {
            setSaving(true);

            const { data } = await api.put(`/classes/${id}`, { name: editName.trim() });

            setClasses((previousClasses) => previousClasses.map((el) => (el.id === id ? data.class : el)));
            setEditId(null);
            showNotification("Kelas berhasil diubah.", "success");
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal mengubah kelas.");
        } finally {
            setSaving(false);
        }
    }

    // Menghapus kelas
    async function handleDelete() {
        try {
            setDeleting(true);

            await api.delete(`/classes/${deleteTarget.id}`);

            setClasses((previousClasses) => previousClasses.filter((el) => el.id !== deleteTarget.id));
            showNotification("Kelas berhasil dihapus.", "success");
            setDeleteTarget(null);
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menghapus kelas.");
        } finally {
            setDeleting(false);
        }
    }

    return (
        <>
            <title>Kelas · Ujian Online</title>
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Kelas</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Daftar kelas untuk mengelompokkan siswa dan peserta ujian.</p>
            </div>

            {/* Form tambah */}
            <form onSubmit={handleSubmit} className="mb-6 flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:flex-row dark:bg-slate-900 dark:ring-slate-800">
                <label htmlFor="class-name" className="sr-only">Nama kelas</label>
                <input
                    id="class-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama kelas baru, contoh: XII IPA 1"
                    className={inputClass}
                />
                <Button buttonName="Tambah" icon={Plus} loading={saving && !editId} className="shrink-0" />
            </form>

            {loading ? (
                <Loading />
            ) : error ? (
                <ErrorMessage message={error} onRetry={fetchClasses} />
            ) : classes.length === 0 ? (
                <EmptyState icon={School} title="Belum ada kelas" description="Tambahkan kelas pertama lewat form di atas." />
            ) : (
                <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
                    {classes.map((el) => (
                        <li key={el.id} className="flex items-center gap-3 px-4 py-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                                <School className="size-5" />
                            </div>

                            {editId === el.id ? (
                                <>
                                    <label htmlFor={`edit-${el.id}`} className="sr-only">Ubah nama kelas</label>
                                    <input
                                        id={`edit-${el.id}`}
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        onKeyDown={(e) => e.key === "Enter" && handleUpdate(el.id)}
                                        className={inputClass}
                                        autoFocus
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleUpdate(el.id)}
                                        disabled={saving}
                                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-white hover:bg-primary-800 disabled:opacity-60"
                                        aria-label="Simpan"
                                    >
                                        <Check className="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEditId(null)}
                                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 ring-1 ring-slate-300 hover:bg-slate-100 dark:ring-slate-700 dark:hover:bg-slate-800"
                                        aria-label="Batal"
                                    >
                                        <X className="size-5" />
                                    </button>
                                </>
                            ) : (
                                <>
                                    <p className="flex-1 font-medium text-slate-800 dark:text-slate-100">{el.name}</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditId(el.id);
                                            setEditName(el.name);
                                        }}
                                        className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-primary-700 dark:hover:bg-slate-800 dark:hover:text-primary-300"
                                        aria-label={`Ubah ${el.name}`}
                                    >
                                        <Pencil className="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeleteTarget(el)}
                                        className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                                        aria-label={`Hapus ${el.name}`}
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <ConfirmModal
                open={!!deleteTarget}
                title={`Hapus kelas ${deleteTarget?.name}?`}
                message="Kelas yang masih punya siswa tidak bisa dihapus."
                confirmName="Hapus"
                loading={deleting}
                onConfirm={handleDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </>
    );
}
