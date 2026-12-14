import Toastify from "toastify-js";

const colors = {
    success: "#1f605b",
    error: "#dc2626",
    warning: "#d97706"
};

// Menampilkan toast, type: "success" | "error" | "warning"
export function showNotification(text, type = "error") {
    // di HP muncul di atas supaya tidak menutupi tombol navigasi di bawah layar
    const isMobile = window.innerWidth < 640;

    Toastify({
        text,
        duration: 3500,
        close: true,
        gravity: isMobile ? "top" : "bottom",
        position: isMobile ? "center" : "right",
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
