import silentVideo from "../assets/silentVideo.mp4?inline";

// Sebagian browser di dalam aplikasi iPhone membuka video satu layar penuh (menutupi soal), jadi di sana tidak dipakai
const isIphone = /iPhone|iPod/.test(navigator.userAgent);
const canPlayInline = !isIphone || window.matchMedia("(-webkit-video-playable-inline)").matches;

// Video hening 1 titik: selama diputar, browser tidak mematikan layar HP.
// navigator.wakeLock tidak dipakai karena hanya jalan di HTTPS, sedangkan ujian di WiFi sekolah memakai HTTP.
// Jangan diberi muted atau loop, karena Safari hanya menahan layar untuk video bersuara tanpa loop.
// File video dari NoSleep.js (MIT, Rich Tibbett)
export default function SilentVideo({ ref }) {
    // Panjang video 1 detik, jadi diputar balik ke awal sebelum habis
    function handleReplay(e) {
        if (e.currentTarget.currentTime > 0.5) {
            e.currentTarget.currentTime = 0;
        }
    }

    if (!canPlayInline) {
        return null;
    }

    return (
        <video
            ref={ref}
            src={silentVideo}
            playsInline
            aria-hidden="true"
            onTimeUpdate={handleReplay}
            className="pointer-events-none fixed top-0 left-0 -z-10 size-px"
        />
    );
}
