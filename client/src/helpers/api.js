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
