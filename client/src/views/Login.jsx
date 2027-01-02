import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Eye, EyeOff, LockKeyhole, LogIn, ShieldCheck, Timer, User, Wifi } from "lucide-react";
import api from "../helpers/api";
import isDemo from "../constants/isDemo";
import { showNotification } from "../helpers/notification";
import Button from "../components/Button";
import DemoLogin from "../components/DemoLogin";

const currentYear = new Date().getFullYear();

const features = [
    { icon: ShieldCheck, text: "Pengawasan otomatis saat ujian berlangsung" },
    { icon: Timer, text: "Waktu dan jawaban tersimpan otomatis" },
    { icon: Wifi, text: "Bisa dipakai lewat WiFi sekolah tanpa internet" }
];

export default function Login() {
    const navigate = useNavigate();
    const [form, setForm] = useState({
        username: "",
        password: ""
    });
    const [showPassword, setShowPassword] = useState(false);
    // versi demo: tombol role tampil dulu, form akun muncul kalau diminta
    const [showForm, setShowForm] = useState(!isDemo);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // Sudah login, langsung ke halaman awal sesuai role
    if (localStorage.getItem("token")) {
        return <Navigate to="/" replace />;
    }

    // Mengubah nilai form berdasarkan input
    function handleForm(value, fieldName) {
        setForm((oldValue) => {
            return {
                ...oldValue,
                [fieldName]: value
            };
        });
    }

    // Versi demo: pindah antara tombol role dan form akun
    function handleToggleForm() {
        setShowForm(!showForm);
        setError("");
    }

    // Simpan token + data user, lalu buka halaman awal
    function handleSuccess(data) {
        localStorage.setItem("token", data.access_token);
        localStorage.setItem("user", JSON.stringify(data.user));

        showNotification(`Selamat datang, ${data.user.name}!`, "success");
        navigate("/", { replace: true });
    }

    // Login dengan username dan password
    async function handleLogin(e) {
        e.preventDefault();

        if (!form.username.trim() || !form.password) {
            setError("Username dan password wajib diisi.");
            return;
        }

        try {
            setLoading(true);
            setError("");

            const { data } = await api.post("/users/login", {
                username: form.username.trim(),
                password: form.password
            });

            handleSuccess(data);
        } catch (error) {
            const status = error.response?.status;

            if (!error.response) {
                setError(isDemo ? "Server demo belum siap. Tunggu sebentar, lalu coba lagi." : "Tidak bisa terhubung ke server. Pastikan HP tersambung ke WiFi sekolah.");
            } else if (status === 401) {
                setError("Username atau password salah.");
            } else if (status === 429) {
                setError("Terlalu banyak percobaan login. Coba lagi 15 menit lagi.");
            } else {
                setError(error.response?.data?.message || "Login gagal, coba lagi.");
            }
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <title>Masuk · Exam Guard</title>
            <div className="flex min-h-dvh bg-slate-50">
                {/* Panel kiri (desktop) */}
                <aside className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-primary-900 p-12 text-white lg:flex">
                    <div className="absolute -top-32 -right-32 size-96 rounded-full bg-primary-700/40 blur-3xl" />
                    <div className="absolute -bottom-40 -left-20 size-96 rounded-full bg-accent-500/20 blur-3xl" />

                    <div className="relative flex items-center gap-3">
                        <img src="/favicon.svg" alt="" className="size-11" />
                        <div className="leading-tight">
                            <p className="font-bold">Exam Guard</p>
                            <p className="text-sm text-primary-200">Ujian Online</p>
                        </div>
                    </div>

                    <div className="relative max-w-md">
                        <h1 className="text-4xl leading-tight font-bold">
                            Ujian jujur, <span className="text-accent-400">hasil terpercaya.</span>
                        </h1>
                        <p className="mt-4 text-primary-100">
                            Kerjakan ujian langsung dari HP. Tetap fokus di halaman ujian sampai selesai.
                        </p>

                        <ul className="mt-10 space-y-4">
                            {features.map((feature) => (
                                <li key={feature.text} className="flex items-center gap-3">
                                    <span className="flex size-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                                        <feature.icon className="size-5 text-accent-400" />
                                    </span>
                                    <span className="text-sm text-primary-50">{feature.text}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <p className="relative text-xs text-primary-300">© {currentYear} Exam Guard</p>
                </aside>

                {/* Form login */}
                <main className="flex flex-1 items-center justify-center px-5 py-4 sm:py-6">
                    <div className="w-full max-w-sm">
                        {/* Logo (HP) */}
                        <div className="mb-5 flex items-center justify-center gap-3 lg:hidden">
                            <img src="/favicon.svg" alt="" className="size-11" />
                            <div className="leading-tight">
                                <p className="font-bold text-primary-800">Exam Guard</p>
                                <p className="text-sm text-slate-500">Ujian Online</p>
                            </div>
                        </div>

                        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-8">
                            <h2 className="text-2xl font-bold text-slate-900">Masuk</h2>
                            <p className="mt-1 text-sm text-slate-500">
                                {showForm ? "Gunakan akun dari sekolah." : "Versi demo, langsung masuk tanpa password."}
                            </p>

                            {isDemo && !showForm && <DemoLogin onSuccess={handleSuccess} />}

                            {showForm && (
                                <form onSubmit={handleLogin} className="mt-6 space-y-4" noValidate>
                                    {/* Username */}
                                    <div>
                                        <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-slate-700">
                                            Username / NIS
                                        </label>
                                        <div className="relative">
                                            <User className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" />
                                            <input
                                                id="username"
                                                type="text"
                                                value={form.username}
                                                onChange={(e) => handleForm(e.target.value, "username")}
                                                autoComplete="username"
                                                autoCapitalize="none"
                                                spellCheck="false"
                                                placeholder="Contoh: 2024001"
                                                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-11 text-base text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100"
                                            />
                                        </div>
                                    </div>

                                    {/* Password */}
                                    <div>
                                        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
                                            Password
                                        </label>
                                        <div className="relative">
                                            <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" />
                                            <input
                                                id="password"
                                                type={showPassword ? "text" : "password"}
                                                value={form.password}
                                                onChange={(e) => handleForm(e.target.value, "password")}
                                                autoComplete="current-password"
                                                placeholder="Masukkan password"
                                                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-12 pl-11 text-base text-slate-900 transition outline-none placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                className="absolute top-1/2 right-2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                                                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                                            >
                                                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Pesan error */}
                                    {error && (
                                        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200" role="alert">
                                            {error}
                                        </p>
                                    )}

                                    <Button buttonName={loading ? "Memproses..." : "Masuk"} icon={LogIn} loading={loading} className="h-12 w-full text-base" />
                                </form>
                            )}

                            {isDemo && (
                                <Button
                                    buttonName={showForm ? "Kembali ke pilihan demo" : "Masuk pakai username"}
                                    type="button"
                                    variant="secondary"
                                    onClick={handleToggleForm}
                                    className="mt-3 w-full"
                                />
                            )}
                        </div>

                        {/* Tips demo tidak tampil di HP yang layarnya pendek, supaya halaman tidak perlu digulir */}
                        {isDemo ? (
                            <p className="mt-6 text-center text-xs text-slate-500 max-sm:[@media(max-height:620px)]:hidden">
                                Tips: buka Siswa di HP dan Guru di laptop. Waktu siswa keluar dari halaman ujian, halaman Monitor guru ikut berubah.
                            </p>
                        ) : (
                            <p className="mt-6 text-center text-xs text-slate-500">Lupa password? Hubungi guru informatika.</p>
                        )}
                    </div>
                </main>
            </div>
        </>
    );
}
