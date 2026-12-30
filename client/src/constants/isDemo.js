// Versi demo online: masuk tanpa password dan token ujian langsung terisi. Untuk dipakai di sekolah, env ini dikosongkan
const isDemo = import.meta.env.VITE_DEMO_MODE === "true";

export default isDemo;
