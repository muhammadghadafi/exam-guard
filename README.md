# Exam Guard: Ujian Online Anti-Curang

[![CI](https://github.com/muhammadghadafi/exam-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/muhammadghadafi/exam-guard/actions/workflows/ci.yml)

Aplikasi ujian online (CBT) untuk sekolah. Siswa mengerjakan ujian dari HP lewat WiFi sekolah, dengan pengawasan anti-curang otomatis. Guru membuat soal, membagikan token, dan memantau ujian secara realtime. Admin (guru informatika) mengelola akun siswa per kelas lewat Excel.

**[Coba demonya](https://exam-guard-demo.vercel.app)**, langsung masuk sebagai Siswa, Guru, atau Admin tanpa password.

![Halaman Monitor guru: satu siswa baru saja terkunci karena keluar dari halaman ujian](docs/monitor.png)

## Tampilan

Siswa yang keluar dari halaman ujian langsung diperingatkan. Setelah mencapai batas yang diatur guru (di contoh ini 3 kali), ujiannya terkunci sampai guru membukanya.

![Tiga layar HP siswa: mengerjakan soal, peringatan pelanggaran 1 dari 3, dan ujian terkunci](docs/ujian.png)

| Hasil nilai | Halaman masuk versi demo |
|---|---|
| ![Halaman Hasil: rata-rata, grafik sebaran nilai, dan nilai tiap siswa](docs/hasil.png) | ![Halaman masuk versi demo dengan tombol Siswa, Guru, dan Admin](docs/login.png) |

## Fitur utama

- **Anti-curang**: layar penuh, deteksi pindah tab / aplikasi, peringatan dan kunci otomatis, token ujian yang berganti tiap 15 menit, soal & pilihan diacak per siswa, hanya bisa diakses dari WiFi sekolah
- **Jalan tanpa internet**: server dan client dijalankan di jaringan lokal sekolah, semua aset di-bundle
- **Tahan koneksi buruk**: jawaban dicatat dulu di HP, lalu dikirim ulang otomatis kalau WiFi putus, server mati sebentar, atau halaman dimuat ulang
- **Kuat untuk ujian serentak**: simulasi 360 siswa dengan 45 soal di satu laptop menyimpan 16.200 jawaban tanpa ada yang gagal, dan nilai semuanya cocok dengan hitungan terpisah
- **Monitor realtime** untuk guru (socket.io) dan buka kunci siswa
- **Soal lengkap**: pilihan ganda & essay, gambar, rumus matematika (KaTeX), import soal dari Word dengan pratinjau sebelum disimpan
- **Nilai otomatis** untuk pilihan ganda, penilaian essay manual, grafik & export Excel. Kunci jawaban yang salah bisa dibetulkan walaupun ujian sudah berjalan, nilai siswa dihitung ulang otomatis
- **Import siswa dari Excel** + kartu login otomatis
- **PWA**, mode gelap, responsif di HP dan desktop

## Struktur repo

| Folder | Isi |
|---|---|
| [`server/`](server/README.md) | REST API: Node.js, Express 5, Sequelize, PostgreSQL, JWT, socket.io, jest (315 test) |
| [`client/`](client/README.md) | Web: React 19, Vite, Tailwind CSS v4, React Router, Recharts, KaTeX, PWA |
| `docs/` | Screenshot untuk README |
| `PLAN.md` | Rencana dan checklist pengerjaan |

## Menjalankan di lokal

Butuh Node.js 20+ dan PostgreSQL.

```bash
# server
cd server
npm install
cp env-template.txt .env        # isi SECRET_KEY, sesuaikan user PostgreSQL di config/config.json
npx sequelize-cli db:create
npx sequelize-cli db:migrate
npx sequelize-cli db:seed:all
npm start                        # http://localhost:3000

# client (terminal lain)
cd client
npm install
cp env-template.txt .env
npm run dev                      # http://localhost:5173
```

Akun demo: `admin` / `admin123`, guru `siti.rahmawati` / `guru123`, siswa `2024001` / `siswa123`.

## Versi demo online

Buka [demonya](https://exam-guard-demo.vercel.app) sebagai Siswa di HP dan sebagai Guru di laptop, lalu lihat halaman Monitor saat siswa keluar dari halaman ujian.

- Masuk sebagai Siswa, Guru, atau Admin dengan satu klik, tanpa password.
- Setiap pengunjung yang memilih Siswa mendapat akun baru, dan token ujiannya langsung terisi.
- Data contoh tidak bisa diubah atau dihapus. Pengunjung tetap bisa membuat datanya sendiri.
- Data kembali seperti semula kalau 30 menit tidak ada yang masuk, atau setelah 24 jam.
- Halaman Monitor diperbarui tiap 5 detik, karena hosting gratis tidak cocok untuk socket yang terbuka terus. Versi biasa memakai socket.io dan berubah seketika.

Versi demo menyala dengan `DEMO_MODE=true` di server dan `VITE_DEMO_MODE=true` di client. Untuk ujian sungguhan, keduanya dikosongkan. Cara memasangnya ada di [server/README.md](server/README.md#deploy-demo-online).

## Hari ujian di sekolah

Persiapan, cukup sekali:

1. Masuk sebagai `admin`, **ganti passwordnya**, lalu hapus ujian, guru, dan siswa contoh. Password contoh tertulis di halaman ini, jadi siapa pun bisa memakainya.
2. Buat kelas, mata pelajaran, dan akun guru. Import siswa dari Excel, lalu bagikan kartu loginnya.
3. Coba dengan satu kelas dulu sebelum dipakai seluruh sekolah.

Hari ujian:

1. Sambungkan komputer sekolah ke WiFi ujian dan matikan mode tidurnya. Di `server/.env` isi `CLIENT_URL=http://IP-komputer:4173`, lalu jalankan `npm start`. Di `client` jalankan `npm run build`, lalu `npm run preview`. Siswa membuka `http://IP-komputer:4173`.
2. WiFi ujian dibuat **tanpa internet** dan hanya bisa mengakses komputer server. Isi `ALLOWED_IP` supaya siswa yang memakai data seluler ditolak. Siswa mematikan data seluler dan tetap tersambung walaupun HP memberi tahu bahwa WiFi-nya tidak punya internet.
3. Guru membuka **mode proyektor** untuk menampilkan token di depan kelas.
4. Siswa login dengan NIS di HP, memilih ujian, memasukkan token, lalu mengerjakan dalam layar penuh. Ingatkan siswa mengatur HP supaya layarnya tidak cepat mati, karena layar yang mati dihitung pelanggaran.
5. Guru memantau dari halaman **Monitor**, membuka kunci siswa yang terkunci, lalu melihat **Hasil** dan menilai essay.

Panduan lengkap jaringan ada di [server/README.md](server/README.md#panduan-jaringan-ujian-untuk-admin-it), dan cara tes di HP ada di [client/README.md](client/README.md#tes-di-hp-lewat-wifi).

## Lisensi

MIT, lihat [LICENSE](LICENSE).
