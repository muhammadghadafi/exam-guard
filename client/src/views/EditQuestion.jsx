import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import QuestionForm from "../components/QuestionForm";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

export default function EditQuestion() {
    const { id, questionId } = useParams();
    const navigate = useNavigate();
    const [question, setQuestion] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    // Mengambil soal dari daftar soal ujian
    async function fetchQuestion() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get(`/exams/${id}/questions`);
            const foundQuestion = data.questions.find((el) => el.id === Number(questionId));

            if (!foundQuestion) {
                setError("Soal tidak ditemukan.");
                return;
            }

            setQuestion(foundQuestion);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat soal.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchQuestion();
    }, [id, questionId]);

    // Menyimpan perubahan soal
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
            setSaving(true);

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

            await api.put(`/questions/${questionId}`, formData);

            showNotification("Soal berhasil diubah.", "success");
            navigate(`/exams/${id}`);
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal mengubah soal.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <title>Edit Soal · Ujian Online</title>
            <div className="mx-auto max-w-3xl">
                <Link to={`/exams/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="mb-6 text-2xl font-bold text-slate-900 dark:text-slate-100">Edit Soal</h1>

                {loading ? (
                    <Loading />
                ) : error ? (
                    <ErrorMessage message={error} onRetry={fetchQuestion} />
                ) : (
                    question && <QuestionForm formName="Simpan perubahan" handleSubmit={handleSubmit} question={question} loading={saving} cancelPath={`/exams/${id}`} />
                )}
            </div>
        </>
    );
}
