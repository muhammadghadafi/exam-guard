// Grid nomor soal: hijau tua = sudah dijawab, kuning = ragu-ragu, putih = belum dijawab
export default function QuestionNav({ questions, currentIndex, doubtful, onSelect }) {
    return (
        <>
            <div className="grid grid-cols-5 gap-2">
                {questions.map((question, index) => {
                    const isDoubtful = doubtful.includes(question.id);
                    const isAnswered = !!question.answer;
                    const isCurrent = index === currentIndex;

                    let colorClass = "bg-white text-slate-700 ring-1 ring-slate-300";

                    if (isAnswered) {
                        colorClass = "bg-primary-700 text-white";
                    }

                    if (isDoubtful) {
                        colorClass = "bg-accent-400 text-slate-900";
                    }

                    return (
                        <button
                            key={question.id}
                            type="button"
                            onClick={() => onSelect(index)}
                            aria-label={`Soal ${index + 1}${isAnswered ? ", sudah dijawab" : ""}${isDoubtful ? ", ragu-ragu" : ""}`}
                            aria-current={isCurrent ? "step" : undefined}
                            className={`flex h-11 items-center justify-center rounded-xl text-sm font-bold transition ${colorClass} ${isCurrent ? "ring-2 ring-offset-2 ring-primary-500" : ""}`}
                        >
                            {index + 1}
                        </button>
                    );
                })}
            </div>

            {/* Keterangan */}
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
                <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-primary-700" />Dijawab</span>
                <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-accent-400" />Ragu-ragu</span>
                <span className="flex items-center gap-1.5"><span className="size-3 rounded ring-1 ring-slate-300" />Belum</span>
            </div>
        </>
    );
}
