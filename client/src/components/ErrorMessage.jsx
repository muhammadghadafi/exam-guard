import { RotateCw, TriangleAlert } from "lucide-react";
import Button from "./Button";

export default function ErrorMessage({ message, onRetry }) {
    return (
        <>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center dark:border-red-900/60 dark:bg-red-950/40" role="alert">
                <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300">
                    <TriangleAlert className="size-7" />
                </div>
                <h3 className="text-base font-semibold text-red-800 dark:text-red-200">Terjadi kesalahan</h3>
                <p className="mt-1 max-w-sm text-sm text-red-700 dark:text-red-300">{message || "Gagal memuat data."}</p>
                {onRetry && (
                    <Button buttonName="Coba lagi" type="button" variant="secondary" icon={RotateCw} onClick={onRetry} className="mt-5" />
                )}
            </div>
        </>
    );
}
