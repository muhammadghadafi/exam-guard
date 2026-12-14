import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({ currentPage, totalPages, onPageChange }) {
    if (!totalPages || totalPages <= 1) {
        return null;
    }

    const buttonClass = "inline-flex size-10 items-center justify-center rounded-xl text-slate-600 ring-1 ring-slate-300 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800";

    return (
        <>
            <nav className="flex items-center justify-between gap-3 pt-4" aria-label="Pagination">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    Halaman <span className="font-semibold text-slate-800 dark:text-slate-100">{currentPage}</span> dari {totalPages}
                </p>
                <div className="flex gap-2">
                    <button
                        type="button"
                        className={buttonClass}
                        disabled={currentPage <= 1}
                        onClick={() => onPageChange(currentPage - 1)}
                        aria-label="Halaman sebelumnya"
                    >
                        <ChevronLeft className="size-5" />
                    </button>
                    <button
                        type="button"
                        className={buttonClass}
                        disabled={currentPage >= totalPages}
                        onClick={() => onPageChange(currentPage + 1)}
                        aria-label="Halaman berikutnya"
                    >
                        <ChevronRight className="size-5" />
                    </button>
                </div>
            </nav>
        </>
    );
}
