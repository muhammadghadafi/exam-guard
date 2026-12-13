// Status attempt (notStarted, ongoing, locked, finished) dan status waktu ujian (upcoming, active, ended)
const statuses = {
    notStarted: { label: "Belum mulai", className: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300", dot: "bg-slate-400" },
    ongoing: { label: "Mengerjakan", className: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", dot: "bg-sky-500 animate-pulse" },
    locked: { label: "Terkunci", className: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300", dot: "bg-red-500" },
    finished: { label: "Selesai", className: "bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300", dot: "bg-primary-500" },
    upcoming: { label: "Akan datang", className: "bg-accent-100 text-accent-600 dark:bg-amber-950 dark:text-amber-300", dot: "bg-accent-500" },
    active: { label: "Berlangsung", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", dot: "bg-emerald-500 animate-pulse" },
    ended: { label: "Berakhir", className: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400", dot: "bg-slate-400" }
};

export default function StatusBadge({ status }) {
    const badge = statuses[status] || statuses.notStarted;

    return (
        <>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${badge.className}`}>
                <span className={`size-1.5 rounded-full ${badge.dot}`} />
                {badge.label}
            </span>
        </>
    );
}
