import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Maximize, Minimize } from "lucide-react";
import api from "../helpers/api";
import { formatTime } from "../helpers/formatDate";

const tokenDuration = 15 * 60 * 1000;

export default function TokenProjector() {
    const { id } = useParams();
    const [exam, setExam] = useState(null);
    const [token, setToken] = useState("");
    const [tokenExpiredAt, setTokenExpiredAt] = useState("");
    const [tokenLoading, setTokenLoading] = useState(false);
    const [error, setError] = useState("");
    const [now, setNow] = useState(() => Date.now());
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Mengambil data ujian (judul, mapel)
    async function fetchExam() {
        try {
            const { data } = await api.get(`/exams/${id}`);

            setExam(data.exam);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat data ujian.");
        }
    }

    // Mengambil token terbaru
    async function fetchToken() {
        try {
            setTokenLoading(true);
            setError("");

            const { data } = await api.get(`/exams/${id}/token`);

            setToken(data.token);
            setTokenExpiredAt(data.expiredAt);
        } catch (error) {
            setError(error.response?.data?.message || "Gagal memuat token, mencoba lagi...");
            // coba lagi 10 detik kemudian
            setTokenExpiredAt(new Date(Date.now() + 10000).toISOString());
        } finally {
            setTokenLoading(false);
        }
    }

    useEffect(() => {
        fetchExam();
        fetchToken();

        // jam berjalan tiap detik
        const timer = setInterval(() => setNow(Date.now()), 1000);

        function handleFullscreenChange() {
            setIsFullscreen(!!document.fullscreenElement);
        }

        document.addEventListener("fullscreenchange", handleFullscreenChange);

        return () => {
            clearInterval(timer);
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
        };
    }, [id]);

    // Token habis → ambil token baru otomatis
    useEffect(() => {
        if (tokenExpiredAt && !tokenLoading && now >= new Date(tokenExpiredAt).getTime()) {
            fetchToken();
        }
    }, [now]);

    // Masuk / keluar layar penuh
    function handleFullscreen() {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            document.documentElement.requestFullscreen?.();
        }
    }

    const remaining = tokenExpiredAt ? Math.max(0, new Date(tokenExpiredAt).getTime() - now) : 0;
    const minutes = String(Math.floor(remaining / 60000)).padStart(2, "0");
    const seconds = String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0");
    const progress = Math.min(100, (remaining / tokenDuration) * 100);

    return (
        <>
            <title>{`Token ${exam?.title || "Ujian"} · Ujian Online`}</title>
            <div className="relative flex min-h-screen flex-col overflow-hidden bg-primary-950 text-white">
                <div className="pointer-events-none absolute -top-40 -right-40 size-[32rem] rounded-full bg-primary-700/30 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-40 -left-40 size-[32rem] rounded-full bg-accent-500/10 blur-3xl" />

                {/* Bar atas */}
                <header className="relative flex items-center justify-between gap-3 p-4 sm:p-6">
                    <Link
                        to={`/exams/${id}`}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-primary-200 hover:bg-white/10"
                    >
                        <ArrowLeft className="size-4" />
                        Kembali
                    </Link>
                    <p className="font-mono text-2xl font-semibold text-primary-100 tabular-nums">{formatTime(now)}</p>
                    <button
                        type="button"
                        onClick={handleFullscreen}
                        className="inline-flex size-11 items-center justify-center rounded-xl text-primary-200 hover:bg-white/10"
                        aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
                    >
                        {isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
                    </button>
                </header>

                {/* Token */}
                <main className="relative flex flex-1 flex-col items-center justify-center px-4 pb-16 text-center">
                    <p className="text-lg font-medium text-primary-200 sm:text-2xl">{exam?.Subject?.name}</p>
                    <h1 className="mt-1 max-w-4xl text-2xl font-bold sm:text-4xl">{exam?.title || "Memuat..."}</h1>

                    <p className="mt-12 text-sm font-semibold tracking-[0.3em] text-primary-300 uppercase sm:text-base">Token ujian</p>
                    <p className="mt-3 font-mono text-6xl font-bold tracking-[0.2em] text-accent-400 drop-shadow-lg sm:text-8xl lg:text-[10rem]">
                        {token || "······"}
                    </p>

                    {/* Hitung mundur */}
                    <div className="mt-10 w-full max-w-md">
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-accent-400 transition-all duration-1000 ease-linear" style={{ width: `${progress}%` }} />
                        </div>
                        <p className="mt-3 text-primary-200">
                            Token baru dalam <span className="font-mono font-semibold text-white tabular-nums">{minutes}:{seconds}</span>
                        </p>
                    </div>

                    {error && <p className="mt-6 rounded-xl bg-red-500/20 px-4 py-2 text-sm text-red-100" role="alert">{error}</p>}

                    <p className="mt-12 max-w-lg text-sm text-primary-300">
                        Buka web ujian di HP lewat WiFi sekolah, pilih ujian, lalu masukkan token di atas.
                    </p>
                </main>
            </div>
        </>
    );
}
