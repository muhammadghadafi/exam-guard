import { Link } from "react-router";
import { House } from "lucide-react";

export default function NotFound() {
    return (
        <>
            <title>Halaman tidak ditemukan · Ujian Online</title>
            <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center">
                <div className="max-w-md">
                    <p className="font-mono text-8xl font-bold text-primary-200 sm:text-9xl">404</p>
                    <h1 className="mt-4 text-2xl font-bold text-slate-900">Halaman tidak ditemukan</h1>
                    <p className="mt-2 text-slate-500">
                        Alamat yang kamu buka tidak ada atau sudah dipindah. Kembali ke halaman utama untuk melanjutkan.
                    </p>
                    <Link
                        to="/"
                        className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary-700 px-6 text-sm font-semibold text-white shadow-sm hover:bg-primary-800"
                    >
                        <House className="size-4" />
                        Kembali ke beranda
                    </Link>
                </div>
            </main>
        </>
    );
}
