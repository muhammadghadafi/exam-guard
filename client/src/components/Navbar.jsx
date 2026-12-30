import { useContext, useState } from "react";
import { NavLink, useNavigate } from "react-router";
import { ClipboardList, Library, LogOut, Menu, Moon, School, Sun, Users, X } from "lucide-react";
import isDemo from "../constants/isDemo";
import { themeContext } from "../contexts/initialContext";

const menus = [
    { name: "Ujian", path: "/exams", icon: ClipboardList, roles: ["Admin", "Guru"] },
    { name: "Pengguna", path: "/users", icon: Users, roles: ["Admin"] },
    { name: "Kelas", path: "/classes", icon: School, roles: ["Admin"] },
    { name: "Mata Pelajaran", path: "/subjects", icon: Library, roles: ["Admin"] }
];

export default function Navbar() {
    const navigate = useNavigate();
    const { currentTheme, setCurrentTheme } = useContext(themeContext);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const user = JSON.parse(localStorage.getItem("user") || "null");

    // Keluar dari aplikasi
    function handleLogout() {
        localStorage.clear();
        navigate("/login");
    }

    // Ganti tema terang / gelap
    function handleTheme() {
        setCurrentTheme(currentTheme === "dark" ? "light" : "dark");
    }

    const brand = (
        <>
            <div className="flex items-center gap-3">
                <img src="/favicon.svg" alt="" className="size-9" />
                <div className="leading-tight">
                    <p className="text-sm font-bold text-primary-800 dark:text-primary-200">Exam Guard</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{isDemo ? "Versi demo" : "Ujian Online"}</p>
                </div>
            </div>
        </>
    );

    // Siswa: bar atas sederhana
    if (user?.role === "Siswa") {
        return (
            <>
                <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
                    <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
                        {brand}
                        <div className="flex items-center gap-3">
                            <div className="hidden text-right leading-tight sm:block">
                                <p className="text-sm font-semibold text-slate-800">{user.name}</p>
                                <p className="text-xs text-slate-500">{user.username}</p>
                            </div>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-red-50 hover:text-red-600"
                            >
                                <LogOut className="size-5" />
                                Keluar
                            </button>
                        </div>
                    </div>
                </header>
            </>
        );
    }

    // Admin & Guru: sidebar
    const navContent = (
        <>
            <div className="flex h-full flex-col">
                <div className="px-5 py-5">{brand}</div>

                {/* Menu */}
                <nav className="flex-1 space-y-1 px-3">
                    {menus
                        .filter((menu) => menu.roles.includes(user?.role))
                        .map((menu) => (
                            <NavLink
                                key={menu.path}
                                to={menu.path}
                                onClick={() => setIsMenuOpen(false)}
                                className={({ isActive }) =>
                                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive
                                        ? "bg-primary-50 text-primary-800 dark:bg-primary-950 dark:text-primary-200"
                                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"}`
                                }
                            >
                                <menu.icon className="size-5" />
                                {menu.name}
                            </NavLink>
                        ))}
                </nav>

                {/* Info user */}
                <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
                    <button
                        type="button"
                        onClick={handleTheme}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                        {currentTheme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
                        {currentTheme === "dark" ? "Mode terang" : "Mode gelap"}
                    </button>
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-sm font-bold text-white">
                            {user?.name?.charAt(0).toUpperCase() || "?"}
                        </div>
                        <div className="min-w-0 flex-1 leading-tight">
                            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{user?.name || "-"}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{user?.role}</p>
                        </div>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                            aria-label="Keluar"
                        >
                            <LogOut className="size-4" />
                        </button>
                    </div>
                </div>
            </div>
        </>
    );

    return (
        <>
            {/* Sidebar desktop */}
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
                {navContent}
            </aside>

            {/* Bar atas HP */}
            <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
                {brand}
                <button
                    type="button"
                    onClick={() => setIsMenuOpen(true)}
                    className="inline-flex size-11 items-center justify-center rounded-xl text-slate-600 ring-1 ring-slate-200 dark:text-slate-300 dark:ring-slate-700"
                    aria-label="Buka menu"
                >
                    <Menu className="size-5" />
                </button>
            </header>

            {/* Menu HP */}
            {isMenuOpen && (
                <div className="fixed inset-0 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setIsMenuOpen(false)} />
                    <aside className="relative h-full w-72 max-w-[85%] bg-white shadow-xl dark:bg-slate-900">
                        <button
                            type="button"
                            onClick={() => setIsMenuOpen(false)}
                            className="absolute top-5 right-3 inline-flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label="Tutup menu"
                        >
                            <X className="size-5" />
                        </button>
                        {navContent}
                    </aside>
                </div>
            )}
        </>
    );
}
