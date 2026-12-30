import { useEffect, useState } from "react";
import { ChevronRight, GraduationCap, LoaderCircle, PenLine, UserCog } from "lucide-react";
import api from "../helpers/api";

const roles = [
    { name: "Siswa", icon: GraduationCap, text: "Kerjakan ujian anti-curang" },
    { name: "Guru", icon: PenLine, text: "Pantau siswa, buat soal, dan beri nilai" },
    { name: "Admin", icon: UserCog, text: "Kelola akun, kelas, dan mapel" }
];

// Khusus versi demo: pilih role, langsung masuk tanpa password
export default function DemoLogin({ onSuccess }) {
    const [isReady, setIsReady] = useState(false);
    const [isSlow, setIsSlow] = useState(false);
    const [loadingRole, setLoadingRole] = useState("");
    const [error, setError] = useState("");

    // Server demo tertidur kalau sepi, jadi dibangunkan begitu halaman login dibuka
    useEffect(() => {
        let isClosed = false;
        let retryTimer = null;
        const slowTimer = setTimeout(() => setIsSlow(true), 3000);

        async function fetchStatus() {
            try {
                await api.get("/");

                setIsReady(true);
            } catch {
                // belum menyala, coba lagi 3 detik kemudian
                if (!isClosed) {
                    retryTimer = setTimeout(fetchStatus, 3000);
                }
            }
        }

        fetchStatus();

        return () => {
            isClosed = true;
            clearTimeout(slowTimer);
            clearTimeout(retryTimer);
        };
    }, []);

    // Masuk sesuai role yang dipilih
    async function handleDemo(role) {
        try {
            setLoadingRole(role);
            setError("");

            const { data } = await api.post("/users/demo-login", { role });

            onSuccess(data);
        } catch (error) {
            setError(error.response?.status === 429 ? "Terlalu banyak percobaan. Coba lagi 15 menit lagi." : "Gagal masuk ke demo, coba lagi.");
        } finally {
            setLoadingRole("");
        }
    }

    return (
        <>
            <div className="mt-6">
                <ul className="space-y-2.5">
                    {roles.map((role) => (
                        <li key={role.name}>
                            <button
                                type="button"
                                onClick={() => handleDemo(role.name)}
                                disabled={!isReady || loadingRole !== ""}
                                className="flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-slate-200 transition hover:bg-primary-50 hover:ring-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700">
                                    <role.icon className="size-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-slate-900">Masuk sebagai {role.name}</span>
                                    <span className="block text-xs text-slate-500">{role.text}</span>
                                </span>
                                {loadingRole === role.name
                                    ? <LoaderCircle className="size-5 shrink-0 animate-spin text-primary-700" />
                                    : <ChevronRight className="size-5 shrink-0 text-slate-400" />}
                            </button>
                        </li>
                    ))}
                </ul>

                {/* Status server */}
                <p className="mt-3 flex items-center gap-2 text-xs text-slate-500" role="status">
                    {isReady ? <span className="size-2 rounded-full bg-emerald-500" /> : <LoaderCircle className="size-3.5 shrink-0 animate-spin" />}
                    {isReady && "Server demo siap."}
                    {!isReady && (isSlow ? "Server demo sedang dinyalakan, tunggu sekitar 1 menit." : "Menghubungkan ke server demo...")}
                </p>

                {/* Pesan error */}
                {error && (
                    <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200" role="alert">
                        {error}
                    </p>
                )}

                {/* Pemisah dengan form login biasa */}
                <p className="mt-5 flex items-center gap-3 text-xs text-slate-500 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
                    atau pakai akun
                </p>
            </div>
        </>
    );
}
