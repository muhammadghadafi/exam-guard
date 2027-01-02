import axios from "axios";
import baseUrl from "../constants/baseUrl";
import { showNotification } from "./notification";

const api = axios.create({
    baseURL: baseUrl
});

// supaya notifikasi sesi habis tidak muncul berkali-kali
let isLoggingOut = false;

// Memasang token otomatis di setiap request
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

// Logout otomatis kalau token salah / kedaluwarsa
api.interceptors.response.use(
    (response) => response,
    (error) => {
        // versi demo: data contoh dilindungi server
        if (error.response?.data?.message === "Sample data cannot be changed in demo mode") {
            error.response.data.message = "Data contoh tidak bisa diubah di versi demo. Coba buat data baru.";
        }

        if (error.response?.data?.message === "Exam already has attempts, questions cannot be changed") {
            error.response.data.message = "Soal tidak bisa diubah karena sudah ada siswa yang mulai. Kunci yang salah bisa dibetulkan di halaman ujian.";
        }

        if (error.response?.status === 401 && localStorage.getItem("token") && !isLoggingOut) {
            isLoggingOut = true;
            localStorage.clear();
            showNotification("Sesi berakhir, silakan login lagi.", "warning");

            setTimeout(() => {
                window.location.href = "/login";
            }, 1500);
        }

        return Promise.reject(error);
    }
);

export default api;
