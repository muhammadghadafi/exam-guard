import Toastify from "toastify-js";

const colors = {
    success: "#1f605b",
    error: "#dc2626",
    warning: "#d97706"
};

// Menampilkan toast, type: "success" | "error" | "warning"
export function showNotification(text, type = "error") {
    Toastify({
        text,
        duration: 3500,
        close: true,
        gravity: "bottom",
        position: "right",
        stopOnFocus: true,
        style: {
            background: colors[type] || colors.error,
            borderRadius: "12px",
            boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.2)",
            fontFamily: "inherit",
            fontSize: "14px",
            fontWeight: "500"
        }
    }).showToast();
}
