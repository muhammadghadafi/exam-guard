import { useContext } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { themeContext } from "../contexts/initialContext";

// warna batang sudah dicek kontras & kejenuhannya untuk mode terang / gelap
const barColors = {
    light: "#0d9488",
    dark: "#0fa596"
};

// Isi tooltip saat batang disentuh / diarahkan kursor
function ChartTooltip({ active, payload }) {
    if (!active || !payload?.length) {
        return null;
    }

    const item = payload[0].payload;

    return (
        <>
            <div className="rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">Nilai {item.range}</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{item.total} siswa</p>
            </div>
        </>
    );
}

// Sebaran nilai siswa dalam rentang 10 poin
export default function ScoreChart({ scores }) {
    const { currentTheme } = useContext(themeContext);
    const isDark = currentTheme === "dark";

    const data = Array.from({ length: 10 }, (_, index) => {
        const min = index * 10;
        const max = index === 9 ? 100 : min + 9;

        return {
            range: `${min}–${max}`,
            total: scores.filter((score) => score >= min && (index === 9 ? score <= 100 : score < min + 10)).length
        };
    });

    const axisColor = isDark ? "#94a3b8" : "#64748b";

    return (
        <>
            <div className="h-64 w-full" role="img" aria-label="Grafik sebaran nilai siswa">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
                        <CartesianGrid vertical={false} stroke={isDark ? "#1e293b" : "#e2e8f0"} />
                        <XAxis dataKey="range" tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} interval={0} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                        <Tooltip content={<ChartTooltip />} cursor={{ fill: isDark ? "#1e293b" : "#f1f5f9" }} />
                        <Bar dataKey="total" fill={isDark ? barColors.dark : barColors.light} radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </>
    );
}
