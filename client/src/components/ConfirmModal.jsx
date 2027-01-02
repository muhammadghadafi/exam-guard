import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import Button from "./Button";

export default function ConfirmModal({ open, title, message, confirmName = "Ya, lanjutkan", variant = "danger", loading = false, disabled = false, onConfirm, onClose, children }) {
    // Tutup modal dengan tombol Escape
    useEffect(() => {
        function handleKeyDown(e) {
            if (e.key === "Escape" && !loading) {
                onClose();
            }
        }

        if (open) {
            window.addEventListener("keydown", handleKeyDown);
        }

        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [open, loading, onClose]);

    if (!open) {
        return null;
    }

    return (
        <>
            <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
                {/* Latar gelap */}
                <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => !loading && onClose()} />

                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-title"
                    className="relative flex max-h-full w-full max-w-md flex-col rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800"
                >
                    <div className="flex gap-4">
                        <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${variant === "danger" ? "bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300" : "bg-accent-100 text-accent-600"}`}>
                            <TriangleAlert className="size-5" />
                        </div>
                        <div>
                            <h2 id="confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
                            {message && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{message}</p>}
                        </div>
                    </div>

                    {/* Isi tambahan (opsional), bisa di-scroll kalau tidak muat di layar HP */}
                    {children && <div className="mt-5 min-h-0 overflow-y-auto">{children}</div>}

                    <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button buttonName="Batal" type="button" variant="secondary" disabled={loading} onClick={onClose} />
                        <Button buttonName={confirmName} type="button" variant={variant} loading={loading} disabled={disabled} onClick={onConfirm} />
                    </div>
                </div>
            </div>
        </>
    );
}
