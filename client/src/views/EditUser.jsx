import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import UserForm from "../components/UserForm";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

export default function EditUser() {
    const { id } = useParams();
    const navigate = useNavigate();
    const loginUser = JSON.parse(localStorage.getItem("user") || "null");
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    // Mengambil data pengguna yang diedit
    async function fetchUser() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get(`/users/${id}`);

            setUser(data.user);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data pengguna.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchUser();
    }, [id]);

    // Menyimpan perubahan pengguna
    async function handleSubmit(e, form) {
        e.preventDefault();

        if (!form.name.trim() || !form.username.trim()) {
            showNotification("Nama dan username wajib diisi.");
            return;
        }

        if (form.role === "Siswa" && !form.classId) {
            showNotification("Kelas wajib dipilih untuk siswa.");
            return;
        }

        try {
            setSaving(true);

            await api.put(`/users/${id}`, {
                name: form.name.trim(),
                username: form.username.trim(),
                password: form.password,
                role: form.role,
                classId: form.role === "Siswa" ? Number(form.classId) : null
            });

            showNotification("Pengguna berhasil diubah.", "success");
            navigate("/users");
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal mengubah pengguna.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <title>Edit Pengguna · Ujian Online</title>
            <div className="mx-auto max-w-2xl">
                <Link to="/users" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Edit Pengguna</h1>
                <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400">Isi password baru hanya kalau ingin mereset password.</p>

                {loading ? (
                    <Loading />
                ) : error ? (
                    <ErrorMessage message={error} onRetry={fetchUser} />
                ) : (
                    user && (
                        <UserForm
                            formName="Simpan perubahan"
                            handleSubmit={handleSubmit}
                            user={user}
                            loading={saving}
                            isSelf={loginUser?.id === user.id}
                        />
                    )
                )}
            </div>
        </>
    );
}
