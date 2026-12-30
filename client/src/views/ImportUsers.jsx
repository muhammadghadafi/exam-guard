import { useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, CircleCheck, Download, FileSpreadsheet, TriangleAlert, Upload, X } from "lucide-react";
import api from "../helpers/api";
import isDemo from "../constants/isDemo";
import { showNotification } from "../helpers/notification";
import { downloadFile } from "../helpers/downloadFile";
import Button from "../components/Button";

const maxFileSize = 2 * 1024 * 1024;

export default function ImportUsers() {
    const fileInput = useRef(null);
    const [file, setFile] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const [loading, setLoading] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState(null);
    const [totalImported, setTotalImported] = useState(0);

    // Memilih file, hanya .xlsx maksimal 2MB
    function handleFile(selectedFile) {
        if (!selectedFile) {
            return;
        }

        if (!selectedFile.name.toLowerCase().endsWith(".xlsx")) {
            showNotification("File harus berformat .xlsx");
            return;
        }

        if (selectedFile.size > maxFileSize) {
            showNotification("Ukuran file maksimal 2MB.");
            return;
        }

        setFile(selectedFile);
        setError(null);
        setTotalImported(0);
    }

    // Mengunduh template Excel
    async function handleDownloadTemplate() {
        try {
            setDownloading(true);

            const response = await api.get("/users/import/template", { responseType: "blob" });

            downloadFile(response, "template-import-siswa.xlsx");
        } catch {
            showNotification("Gagal mengunduh template.");
        } finally {
            setDownloading(false);
        }
    }

    // Upload Excel, kalau berhasil langsung unduh kartu login
    async function handleSubmit(e) {
        e.preventDefault();

        if (!file) {
            showNotification("Pilih file Excel dulu.");
            return;
        }

        try {
            setLoading(true);
            setError(null);

            const formData = new FormData();
            formData.append("file", file);

            const response = await api.post("/users/import", formData, { responseType: "blob" });

            downloadFile(response, "kartu-login.xlsx");
            setTotalImported(Number(response.headers["x-total-imported"]) || 0);
            setFile(null);
            fileInput.current.value = "";
            showNotification("Import berhasil, kartu login sudah diunduh.", "success");
        } catch (error) {
            // response error berupa blob, ubah dulu ke JSON
            let data = null;

            try {
                data = JSON.parse(await error.response?.data?.text());
            } catch {
                data = null;
            }

            setError({
                message: data?.message || "Import gagal, coba lagi.",
                errors: data?.errors || []
            });
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <title>Import Siswa · Exam Guard</title>
            <div className="mx-auto max-w-3xl">
                <Link to="/users" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-primary-700 dark:text-slate-400 dark:hover:text-primary-300">
                    <ArrowLeft className="size-4" />
                    Kembali
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Import Siswa dari Excel</h1>
                <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400">Tambah banyak akun siswa sekaligus, maksimal {isDemo ? 30 : 500} baris per file.</p>

                <div className="space-y-4">
                    {/* Langkah 1 */}
                    <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:flex-row sm:items-center dark:bg-slate-900 dark:ring-slate-800">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-sm font-bold text-white">1</span>
                        <div className="flex-1">
                            <h2 className="font-semibold text-slate-800 dark:text-slate-100">Unduh dan isi template</h2>
                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                Kolom: NIS, Nama, Kelas (harus sama persis dengan nama kelas), Password. Password boleh kosong, nanti dibuat acak. Hapus baris contoh sebelum upload.
                            </p>
                        </div>
                        <Button buttonName="Template" type="button" variant="secondary" icon={Download} loading={downloading} onClick={handleDownloadTemplate} />
                    </section>

                    {/* Langkah 2 */}
                    <form onSubmit={handleSubmit} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                        <div className="mb-4 flex items-center gap-4">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-sm font-bold text-white">2</span>
                            <div>
                                <h2 className="font-semibold text-slate-800 dark:text-slate-100">Upload file</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Format .xlsx, maksimal 2MB.</p>
                            </div>
                        </div>

                        {/* Area upload */}
                        <label
                            htmlFor="file"
                            onDragOver={(e) => {
                                e.preventDefault();
                                setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setIsDragging(false);
                                handleFile(e.dataTransfer.files[0]);
                            }}
                            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${isDragging
                                ? "border-primary-500 bg-primary-50 dark:bg-primary-950"
                                : "border-slate-300 hover:border-primary-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"}`}
                        >
                            <Upload className="mb-3 size-8 text-primary-600 dark:text-primary-400" />
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Klik untuk pilih file atau tarik ke sini</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">.xlsx</p>
                            <input
                                id="file"
                                ref={fileInput}
                                type="file"
                                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                onChange={(e) => handleFile(e.target.files[0])}
                                className="sr-only"
                            />
                        </label>

                        {/* File terpilih */}
                        {file && (
                            <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
                                <FileSpreadsheet className="size-6 shrink-0 text-emerald-600" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{file.name}</p>
                                    <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFile(null);
                                        fileInput.current.value = "";
                                    }}
                                    className="inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    aria-label="Hapus file"
                                >
                                    <X className="size-4" />
                                </button>
                            </div>
                        )}

                        <Button buttonName={loading ? "Mengimport..." : "Import sekarang"} icon={Upload} loading={loading} disabled={!file} className="mt-4 w-full" />
                    </form>

                    {/* Hasil berhasil */}
                    {totalImported > 0 && (
                        <section className="flex gap-4 rounded-2xl bg-primary-50 p-5 ring-1 ring-primary-200 dark:bg-primary-950 dark:ring-primary-800">
                            <CircleCheck className="size-6 shrink-0 text-primary-700 dark:text-primary-300" />
                            <div>
                                <h2 className="font-semibold text-primary-900 dark:text-primary-100">{totalImported} siswa berhasil diimport</h2>
                                <p className="mt-1 text-sm text-primary-800 dark:text-primary-200">
                                    File kartu login (NIS + password) sudah terunduh. Simpan baik-baik dan bagikan ke siswa, password tidak bisa dilihat lagi dari aplikasi.
                                </p>
                                <Link to="/users" className="mt-3 inline-block text-sm font-semibold text-primary-700 underline dark:text-primary-300">
                                    Lihat daftar pengguna
                                </Link>
                            </div>
                        </section>
                    )}

                    {/* Hasil gagal */}
                    {error && (
                        <section className="rounded-2xl bg-red-50 p-5 ring-1 ring-red-200 dark:bg-red-950/40 dark:ring-red-900/60" role="alert">
                            <div className="flex gap-4">
                                <TriangleAlert className="size-6 shrink-0 text-red-600 dark:text-red-300" />
                                <div>
                                    <h2 className="font-semibold text-red-800 dark:text-red-200">Import gagal, tidak ada data yang disimpan</h2>
                                    <p className="mt-1 text-sm text-red-700 dark:text-red-300">{error.message}</p>
                                </div>
                            </div>

                            {error.errors.length > 0 && (
                                <div className="mt-4 max-h-72 overflow-auto rounded-xl bg-white ring-1 ring-red-200 dark:bg-slate-900 dark:ring-red-900/60">
                                    <table className="w-full text-left text-sm">
                                        <thead className="sticky top-0 bg-red-100 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">
                                            <tr>
                                                <th className="w-24 px-4 py-2">Baris</th>
                                                <th className="px-4 py-2">Masalah</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-red-100 dark:divide-red-900/40">
                                            {error.errors.map((el, index) => (
                                                <tr key={index}>
                                                    <td className="px-4 py-2 font-semibold text-slate-700 dark:text-slate-200">{el.row}</td>
                                                    <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{el.message}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    )}
                </div>
            </div>
        </>
    );
}
