import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ChevronLeft, ChevronRight, CircleCheck, CloudAlert, CloudCheck, Flag, LayoutGrid, LoaderCircle, Lock, Maximize, ShieldAlert, TriangleAlert, X } from "lucide-react";
import api from "../helpers/api";
import baseUrl from "../constants/baseUrl";
import isDemo from "../constants/isDemo";
import { showNotification } from "../helpers/notification";
import Button from "../components/Button";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import ConfirmModal from "../components/ConfirmModal";
import MathText from "../components/MathText";
import Timer from "../components/Timer";
import QuestionNav from "../components/QuestionNav";
import SilentVideo from "../components/SilentVideo";

const lockedMessage = "Your exam is locked, please contact your teacher";

// WiFi macet: permintaan dianggap gagal setelah 15 detik, lalu dikirim ulang
const requestConfig = { timeout: 15000 };

// Pesan server diterjemahkan supaya mudah dipahami siswa
const messages = {
    "Please connect to the school WiFi": "Sambungkan HP ke WiFi sekolah dulu.",
    "Data not found": "Ujian tidak ditemukan.",
    "Invalid answer": "Jawaban tidak valid.",
    "Answer is too long (max 5000 characters)": "Jawaban terlalu panjang (maksimal 5000 karakter)."
};

export default function ExamRoom() {
    const { id } = useParams();
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const [attempt, setAttempt] = useState(null);
    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [status, setStatus] = useState("ongoing");
    const [currentIndex, setCurrentIndex] = useState(0);
    const [doubtful, setDoubtful] = useState(() => JSON.parse(localStorage.getItem(`doubtful-${id}`) || "[]"));
    const [offset, setOffset] = useState(0);
    const [hasStarted, setHasStarted] = useState(false);
    const [warning, setWarning] = useState(null);
    const [isNavOpen, setIsNavOpen] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [finishing, setFinishing] = useState(false);
    const [saveStatus, setSaveStatus] = useState("saved");
    const [isTimeUp, setIsTimeUp] = useState(false);
    const [totalUnsent, setTotalUnsent] = useState(() => Object.keys(JSON.parse(localStorage.getItem(`unsent-${id}`) || "{}")).length);

    // ref dipakai di event listener (nilainya selalu terbaru)
    const statusRef = useRef("ongoing");
    const hasStartedRef = useRef(false);
    const isTimeUpRef = useRef(false);
    const isFinishing = useRef(false);
    const lastViolationAt = useRef(0);
    const pendingViolations = useRef([]);
    const essayTimers = useRef({});
    const savingQuestions = useRef({});
    // jawaban terbaru per soal yang belum dipastikan tersimpan di server
    const unsentAnswers = useRef({});
    const silentVideo = useRef(null);

    useEffect(() => {
        statusRef.current = status;
        hasStartedRef.current = hasStarted;
        isTimeUpRef.current = isTimeUp;
    }, [status, hasStarted, isTimeUp]);

    // Menangani error server: terkunci / selesai / waktu habis jadi tampilan khusus.
    // Mengembalikan pesan untuk ditampilkan, atau null kalau sudah ditangani
    function handleServerError(error, fallbackMessage) {
        const message = error.response?.data?.message;

        if (message === lockedMessage) {
            setStatus("locked");
            return null;
        }

        if (message === "You have finished this exam" || message === "Time is up") {
            setStatus("finished");
            return null;
        }

        if (!error.response) {
            return isDemo ? "Koneksi terputus. Periksa internet kamu, lalu coba lagi." : "Koneksi terputus. Pastikan HP tetap tersambung ke WiFi sekolah.";
        }

        return messages[message] || message || fallbackMessage;
    }

    // Mengambil soal + jawaban yang sudah tersimpan
    async function fetchAttempt() {
        try {
            setLoading(true);
            setError("");

            const { data } = await api.get(`/student/attempts/${id}`);

            // jawaban yang belum sempat terkirim dipakai lagi, lalu dikirim ulang otomatis
            unsentAnswers.current = JSON.parse(localStorage.getItem(`unsent-${id}`) || "{}");
            handleUnsent("error");

            setAttempt(data.attempt);
            setExam(data.exam);
            setQuestions(data.questions.map((el) => (el.id in unsentAnswers.current ? { ...el, answer: unsentAnswers.current[el.id] } : el)));
            setOffset(new Date(data.attempt.serverTime).getTime() - Date.now());
            setStatus("ongoing");
            // setelah kunci dibuka guru: tampilkan lagi layar mulai supaya masuk layar penuh lagi
            setHasStarted(false);
            setWarning(null);
        } catch (error) {
            const message = handleServerError(error, "Gagal memuat ujian.");

            if (message) {
                setError(message);
            }
        } finally {
            setLoading(false);
        }
    }

    // Mencatat di HP jawaban yang belum terkirim, supaya tidak hilang kalau halaman dimuat ulang
    function handleUnsent(nextStatus) {
        const total = Object.keys(unsentAnswers.current).length;

        if (total > 0) {
            localStorage.setItem(`unsent-${id}`, JSON.stringify(unsentAnswers.current));
        } else {
            localStorage.removeItem(`unsent-${id}`);
        }

        setTotalUnsent(total);
        setSaveStatus(total > 0 ? nextStatus : "saved");
    }

    // Mengirim jawaban terbaru satu soal. Satu soal satu kiriman dulu, supaya jawaban lama tidak menimpa yang baru
    async function saveAnswer(questionId) {
        if (savingQuestions.current[questionId] || !(questionId in unsentAnswers.current)) {
            return;
        }

        const answer = unsentAnswers.current[questionId];

        try {
            savingQuestions.current[questionId] = true;
            setSaveStatus("saving");

            const { data } = await api.put(`/student/attempts/${id}/answers`, { questionId, answer }, requestConfig);

            // batas waktu bisa berubah kalau guru menambah waktu
            setAttempt((oldValue) => ({ ...oldValue, deadline: data.deadline }));

            // dihapus dari catatan, kecuali siswa sudah mengganti jawabannya selama dikirim
            if (unsentAnswers.current[questionId] === answer) {
                delete unsentAnswers.current[questionId];
            }

            handleUnsent("saving");
        } catch (error) {
            // jawabannya tetap tercatat dan dikirim lagi tiap 5 detik (kalau terkunci: setelah dibuka guru)
            handleServerError(error, "");
            handleUnsent("error");
        } finally {
            savingQuestions.current[questionId] = false;

            // jawabannya diganti selama dikirim: kirim yang baru (essay yang masih diketik menunggu siswa berhenti)
            if (questionId in unsentAnswers.current && unsentAnswers.current[questionId] !== answer && !essayTimers.current[questionId]) {
                saveAnswer(questionId);
            }
        }
    }

    // Kirim laporan pelanggaran ke server (kalau gagal, disimpan untuk dikirim ulang)
    async function sendViolation(type) {
        try {
            const { data } = await api.post(`/student/attempts/${id}/violations`, { type });

            if (data.status === "locked") {
                setStatus("locked");
                return;
            }

            setAttempt((oldValue) => ({ ...oldValue, violationCount: data.violationCount }));
            setWarning({ violationCount: data.violationCount, maxViolation: data.maxViolation });
        } catch (error) {
            const message = handleServerError(error, "");

            if (message !== null) {
                pendingViolations.current.push(type);
            }
        }
    }

    // Kirim semua yang tertunda: jawaban (termasuk essay yang sedang diketik), lalu laporan pelanggaran
    function handleSendAll() {
        Object.keys(unsentAnswers.current).forEach((questionId) => saveAnswer(Number(questionId)));
        pendingViolations.current.splice(0).forEach((type) => sendViolation(type));
    }

    // Siswa keluar dari halaman ujian: 1 laporan per kejadian (blur + pindah tab + keluar layar penuh dihitung sekali)
    function reportViolation(type) {
        if (statusRef.current !== "ongoing" || !hasStartedRef.current || isTimeUpRef.current) {
            return;
        }

        if (Date.now() - lastViolationAt.current < 3000) {
            return;
        }

        lastViolationAt.current = Date.now();
        setWarning((oldValue) => oldValue || { violationCount: null, maxViolation: null });
        handleSendAll();
        sendViolation(type);
    }

    useEffect(() => {
        fetchAttempt();
    }, [id]);

    // Pasang pengawasan: keluar halaman, copy/paste, klik kanan, tombol back, tutup halaman
    useEffect(() => {
        function handleVisibility() {
            if (document.hidden) {
                reportViolation("tab");
            }
        }

        function handleBlur() {
            reportViolation("blur");
        }

        function handleFullscreenChange() {
            if (!document.fullscreenElement) {
                reportViolation("fullscreen");
            }
        }

        function handleBlockEvent(e) {
            e.preventDefault();
        }

        function handleBeforeUnload(e) {
            if (statusRef.current === "ongoing") {
                e.preventDefault();
                e.returnValue = "";
            }
        }

        function handlePopState() {
            if (statusRef.current === "ongoing") {
                window.history.pushState(null, "", window.location.href);
                showNotification("Selesaikan ujian dulu sebelum keluar.", "warning");
            }
        }

        const blockedEvents = ["copy", "cut", "paste", "contextmenu"];

        window.history.pushState(null, "", window.location.href);
        document.addEventListener("visibilitychange", handleVisibility);
        window.addEventListener("blur", handleBlur);
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        blockedEvents.forEach((event) => document.addEventListener(event, handleBlockEvent));
        window.addEventListener("beforeunload", handleBeforeUnload);
        window.addEventListener("popstate", handlePopState);

        // tiap 5 detik: kirim semua yang tertunda
        const retryTimer = setInterval(() => {
            if (statusRef.current !== "ongoing") {
                return;
            }

            // waktu habis tapi belum terkirim semua (misalnya WiFi putus)
            if (isTimeUpRef.current) {
                handleFinish(true);
                return;
            }

            handleSendAll();

            // layar tetap nyala: putar lagi videonya kalau terhenti (misalnya ada telepon masuk)
            if (hasStartedRef.current && !document.hidden) {
                silentVideo.current?.play().catch(() => { });
            }
        }, 5000);

        return () => {
            document.removeEventListener("visibilitychange", handleVisibility);
            window.removeEventListener("blur", handleBlur);
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            blockedEvents.forEach((event) => document.removeEventListener(event, handleBlockEvent));
            window.removeEventListener("beforeunload", handleBeforeUnload);
            window.removeEventListener("popstate", handlePopState);
            clearInterval(retryTimer);
        };
    }, []);

    // Ujian selesai / terkunci: keluar layar penuh
    useEffect(() => {
        if (status !== "ongoing" && document.fullscreenElement) {
            document.exitFullscreen().catch(() => { });
        }

        if (status === "finished") {
            localStorage.removeItem(`doubtful-${id}`);
        }
    }, [status]);

    // Masuk layar penuh (harus dari ketukan siswa). iPhone tidak mendukung, jadi dilewati
    function handleStartExam() {
        const element = document.documentElement;

        if (element.requestFullscreen) {
            element.requestFullscreen().catch(() => { });
        }

        // layar HP tetap nyala selama ujian (putaran pertama juga harus dari ketukan siswa)
        silentVideo.current?.play().catch(() => { });

        setHasStarted(true);
        setWarning(null);
    }

    // Memilih / mengetik jawaban
    function handleAnswer(question, value) {
        setQuestions((oldValue) => oldValue.map((el) => (el.id === question.id ? { ...el, answer: value } : el)));

        // dicatat dulu di HP, baru dikirim
        unsentAnswers.current[question.id] = value;
        handleUnsent("saving");

        if (question.type === "pg") {
            saveAnswer(question.id);
            return;
        }

        // essay dikirim 1 detik setelah berhenti mengetik
        clearTimeout(essayTimers.current[question.id]);
        essayTimers.current[question.id] = setTimeout(() => {
            delete essayTimers.current[question.id];
            saveAnswer(question.id);
        }, 1000);
    }

    // Tandai / hapus tanda ragu-ragu
    function handleDoubtful(questionId) {
        setDoubtful((oldValue) => {
            const newValue = oldValue.includes(questionId) ? oldValue.filter((el) => el !== questionId) : [...oldValue, questionId];

            localStorage.setItem(`doubtful-${id}`, JSON.stringify(newValue));

            return newValue;
        });
    }

    // Pindah soal
    function handleSelectQuestion(index) {
        setCurrentIndex(index);
        setIsNavOpen(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // Selesaikan ujian setelah semuanya terkirim. isAuto = waktu habis (kalau gagal, dicoba lagi tiap 5 detik)
    async function handleFinish(isAuto = false) {
        if (isFinishing.current) {
            return;
        }

        try {
            isFinishing.current = true;
            setFinishing(true);

            handleSendAll();

            // tunggu penyimpanan selesai (maksimal 5 detik)
            let isSaving = true;

            for (let i = 0; i < 50 && isSaving; i++) {
                await new Promise((resolve) => setTimeout(resolve, 100));
                isSaving = Object.values(savingQuestions.current).some(Boolean);
            }

            if (isSaving || Object.keys(unsentAnswers.current).length > 0 || pendingViolations.current.length > 0) {
                if (!isAuto) {
                    showNotification("Ada jawaban yang belum tersimpan. Periksa WiFi lalu coba lagi.");
                }

                return;
            }

            // waktu di HP habis: cek dulu ke server, siapa tahu guru menambah waktu atau jam HP berubah
            if (isAuto) {
                const { data } = await api.get(`/student/attempts/${id}`, requestConfig);

                if (new Date(data.attempt.deadline) > new Date(data.attempt.serverTime)) {
                    setAttempt(data.attempt);
                    setOffset(new Date(data.attempt.serverTime).getTime() - Date.now());
                    setIsTimeUp(false);
                    showNotification("Waktu ujian masih ada, silakan lanjut.", "success");
                    return;
                }
            }

            await api.post(`/student/attempts/${id}/finish`, null, requestConfig);

            setStatus("finished");
        } catch (error) {
            const message = handleServerError(error, "Gagal menyelesaikan ujian.");

            if (message && !isAuto) {
                showNotification(message);
            }
        } finally {
            isFinishing.current = false;
            setFinishing(false);
            setIsConfirmOpen(false);
        }
    }

    // Dipanggil Timer saat waktu habis
    const handleTimeUp = useCallback(() => {
        setIsTimeUp(true);
        handleFinish(true);
    }, []);

    // ===== Tampilan khusus =====
    if (loading && !attempt) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <Loading text="Menyiapkan ujian..." />
            </div>
        );
    }

    if (status === "finished") {
        return (
            <>
                <div className="flex min-h-screen items-center justify-center bg-primary-900 p-6 text-center text-white">
                    <div className="max-w-sm">
                        <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-white/10">
                            <CircleCheck className="size-11 text-accent-400" />
                        </div>
                        <h1 className="text-2xl font-bold">Ujian selesai</h1>
                        <p className="mt-2 text-primary-100">{totalUnsent > 0 ? "Waktu ujian sudah habis." : "Jawabanmu sudah tersimpan."} Nilai akan diumumkan oleh guru.</p>
                        {totalUnsent > 0 && (
                            <p className="mt-5 rounded-xl bg-white/10 px-4 py-3 text-sm text-primary-50">
                                <b>{totalUnsent} jawaban terakhir tidak sempat terkirim</b> karena koneksi terputus. Tunjukkan layar ini ke guru pengawas.
                            </p>
                        )}
                        {isDemo && (
                            <p className="mt-5 rounded-xl bg-white/10 px-4 py-3 text-sm text-primary-50">
                                Versi demo: keluar, lalu masuk sebagai Guru. Jawaban dan nilai <b>{user?.name}</b> ada di halaman Hasil.
                            </p>
                        )}
                        <Button
                            buttonName="Kembali ke daftar ujian"
                            type="button"
                            onClick={() => navigate("/student", { replace: true })}
                            className="mt-8 h-12 w-full bg-white! text-primary-900! hover:bg-primary-50!"
                        />
                    </div>
                </div>
            </>
        );
    }

    if (status === "locked") {
        return (
            <>
                <div className="flex min-h-screen items-center justify-center bg-red-700 p-6 text-center text-white">
                    <div className="max-w-sm">
                        <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-white/15">
                            <Lock className="size-10" />
                        </div>
                        <h1 className="text-2xl font-bold">Ujian terkunci</h1>
                        <p className="mt-2 text-red-100">
                            Kamu terlalu sering keluar dari halaman ujian. Hubungi guru pengawas untuk membuka kunci, lalu tekan Cek lagi.
                        </p>
                        {isDemo && (
                            <p className="mt-5 rounded-xl bg-white/15 px-4 py-3 text-sm">
                                Versi demo: buka web ini di perangkat lain atau jendela incognito, masuk sebagai Guru, lalu buka kunci <b>{user?.name}</b> di halaman Monitor.
                            </p>
                        )}
                        <div className="mt-8 space-y-2">
                            <Button
                                buttonName="Cek lagi"
                                type="button"
                                loading={loading}
                                onClick={fetchAttempt}
                                className="h-12 w-full bg-white! text-red-700! hover:bg-red-50!"
                            />
                            <button
                                type="button"
                                onClick={() => navigate("/student", { replace: true })}
                                className="min-h-11 w-full rounded-xl text-sm font-semibold text-red-100 hover:bg-white/10"
                            >
                                Kembali ke daftar ujian
                            </button>
                        </div>
                    </div>
                </div>
            </>
        );
    }

    if (error || !attempt) {
        return (
            <>
                <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
                    <ErrorMessage message={error} onRetry={fetchAttempt} />
                    <button
                        type="button"
                        onClick={() => navigate("/student", { replace: true })}
                        className="min-h-11 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
                    >
                        Kembali ke daftar ujian
                    </button>
                </div>
            </>
        );
    }

    const question = questions[currentIndex];
    const isLastQuestion = currentIndex === questions.length - 1;
    const isDoubtful = doubtful.includes(question.id);
    const totalUnanswered = questions.filter((el) => !el.answer).length;

    return (
        <>
            <title>{`${exam?.title || "Ujian"} · Exam Guard`}</title>
            <div className="min-h-screen bg-slate-50 pb-28 select-none lg:pb-10">
                {/* Header */}
                <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
                    <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-primary-700">{exam?.Subject?.name}</p>
                            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">{exam?.title}</h1>
                        </div>
                        <Timer key={`${attempt.deadline}-${offset}`} deadline={attempt.deadline} offset={offset} onTimeUp={handleTimeUp} />
                        <button
                            type="button"
                            onClick={() => setIsNavOpen(true)}
                            className="inline-flex size-11 items-center justify-center rounded-xl text-slate-600 ring-1 ring-slate-200 lg:hidden"
                            aria-label="Daftar soal"
                        >
                            <LayoutGrid className="size-5" />
                        </button>
                    </div>
                </header>

                <div className="mx-auto grid max-w-6xl gap-6 px-4 py-5 lg:grid-cols-[1fr_300px]">
                    {/* Soal */}
                    <main>
                        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium">
                            <span className="rounded-full bg-slate-200 px-2.5 py-1 text-slate-700">Soal {currentIndex + 1} dari {questions.length}</span>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${attempt.violationCount > 0 ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
                                <ShieldAlert className="size-3.5" />
                                Pelanggaran {attempt.violationCount}/{attempt.maxViolation}
                            </span>
                            <span className="ml-auto inline-flex items-center gap-1 text-slate-500">
                                {saveStatus === "saving" && <><LoaderCircle className="size-3.5 animate-spin" />Menyimpan...</>}
                                {saveStatus === "saved" && <><CloudCheck className="size-3.5 text-primary-600" />Tersimpan</>}
                                {saveStatus === "error" && <span className="inline-flex items-center gap-1 text-red-600"><CloudAlert className="size-3.5" />Belum tersimpan, mencoba lagi...</span>}
                            </span>
                        </div>

                        <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
                            <div className="text-base leading-relaxed text-slate-900 sm:text-lg">
                                <MathText text={question.text} />
                            </div>

                            {question.imgUrl && (
                                <img
                                    src={`${baseUrl}${question.imgUrl}`}
                                    alt={`Gambar soal ${currentIndex + 1}`}
                                    draggable="false"
                                    className="mt-4 max-h-80 w-auto rounded-xl ring-1 ring-slate-200"
                                />
                            )}

                            {/* Pilihan ganda */}
                            {question.type === "pg" && (
                                <div className="mt-6 space-y-3" role="radiogroup" aria-label="Pilihan jawaban">
                                    {question.options.map((option, index) => {
                                        const isSelected = question.answer === option.key;
                                        const label = String.fromCharCode(65 + index);

                                        return (
                                            <button
                                                key={option.key}
                                                type="button"
                                                role="radio"
                                                aria-checked={isSelected}
                                                onClick={() => handleAnswer(question, option.key)}
                                                className={`flex w-full items-start gap-3 rounded-2xl p-4 text-left transition ${isSelected
                                                    ? "bg-primary-50 ring-2 ring-primary-600"
                                                    : "bg-white ring-1 ring-slate-300 hover:bg-slate-50 active:bg-slate-100"}`}
                                            >
                                                <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${isSelected ? "bg-primary-700 text-white" : "bg-slate-100 text-slate-600"}`}>
                                                    {label}
                                                </span>
                                                <span className="pt-1 text-slate-800">
                                                    <MathText text={option.text} />
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Essay */}
                            {question.type === "essay" && (
                                <div className="mt-6">
                                    <label htmlFor="essay" className="mb-1.5 block text-sm font-medium text-slate-700">Jawaban kamu</label>
                                    <textarea
                                        id="essay"
                                        rows="8"
                                        maxLength={5000}
                                        value={question.answer || ""}
                                        onChange={(e) => handleAnswer(question, e.target.value)}
                                        placeholder="Tulis jawabanmu di sini"
                                        className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-100"
                                    />
                                    <p className="mt-1 text-right text-xs text-slate-500">{(question.answer || "").length}/5000</p>
                                </div>
                            )}
                        </article>

                        {/* Navigasi desktop */}
                        <div className="mt-5 hidden items-center gap-3 lg:flex">
                            <Button buttonName="Sebelumnya" type="button" variant="secondary" icon={ChevronLeft} disabled={currentIndex === 0} onClick={() => handleSelectQuestion(currentIndex - 1)} />
                            <button
                                type="button"
                                onClick={() => handleDoubtful(question.id)}
                                aria-pressed={isDoubtful}
                                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${isDoubtful ? "bg-accent-400 text-slate-900" : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"}`}
                            >
                                <Flag className="size-4" />
                                Ragu-ragu
                            </button>
                            <div className="flex-1" />
                            {isLastQuestion ? (
                                <Button buttonName="Selesai" type="button" icon={CircleCheck} onClick={() => setIsConfirmOpen(true)} />
                            ) : (
                                <Button buttonName="Berikutnya" type="button" icon={ChevronRight} onClick={() => handleSelectQuestion(currentIndex + 1)} />
                            )}
                        </div>
                    </main>

                    {/* Daftar soal (desktop) */}
                    <aside className="hidden lg:block">
                        <div className="sticky top-24 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                            <h2 className="mb-4 font-semibold text-slate-900">Daftar soal</h2>
                            <QuestionNav questions={questions} currentIndex={currentIndex} doubtful={doubtful} onSelect={handleSelectQuestion} />
                            <Button buttonName="Selesaikan ujian" type="button" icon={CircleCheck} onClick={() => setIsConfirmOpen(true)} className="mt-5 w-full" />
                        </div>
                    </aside>
                </div>

                {/* Navigasi bawah (HP) */}
                <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden" aria-label="Navigasi soal">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => handleSelectQuestion(currentIndex - 1)}
                            disabled={currentIndex === 0}
                            className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl text-slate-700 ring-1 ring-slate-300 disabled:opacity-40"
                            aria-label="Soal sebelumnya"
                        >
                            <ChevronLeft className="size-6" />
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDoubtful(question.id)}
                            aria-pressed={isDoubtful}
                            className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${isDoubtful ? "bg-accent-400 text-slate-900" : "text-slate-700 ring-1 ring-slate-300"}`}
                        >
                            <Flag className="size-4" />
                            Ragu-ragu
                        </button>
                        {isLastQuestion ? (
                            <button
                                type="button"
                                onClick={() => setIsConfirmOpen(true)}
                                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary-700 text-sm font-semibold text-white"
                            >
                                <CircleCheck className="size-4" />
                                Selesai
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => handleSelectQuestion(currentIndex + 1)}
                                className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-white"
                                aria-label="Soal berikutnya"
                            >
                                <ChevronRight className="size-6" />
                            </button>
                        )}
                    </div>
                </nav>

                {/* Daftar soal (HP) */}
                {isNavOpen && (
                    <div className="fixed inset-0 z-40 flex items-end lg:hidden">
                        <div className="absolute inset-0 bg-slate-950/50" onClick={() => setIsNavOpen(false)} />
                        <div className="relative max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                            <div className="mb-4 flex items-center justify-between">
                                <h2 className="font-semibold text-slate-900">Daftar soal</h2>
                                <button
                                    type="button"
                                    onClick={() => setIsNavOpen(false)}
                                    className="inline-flex size-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                                    aria-label="Tutup"
                                >
                                    <X className="size-5" />
                                </button>
                            </div>
                            <QuestionNav questions={questions} currentIndex={currentIndex} doubtful={doubtful} onSelect={handleSelectQuestion} />
                            <Button
                                buttonName="Selesaikan ujian"
                                type="button"
                                icon={CircleCheck}
                                onClick={() => {
                                    setIsNavOpen(false);
                                    setIsConfirmOpen(true);
                                }}
                                className="mt-5 h-12 w-full"
                            />
                        </div>
                    </div>
                )}

                {/* Layar mulai: masuk layar penuh dulu */}
                {!hasStarted && !warning && (
                    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-primary-900/95 p-6 text-white backdrop-blur">
                        <div className="m-auto w-full max-w-sm text-center">
                            <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-white/10 max-lg:landscape:hidden">
                                <ShieldAlert className="size-8 text-accent-400" />
                            </div>
                            <h2 className="text-xl font-bold">Sebelum mulai</h2>
                            <ul className="mt-4 space-y-2 text-left text-sm text-primary-100">
                                <li>• Ujian dibuka dalam layar penuh.</li>
                                <li>• Jangan pindah aplikasi, buka tab lain, atau keluar layar penuh.</li>
                                <li>• Layar HP yang mati juga dihitung keluar. Atur dulu di Pengaturan HP supaya tidak cepat mati.</li>
                                <li>• Setiap keluar dihitung pelanggaran. Ujian terkunci setelah {attempt.maxViolation} pelanggaran.</li>
                                <li>• Jawaban tersimpan otomatis.</li>
                            </ul>
                            <Button
                                buttonName={attempt.violationCount > 0 || questions.some((el) => el.answer) ? "Lanjutkan mengerjakan" : "Mulai mengerjakan"}
                                type="button"
                                icon={Maximize}
                                onClick={handleStartExam}
                                className="mt-6 h-12 w-full bg-accent-500! text-primary-950! hover:bg-accent-400!"
                            />
                        </div>
                    </div>
                )}

                {/* Peringatan pelanggaran */}
                {warning && (
                    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-red-900/90 p-6 text-white backdrop-blur" role="alertdialog" aria-labelledby="warning-title">
                        <div className="m-auto w-full max-w-sm text-center">
                            <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-white/15 max-lg:landscape:hidden">
                                <TriangleAlert className="size-8" />
                            </div>
                            <h2 id="warning-title" className="text-xl font-bold">Peringatan!</h2>
                            <p className="mt-2 text-red-100">Kamu keluar dari halaman ujian. Kejadian ini dicatat dan dilihat guru.</p>
                            {warning.violationCount !== null && (
                                <p className="mt-4 text-3xl font-bold">
                                    {warning.violationCount}/{warning.maxViolation}
                                    <span className="block text-sm font-medium text-red-200">pelanggaran</span>
                                </p>
                            )}
                            {warning.violationCount !== null && warning.maxViolation - warning.violationCount === 1 && (
                                <p className="mt-3 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">Sekali lagi, ujianmu akan terkunci.</p>
                            )}
                            <Button
                                buttonName="Kembali mengerjakan"
                                type="button"
                                icon={Maximize}
                                onClick={handleStartExam}
                                className="mt-6 h-12 w-full bg-white! text-red-800! hover:bg-red-50!"
                            />
                        </div>
                    </div>
                )}

                {/* Waktu habis: jawaban terakhir sedang dikirim */}
                {isTimeUp && (
                    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-primary-900/95 p-6 text-white backdrop-blur" role="status">
                        <div className="m-auto w-full max-w-sm text-center">
                            <LoaderCircle className="mx-auto mb-5 size-10 animate-spin text-accent-400" />
                            <h2 className="text-xl font-bold">Waktu habis</h2>
                            <p className="mt-2 text-primary-100">Jawabanmu sedang dikirim. Kalau koneksi terputus, tunggu saja dan jangan tutup halaman ini.</p>
                        </div>
                    </div>
                )}

                <SilentVideo ref={silentVideo} />

                <ConfirmModal
                    open={isConfirmOpen}
                    title="Selesaikan ujian?"
                    message={`${totalUnanswered > 0 ? `${totalUnanswered} soal belum dijawab. ` : "Semua soal sudah dijawab. "}${doubtful.length > 0 ? `${doubtful.length} soal masih ragu-ragu. ` : ""}Setelah selesai, jawaban tidak bisa diubah lagi.`}
                    confirmName="Ya, selesai"
                    variant="primary"
                    loading={finishing}
                    onConfirm={() => handleFinish(false)}
                    onClose={() => setIsConfirmOpen(false)}
                />
            </div>
        </>
    );
}
