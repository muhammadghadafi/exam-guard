import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        react(),
        tailwindcss(),
        // PWA: bisa di-install di HP, tampilan web tetap terbuka walau koneksi putus sebentar
        VitePWA({
            registerType: "autoUpdate",
            includeAssets: ["favicon.svg", "favicon.ico", "apple-touch-icon-180x180.png"],
            manifest: {
                name: "Ujian Online SMA Keluarga Universal",
                short_name: "Ujian Online",
                description: "Aplikasi ujian online SMA Keluarga Universal, bisa dikerjakan dari HP lewat WiFi sekolah.",
                lang: "id",
                start_url: "/",
                display: "standalone",
                theme_color: "#1c4d4a",
                background_color: "#f8fafc",
                icons: [
                    { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
                    { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
                    { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
                    { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
                ]
            },
            workbox: {
                // hanya file tampilan yang disimpan; data ujian (API) selalu diambil dari server
                globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2,docx}"],
                navigateFallback: "/index.html"
            }
        })
    ],
    server: {
        // supaya bisa dibuka dari HP lewat WiFi yang sama (http://<ip-laptop>:5173)
        host: true
    }
});
