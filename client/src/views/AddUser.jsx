import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import UserForm from "../components/UserForm";

export default function AddUser() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);

    // Menambah pengguna baru
    async function handleSubmit(e, form) {
        e.preventDefault();

        if (!form.name.trim() || !form.username.trim() || !form.password) {
            showNotification("Nama, username, dan password wajib diisi.");
            return;
        }

        if (form.role === "Siswa" && !form.classId) {
            showNotification("Kelas wajib dipilih untuk siswa.");
            return;
        }

        try {
            setLoading(true);

            await api.post("/users", {
                name: form.name.trim(),
                username: form.username.trim(),
                password: form.password,
                role: form.role,
                classId: form.role === "Siswa" ? Number(form.classId) : null
            });

            showNotification("Pengguna berhasil ditambahkan.", "success");
            navigate("/users");
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal menambah pengguna.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <title>Tambah Pengguna · Ujian Online</title>
            <div className="mx-auto max-w-2xl">
                <Link to="/users" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Tambah Pengguna</h1>
                <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400">Untuk menambah banyak siswa sekaligus, pakai Import Excel.</p>

                <UserForm formName="Simpan" handleSubmit={handleSubmit} loading={loading} />
            </div>
        </>
    );
}
