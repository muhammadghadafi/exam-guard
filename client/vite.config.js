import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        // supaya bisa dibuka dari HP lewat WiFi yang sama (http://<ip-laptop>:5173)
        host: true
    }
});
