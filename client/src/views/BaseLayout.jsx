import { Suspense, useContext } from "react";
import { Navigate, Outlet } from "react-router";
import Navbar from "../components/Navbar";
import Loading from "../components/Loading";
import { themeContext } from "../contexts/initialContext";

// showNavbar=false untuk layar penuh (ExamRoom, TokenProjector)
export default function BaseLayout({ showNavbar = true }) {
    const { currentTheme } = useContext(themeContext);
    const isLoggedIn = localStorage.getItem("token");
    const user = JSON.parse(localStorage.getItem("user") || "null");

    if (!isLoggedIn) {
        return <Navigate to="/login" replace />;
    }

    // Layar siswa selalu terang
    if (user?.role === "Siswa") {
        return (
            <>
                <div className="min-h-screen bg-slate-50 text-slate-800">
                    {showNavbar && <Navbar />}
                    <main className={showNavbar ? "mx-auto max-w-3xl px-4 py-6" : ""}>
                        <Suspense fallback={<Loading text="Membuka halaman..." />}>
                            <Outlet />
                        </Suspense>
                    </main>
                </div>
            </>
        );
    }

    return (
        <>
            <div className={currentTheme === "dark" ? "dark" : ""}>
                <div className="min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:scheme-dark">
                    {showNavbar && <Navbar />}
                    <main className={showNavbar ? "px-4 py-6 sm:px-6 lg:ml-64 lg:px-10 lg:py-8" : ""}>
                        <div className={showNavbar ? "mx-auto max-w-6xl" : ""}>
                            <Suspense fallback={<Loading text="Membuka halaman..." />}>
                                <Outlet />
                            </Suspense>
                        </div>
                    </main>
                </div>
            </div>
        </>
    );
}
