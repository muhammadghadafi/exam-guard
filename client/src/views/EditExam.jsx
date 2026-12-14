import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import ExamForm from "../components/ExamForm";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";

export default function EditExam() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [exam, setExam] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    // Mengambil data ujian yang diedit
    async function fetchExam() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get(`/exams/${id}`);

            setExam(data.exam);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data ujian.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchExam();
    }, [id]);

    // Menyimpan perubahan ujian
    async function handleSubmit(e, form) {
        e.preventDefault();

        if (!form.title.trim() || !form.subjectId || !form.startTime || !form.endTime) {
            showNotification("Judul, mata pelajaran, dan jadwal wajib diisi.");
            return;
        }

        if (form.classIds.length === 0) {
            showNotification("Pilih minimal satu kelas peserta.");
            return;
        }

        if (new Date(form.endTime) <= new Date(form.startTime)) {
            showNotification("Batas akhir harus setelah jam mulai.");
            return;
        }

        try {
            setSaving(true);

            await api.put(`/exams/${id}`, {
                title: form.title.trim(),
                subjectId: Number(form.subjectId),
                classIds: form.classIds,
                duration: Number(form.duration),
                startTime: new Date(form.startTime).toISOString(),
                endTime: new Date(form.endTime).toISOString(),
                maxViolation: Number(form.maxViolation),
                isShuffle: form.isShuffle
            });

            showNotification("Ujian berhasil diubah.", "success");
            navigate(`/exams/${id}`);
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal mengubah ujian.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <title>Edit Ujian · Ujian Online</title>
            <div className="mx-auto max-w-3xl">
                <Link to={`/exams/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="mb-6 text-2xl font-bold text-slate-900 dark:text-slate-100">Edit Ujian</h1>

                {loading ? (
                    <Loading />
                ) : error ? (
                    <ErrorMessage message={error} onRetry={fetchExam} />
                ) : (
                    exam && <ExamForm formName="Simpan perubahan" handleSubmit={handleSubmit} exam={exam} loading={saving} cancelPath={`/exams/${id}`} />
                )}
            </div>
        </>
    );
}
