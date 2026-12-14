import { LoaderCircle } from "lucide-react";

export default function Loading({ text = "Memuat data..." }) {
    return (
        <>
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400" role="status">
                <LoaderCircle className="size-8 animate-spin text-primary-600 dark:text-primary-400" />
                <p className="text-sm font-medium">{text}</p>
            </div>
        </>
    );
}
