// Kalau env kosong, pakai alamat yang sama dengan web (berguna saat dibuka dari HP lewat WiFi)
const baseUrl = import.meta.env.VITE_BASE_URL || `${window.location.protocol}//${window.location.hostname}:3000`;

export default baseUrl;
