import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft } from "lucide-react";
import api from "../helpers/api";
import { showNotification } from "../helpers/notification";
import ExamForm from "../components/ExamForm";

export default function AddExam() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);

    // Membuat ujian baru, lalu lanjut ke halaman detail untuk isi soal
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
            setLoading(true);

            const { data } = await api.post("/exams", {
                title: form.title.trim(),
                subjectId: Number(form.subjectId),
                classIds: form.classIds,
                duration: Number(form.duration),
                startTime: new Date(form.startTime).toISOString(),
                endTime: new Date(form.endTime).toISOString(),
                maxViolation: Number(form.maxViolation),
                isShuffle: form.isShuffle
            });

            showNotification("Ujian berhasil dibuat, sekarang tambahkan soal.", "success");
            navigate(`/exams/${data.exam.id}`);
        } catch (error) {
            showNotification(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || "Gagal membuat ujian.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <title>Buat Ujian · Ujian Online</title>
            <div className="mx-auto max-w-3xl">
                <Link to="/exams" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="mb-6 text-2xl font-bold text-slate-900 dark:text-slate-100">Buat Ujian</h1>

                <ExamForm formName="Simpan & lanjut isi soal" handleSubmit={handleSubmit} loading={loading} />
            </div>
        </>
    );
}
