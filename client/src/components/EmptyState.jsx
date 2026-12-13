import { Inbox } from "lucide-react";

export default function EmptyState({ title, description, icon = Inbox, action }) {
    const Icon = icon;

    return (
        <>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-300">
                    <Icon className="size-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
                {description && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>}
                {action && <div className="mt-5">{action}</div>}
            </div>
        </>
    );
}
