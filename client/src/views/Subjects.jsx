import { useEffect, useState } from "react";
import { BookOpen, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import Button from "../components/Button";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";
import ConfirmModal from "../components/ConfirmModal";

const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-primary-900";

export default function Subjects() {
    const [subjects, setSubjects] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [name, setName] = useState("");
    const [saving, setSaving] = useState(false);
    const [editId, setEditId] = useState(null);
    const [editName, setEditName] = useState("");
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Mengambil data mata pelajaran
    async function fetchSubjects() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get("/subjects");

            setSubjects(data.subjects);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data mata pelajaran.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchSubjects();
    }, []);

    // Menambah mata pelajaran
    async function handleSubmit(e) {
        e.preventDefault();

        if (!name.trim()) {
            showNotification("Nama mata pelajaran wajib diisi.");
            return;
        }

        try {
            setSaving(true);

            const { data } = await api.post("/subjects", { name: name.trim() });

            setSubjects((previousSubjects) => [...previousSubjects, data.subject].sort((a, b) => a.name.localeCompare(b.name)));
            setName("");
            showNotification("Mata pelajaran berhasil ditambahkan.", "success");
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal menambah mata pelajaran.");
        } finally {
            setSaving(false);
        }
    }

    // Menyimpan perubahan nama mata pelajaran
    async function handleUpdate(id) {
        // cegah simpan dobel (misalnya Enter ditekan berkali-kali)
        if (saving) {
            return;
        }

        if (!editName.trim()) {
            showNotification("Nama mata pelajaran wajib diisi.");
            return;
        }

        try {
            setSaving(true);

            const { data } = await api.put(`/subjects/${id}`, { name: editName.trim() });

            setSubjects((previousSubjects) => previousSubjects.map((el) => (el.id === id ? data.subject : el)));
            setEditId(null);
            showNotification("Mata pelajaran berhasil diubah.", "success");
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal mengubah mata pelajaran.");
        } finally {
            setSaving(false);
        }
    }

    // Menghapus mata pelajaran
    async function handleDelete() {
        try {
            setDeleting(true);

            await api.delete(`/subjects/${deleteTarget.id}`);

            setSubjects((previousSubjects) => previousSubjects.filter((el) => el.id !== deleteTarget.id));
            showNotification("Mata pelajaran berhasil dihapus.", "success");
            setDeleteTarget(null);
        } catch (error) {
            showNotification(error.response?.data?.message || "Gagal menghapus mata pelajaran.");
        } finally {
            setDeleting(false);
        }
    }

    return (
        <>
            <title>Mata Pelajaran · Ujian Online</title>
            {/* Header */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Mata Pelajaran</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Daftar mata pelajaran yang dipakai saat membuat ujian.</p>
            </div>

            {/* Form tambah */}
            <form onSubmit={handleSubmit} className="mb-6 flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:flex-row dark:bg-slate-900 dark:ring-slate-800">
                <label htmlFor="subject-name" className="sr-only">Nama mata pelajaran</label>
                <input
                    id="subject-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama mata pelajaran baru, contoh: Matematika"
                    className={inputClass}
                />
                <Button buttonName="Tambah" icon={Plus} loading={saving && !editId} className="shrink-0" />
            </form>

            {loading ? (
                <Loading />
            ) : error ? (
                <ErrorMessage message={error} onRetry={fetchSubjects} />
            ) : subjects.length === 0 ? (
                <EmptyState icon={BookOpen} title="Belum ada mata pelajaran" description="Tambahkan mata pelajaran pertama lewat form di atas." />
            ) : (
                <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
                    {subjects.map((el) => (
                        <li key={el.id} className="flex items-center gap-3 px-4 py-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                                <BookOpen className="size-5" />
                            </div>

                            {editId === el.id ? (
                                <>
                                    <label htmlFor={`edit-${el.id}`} className="sr-only">Ubah nama mata pelajaran</label>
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
                title={`Hapus mata pelajaran ${deleteTarget?.name}?`}
                message="Mata pelajaran yang sudah dipakai ujian tidak bisa dihapus."
                confirmName="Hapus"
                loading={deleting}
                onConfirm={handleDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </>
    );
}
