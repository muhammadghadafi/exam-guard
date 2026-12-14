import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import QuestionForm from "../components/QuestionForm";

export default function AddQuestion() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);

    // Menambah soal (pakai FormData karena bisa ada gambar)
    async function handleSubmit(e, form) {
        e.preventDefault();

        if (!form.text.trim()) {
            showNotification("Pertanyaan wajib diisi.");
            return;
        }

        if (form.type === "pg") {
            if (!form.optionA.trim() || !form.optionB.trim() || !form.optionC.trim() || !form.optionD.trim()) {
                showNotification("Pilihan A sampai D wajib diisi.");
                return;
            }

            if (!form.correctAnswer || !form[`option${form.correctAnswer}`].trim()) {
                showNotification("Pilih kunci jawaban yang ada isinya.");
                return;
            }
        }

        try {
            setLoading(true);

            const formData = new FormData();
            formData.append("type", form.type);
            formData.append("text", form.text.trim());
            formData.append("point", form.point);

            if (form.type === "pg") {
                ["A", "B", "C", "D", "E"].forEach((key) => formData.append(`option${key}`, form[`option${key}`].trim()));
                formData.append("correctAnswer", form.correctAnswer);
            }

            if (form.image) {
                formData.append("image", form.image);
            }

            await api.post(`/exams/${id}/questions`, formData);

            showNotification("Soal berhasil ditambahkan.", "success");
            navigate(`/exams/${id}`);
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal menambah soal.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <title>Tambah Soal · Ujian Online</title>
            <div className="mx-auto max-w-3xl">
                <Link to={`/exams/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="mb-6 text-2xl font-bold text-slate-900 dark:text-slate-100">Tambah Soal</h1>

                <QuestionForm formName="Simpan soal" handleSubmit={handleSubmit} loading={loading} cancelPath={`/exams/${id}`} />
            </div>
        </>
    );
}
