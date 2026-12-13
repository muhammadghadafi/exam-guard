// Format tanggal + jam, contoh: 13 Des 2026, 08.00
export function formatDate(value) {
    if (!value) {
        return "-";
    }

    return new Date(value).toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

// Format jam saja, contoh: 08.00
export function formatTime(value) {
    if (!value) {
        return "-";
    }

    return new Date(value).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit"
    });
}
