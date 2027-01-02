# Exam Guard (Client)

Tampilan web Exam Guard, aplikasi ujian online (CBT) untuk sekolah. Siswa mengerjakan ujian dari HP lewat WiFi sekolah, guru membuat soal dan memantau ujian secara realtime, admin mengelola akun.

API dan dokumentasi endpoint ada di [server/README.md](../server/README.md).

## Fitur

**Siswa** (dirancang untuk HP)
- Daftar ujian sesuai kelas, mulai ujian dengan token dari pengawas
- Ruang ujian layar penuh dengan timer dari jam server, simpan otomatis, tandai ragu-ragu, daftar nomor soal, konfirmasi sebelum selesai
- Anti-curang: pindah tab / aplikasi / keluar layar penuh dihitung pelanggaran (1 per kejadian), peringatan, ujian terkunci saat batas tercapai; copy, paste, klik kanan, dan tombol back dimatikan
- Layar HP dijaga tetap nyala selama ujian (`SilentVideo`, jalan tanpa HTTPS), ditambah peringatan di layar mulai
- Jawaban dicatat dulu di HP, baru dikirim. Kalau WiFi putus, server mati sebentar, atau halaman dimuat ulang, jawaban dan laporan pelanggaran dikirim ulang otomatis
- Rumus matematika (KaTeX) dan gambar soal

**Guru**
- Buat ujian: jadwal, durasi, kelas peserta, batas pelanggaran, acak soal & pilihan
- Soal pilihan ganda / essay, gambar, rumus dengan pratinjau langsung
- Import soal dari naskah Word (.docx): soal, kunci jawaban, gambar, tabel, dan rumus terbaca otomatis, dicek dan diedit dulu sebelum disimpan, gambar yang kurang bisa langsung dipasang atau ditempel
- Token ujian + mode proyektor dengan hitung mundur
- Betulkan kunci jawaban yang salah kapan saja, nilai siswa yang sudah selesai dihitung ulang otomatis
- Monitor realtime (socket): status tiap siswa, jumlah pelanggaran, buka kunci
- Hasil: statistik, grafik sebaran nilai, export Excel, penilaian essay

**Admin**
- Kelola kelas, mata pelajaran, dan pengguna (cari, filter, pagination)
- Import siswa dari Excel, langsung dapat file kartu login (NIS + password)

**Umum**
- Mode gelap untuk admin & guru (layar siswa selalu terang)
- PWA: bisa di-install, tampilan tetap terbuka walau koneksi putus sebentar
- Semua aset (font, ikon, KaTeX) ikut di-bundle, tanpa CDN, jadi jalan di WiFi tanpa internet
- Halaman dimuat per bagian (code splitting) supaya ringan di HP

## Tech stack

React 19, Vite, React Router, Tailwind CSS v4, axios, socket.io-client, lucide-react, Recharts, KaTeX, toastify-js, vite-plugin-pwa, oxlint.

## Struktur

```
src/
├── main.jsx  App.jsx  index.css
├── assets/      silentVideo.mp4
├── constants/   baseUrl.js, isDemo.js
├── helpers/     api.js, notification.js, formatDate.js, downloadFile.js
├── contexts/    initialContext.js, ThemeProvider.jsx
├── socket/      socket.js
├── views/       halaman (Login, BaseLayout, Users, Exams, ExamRoom, Monitor, Results, NotFound, ...)
└── components/  Navbar, Button, Loading, EmptyState, ErrorMessage, ConfirmModal, Pagination,
                 StatusBadge, UserForm, ExamForm, QuestionForm, MathText, Timer, QuestionNav, ScoreChart,
                 SilentVideo, DemoLogin
```

## Menjalankan di lokal

Jalankan server dulu (lihat [server/README.md](../server/README.md)), lalu:

```bash
cd client
npm install
cp env-template.txt .env
npm run dev
```

Buka http://localhost:5173.

| Script | Fungsi |
|---|---|
| `npm run dev` | server development (bisa dibuka dari HP di WiFi yang sama) |
| `npm run build` | build production ke `dist/` |
| `npm run preview` | menjalankan hasil build di port 4173, dipakai saat hari ujian karena jauh lebih ringan untuk banyak HP |
| `npm run lint` | cek kode dengan oxlint |

### Environment variable

| Nama | Keterangan |
|---|---|
| `VITE_BASE_URL` | Alamat server. Kosongkan supaya otomatis memakai alamat yang sama dengan web di port 3000 (`localhost:3000` di laptop, `IP-laptop:3000` di HP). Isi saat deploy, contoh `https://api.sekolah.sch.id`. |
| `VITE_DEMO_MODE` | Isi `true` hanya untuk demo online: halaman login punya tombol masuk tanpa password, token ujian langsung terisi, dan halaman Monitor diperbarui tiap 5 detik tanpa socket. Server juga harus `DEMO_MODE=true`. |

Nilai `VITE_...` ikut tertanam di hasil build dan bisa dilihat siapa saja, jadi jangan pernah isi dengan secret.

### Akun demo

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Guru | `siti.rahmawati` | `guru123` |
| Siswa | `2024001` | `siswa123` |

## Tes di HP lewat WiFi

1. Sambungkan laptop dan HP ke WiFi yang sama. Cari IP laptop dengan `ipconfig` (Windows), misalnya `192.168.1.7`.
2. Di `server/.env` isi `CLIENT_URL=http://localhost:5173,http://192.168.1.7:5173`, lalu jalankan server.
3. Di `client/.env` biarkan `VITE_BASE_URL=` kosong, lalu `npm run dev`.
4. Buka `http://192.168.1.7:5173` di HP. Kalau tidak terbuka, izinkan Node.js di Windows Firewall (jaringan Private).
5. Untuk mencoba pembatasan WiFi, isi `ALLOWED_IP=192.168.1.` di `server/.env`, lalu coba buka dari HP memakai data seluler: siswa harus ditolak.

Catatan:
- iPhone (Safari) tidak mendukung layar penuh di web. Deteksi pindah tab / aplikasi tetap jalan.
- Install PWA dan cache offline hanya aktif di `localhost` atau HTTPS. Lewat `http://IP-laptop` web tetap jalan normal, hanya tidak bisa di-install.

## Deploy

- Build dengan `VITE_BASE_URL` berisi alamat server production, lalu upload folder `dist/` (Vercel, Netlify, atau web server sekolah).
- Semua route harus diarahkan ke `index.html` supaya refresh di halaman selain `/` tidak 404. Untuk Vercel sudah diatur di `vercel.json`.
- Tambahkan alamat client ke `CLIENT_URL` di server.
- Demo online: project Vercel dengan root directory `client`, `VITE_DEMO_MODE=true`, dan `VITE_BASE_URL` berisi alamat server demo. Cara memasang servernya ada di [server/README.md](../server/README.md#deploy-demo-online).
