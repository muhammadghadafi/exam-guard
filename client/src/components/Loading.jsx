import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import isDemo from "../constants/isDemo";

export default function Loading({ text = "Memuat data..." }) {
    const [isSlow, setIsSlow] = useState(false);

    // Versi demo: server yang tertidur butuh waktu untuk menyala, jadi pengunjung diberi tahu
    useEffect(() => {
        if (!isDemo) {
            return;
        }

        const timer = setTimeout(() => setIsSlow(true), 5000);

        return () => clearTimeout(timer);
    }, []);

    return (
        <>
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400" role="status">
                <LoaderCircle className="size-8 animate-spin text-primary-600 dark:text-primary-400" />
                <p className="text-sm font-medium">{isSlow ? "Server demo sedang dinyalakan, tunggu sekitar 1 menit." : text}</p>
            </div>
        </>
    );
}
