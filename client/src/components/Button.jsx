import { LoaderCircle } from "lucide-react";

const variants = {
    primary: "bg-primary-700 text-white shadow-sm hover:bg-primary-800 focus-visible:ring-primary-500 dark:bg-primary-600 dark:hover:bg-primary-500",
    secondary: "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 focus-visible:ring-primary-500 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800",
    danger: "bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-500",
    ghost: "text-slate-600 hover:bg-slate-100 focus-visible:ring-primary-500 dark:text-slate-300 dark:hover:bg-slate-800"
};

export default function Button({ buttonName, type = "submit", variant = "primary", icon, loading = false, disabled = false, onClick, className = "" }) {
    const Icon = icon;

    return (
        <>
            <button
                type={type}
                onClick={onClick}
                disabled={disabled || loading}
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-slate-950 ${variants[variant]} ${className}`}
            >
                {loading ? <LoaderCircle className="size-4 animate-spin" /> : Icon && <Icon className="size-4" />}
                {buttonName}
            </button>
        </>
    );
}
