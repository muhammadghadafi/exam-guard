import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

// Sisa waktu ujian. offset = selisih jam server - jam HP, supaya tetap benar walaupun jam HP salah
export default function Timer({ deadline, offset = 0, onTimeUp }) {
    const [remaining, setRemaining] = useState(() => Math.max(0, new Date(deadline).getTime() - (Date.now() + offset)));
    const isTimeUp = useRef(false);

    useEffect(() => {
        const timer = setInterval(() => {
            const newRemaining = Math.max(0, new Date(deadline).getTime() - (Date.now() + offset));

            setRemaining(newRemaining);

            if (newRemaining === 0 && !isTimeUp.current) {
                isTimeUp.current = true;
                onTimeUp();
            }
        }, 1000);

        return () => clearInterval(timer);
    }, [deadline, offset, onTimeUp]);

    const hours = Math.floor(remaining / 3600000);
    const minutes = String(Math.floor((remaining % 3600000) / 60000)).padStart(2, "0");
    const seconds = String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0");
    const isLow = remaining < 5 * 60 * 1000;

    return (
        <>
            <div
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-sm font-bold tabular-nums ${isLow
                    ? "animate-pulse bg-red-100 text-red-700"
                    : "bg-primary-50 text-primary-800"}`}
                role="timer"
                aria-label="Sisa waktu"
            >
                <Clock className="size-4" />
                {hours > 0 && `${hours}:`}{minutes}:{seconds}
            </div>
        </>
    );
}
