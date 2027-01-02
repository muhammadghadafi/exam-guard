# PLAN: Server Exam Guard

## Ide project
Aplikasi ujian online (CBT) untuk siswa SMA, dipakai dari HP. Fokus utama: **anti-curang**.
Web tidak bisa mengendalikan HP siswa, jadi strateginya **deteksi + tindak** secara berlapis:

1. Deteksi keluar web (pindah tab / aplikasi lain / keluar fullscreen) → dicatat sebagai pelanggaran + peringatan (client + server).
2. Auto-kunci: pelanggaran ke-N (`maxViolation`) → status `locked`, hanya Guru/Admin yang bisa membuka.
3. Token ujian 6 huruf, berganti tiap 15 menit, ditulis pengawas di papan.
4. Wajib WiFi sekolah: endpoint siswa hanya menerima IP dari jaringan sekolah (`ALLOWED_IP`), jadi data seluler ditolak.
5. WiFi ujian tanpa internet (server di komputer sekolah / LAN), diatur admin IT di router. Panduan ada di README.
6. Soal & opsi diacak per siswa.

## Role & hak akses
| Fitur | Admin | Guru | Siswa |
|---|---|---|---|
| Kelola kelas, mapel, akun, import siswa Excel | ✅ | ❌ | ❌ |
| CRUD ujian & soal | ✅ semua | ✅ miliknya | ❌ |
| Lihat token, monitor, unlock, nilai, export Excel, nilai essay | ✅ semua | ✅ miliknya | ❌ |
| Lihat ujian kelasnya, mulai (pakai token), jawab, selesai | ❌ | ❌ | ✅ |

## Entitas & relasi
- `Class`: name → hasMany `User`, belongsToMany `Exam` (through `ExamClass`)
- `User`: name, username (NIS/NIP, unique), password, role (`Admin`/`Guru`/`Siswa`), classId
- `Subject`: name → hasMany `Exam`
- `Exam`: title, subjectId, teacherId, duration (menit), startTime, endTime, token, tokenUpdatedAt, maxViolation (default 3), isShuffle
- `ExamClass`: examId, classId
- `Question`: examId, type (`pg`/`essay`), text, imgUrl, optionA–E, correctAnswer, point
- `Attempt`: examId, studentId, startedAt, finishedAt, score, status (`ongoing`/`finished`/`locked`), violationCount, questionOrder
- `Answer`: attemptId, questionId, answer, score
- `Violation`: attemptId, type (`tab`/`fullscreen`/`blur`)

## Endpoint
| Method | Path | Login | Role |
|---|---|---|---|
| POST | `/users/login` | ❌ | public (rate limit) |
| POST | `/users/demo-login` (body: role) | ❌ | public, khusus `DEMO_MODE` (rate limit) |
| GET | `/uploads/:fileName` (gambar soal) | ❌ | public, dari folder `uploads/` atau tabel `Images` (`DEMO_MODE`) |
| GET | `/users?search=&classId=&role=&page=` | ✅ | Admin |
| POST | `/users` | ✅ | Admin |
| GET | `/users/import/template` (download Excel) | ✅ | Admin |
| POST | `/users/import` (field `file`, respon: Excel kartu login) | ✅ | Admin |
| PUT/DELETE | `/users/:id` | ✅ | Admin |
| CRUD | `/classes` | ✅ | Admin (GET: Admin, Guru) |
| CRUD | `/subjects` | ✅ | Admin (GET: Admin, Guru) |
| GET | `/exams?search=&subjectId=&page=` | ✅ | Admin, Guru |
| POST | `/exams` | ✅ | Admin, Guru |
| GET/PUT/DELETE | `/exams/:id` | ✅ | Admin, Guru pemilik |
| GET | `/exams/:id/token` | ✅ | Admin, Guru pemilik |
| GET/POST | `/exams/:id/questions` (+ gambar) | ✅ | Admin, Guru pemilik |
| PUT/DELETE | `/questions/:id` | ✅ | Admin, Guru pemilik |
| PATCH | `/questions/:id/answer-key` (boleh setelah ujian berjalan, nilai dihitung ulang) | ✅ | Admin, Guru pemilik |
| POST | `/exams/:id/questions/import/preview` (Word `.docx`), `/exams/:id/questions/import/image` (gambar di pratinjau), `/exams/:id/questions/import` | ✅ | Admin, Guru pemilik |
| GET | `/exams/:id/monitor` | ✅ | Admin, Guru pemilik |
| GET | `/exams/:id/results` | ✅ | Admin, Guru pemilik |
| GET | `/exams/:id/results/export` | ✅ | Admin, Guru pemilik |
| GET | `/attempts/:id` (detail jawaban) | ✅ | Admin, Guru pemilik |
| PATCH | `/attempts/:id/unlock` | ✅ | Admin, Guru pemilik |
| PATCH | `/answers/:id/score` (essay) | ✅ | Admin, Guru pemilik |
| GET | `/student/exams` | ✅ | Siswa (+ checkNetwork) |
| POST | `/student/exams/:id/start` (body: token) | ✅ | Siswa (+ checkNetwork) |
| GET | `/student/attempts/:id` (soal tanpa kunci) | ✅ | Siswa pemilik |
| PUT | `/student/attempts/:id/answers` | ✅ | Siswa pemilik |
| POST | `/student/attempts/:id/violations` | ✅ | Siswa pemilik |
| POST | `/student/attempts/:id/finish` | ✅ | Siswa pemilik |

Socket (`socket.io`): guru join room `exam-<id>`, server emit `attempt:update` saat siswa start / pelanggaran / terkunci / selesai.

## Fitur opsional dipilih
- [x] Anti-curang lengkap
- [x] Import & export Excel (`exceljs`)
- [x] Import soal dari Word `.docx` (`jszip` + `@xmldom/xmldom`): naskah ujian biasa terbaca tanpa harus ikut template, pratinjau dulu, lalu simpan semua sekaligus
- [x] Monitor realtime (`socket.io`)
- [x] Gambar di soal (`multer`, simpan lokal `uploads/`, maks 2MB, gambar saja)
- [x] Testing jest + supertest
- [x] Soal essay (nilai manual guru)
- [x] Rate limit login (`express-rate-limit`)
- [x] Search & pagination
- [x] `helmet`

## Struktur folder
Root: `README.md`, `PLAN.md`, `docs/` (screenshot README), `server/` (semua kode di bawah ini), `client/`.
```
bin/www.js  app.js  vercel.json  config/  models/  migrations/  seeders/  data/
routes/        index.js, userRoutes, classRoutes, subjectRoutes, examRoutes,
               questionRoutes, attemptRoutes, answerRoutes, studentRoutes
controllers/   userController, classController, subjectController, examController,
               questionController, attemptController, answerController, studentController
middlewares/   authentication, authorization, examOwner, checkNetwork, demoGuard, errorHandler
helpers/       bcrypt.js, jwt.js, pagination.js, examToken.js, shuffle.js, wordReader.js, wordMath.js, wordQuestion.js,
               imageStorage.js (saveImage, hasImage, removeImage)
services/      excelService.js (createImportTemplate, importStudents, createLoginCards, exportResults), scoreService.js (getDeadline, calculateScore, finishAttempt, finishExpiredAttempts), demoService.js (checkDemoDatabase, resetDemo, prepareDemo)
utils/         multer.js, socket.js, rateLimit.js
uploads/       gambar soal
tests/
```
Nama file/folder baru di luar daftar ini diusulkan dulu ke user.

## Akun demo (seeder)
| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Guru | `siti.rahmawati` (Matematika), `andi.pratama` (B. Indonesia) | `guru123` |
| Siswa | `2024001`–`2024003` (X IPA 1), `2023001`–`2023003` (XI IPS 1), `2022001`–`2022003` (XII IPA 1) | `siswa123` |

## Database
`ujian_db` (development), `ujian_db_test` (test)

## Urutan kerja server
- [x] Setup: npm init, install, sequelize init, config
- [x] Model + migration + validasi
- [x] Seeder + data contoh (akun admin, guru, siswa demo)
- [x] helpers + middlewares
- [x] CRUD Class, Subject, User (+ search, pagination)
- [x] Exam + Question (+ upload gambar, token)
- [x] Alur siswa: start, jawab, pelanggaran, finish, hitung nilai
- [x] Monitor realtime (socket), unlock, nilai essay
- [x] Import/export Excel
- [x] Rate limit + helmet
- [x] Test per entitas
- [x] Cek keamanan + test akhir (153 test lolos, audit 0 high. Tes manual Postman di-skip karena sudah tercakup test otomatis)
- [x] README (+ panduan WiFi ujian untuk admin IT)
- [x] Tes setelah client jadi: ALLOWED_IP dengan IP WiFi asli dan monitor realtime (dari laptop), deteksi keluar web + peringatan (di iPhone asli), file Excel dibuka di Microsoft Excel

---

# CLIENT

Satu client (`client/`), React + Vite, dibagi per role. Siswa dirancang untuk HP; Admin & Guru nyaman di laptop dan tetap bisa di HP.
Semua aset (font, ikon, KaTeX) di-bundle, tanpa CDN, supaya jalan di WiFi ujian tanpa internet.

## Halaman
| Path | View | Role |
|---|---|---|
| `/login` | `Login` | public |
| `/student` | `StudentExams` (daftar ujian + input token) | Siswa |
| `/student/attempts/:id` | `ExamRoom` (layar ujian) | Siswa |
| `/exams` | `Exams` | Admin, Guru |
| `/exams/add`, `/exams/:id/edit` | `AddExam`, `EditExam` | Admin, Guru |
| `/exams/:id` | `ExamDetail` (soal + token + betulkan kunci) | Admin, Guru |
| `/exams/:id/token` | `TokenProjector` (layar penuh + hitung mundur) | Admin, Guru |
| `/exams/:id/questions/add`, `/exams/:id/questions/:questionId/edit` | `AddQuestion`, `EditQuestion` | Admin, Guru |
| `/exams/:id/questions/import` | `ImportQuestions` (upload Word + pratinjau) | Admin, Guru |
| `/exams/:id/monitor` | `Monitor` (realtime socket, unlock) | Admin, Guru |
| `/exams/:id/results` | `Results` (grafik, export Excel) | Admin, Guru |
| `/attempts/:id` | `AttemptDetail` (jawaban + nilai essay) | Admin, Guru |
| `/users`, `/users/add`, `/users/:id/edit` | `Users`, `AddUser`, `EditUser` | Admin |
| `/users/import` | `ImportUsers` | Admin |
| `/classes`, `/subjects` | `Classes`, `Subjects` | Admin |

Route guard: `RoleRoute roles={[...]}`. Setelah login: Siswa → `/student`, Guru → `/exams`, Admin → `/users`.

## Anti-curang di ExamRoom
- Fullscreen otomatis (Android; iPhone Safari tidak mendukung fullscreen web)
- `visibilitychange` / `blur` / keluar fullscreen → 1 laporan pelanggaran per kejadian
- Peringatan "Pelanggaran x/y", layar terkunci "Hubungi guru"
- Copy/paste/klik kanan/seleksi teks dimatikan, tombol back ditahan, konfirmasi sebelum tutup halaman
- Layar HP dijaga tetap nyala dengan video hening (`SilentVideo`), karena layar yang mati dihitung pelanggaran. `navigator.wakeLock` tidak dipakai: hanya jalan di HTTPS
- Timer dari `deadline` server, simpan otomatis, ragu-ragu (localStorage `doubtful-<attemptId>`), konfirmasi sebelum selesai
- Jawaban dicatat dulu di HP (localStorage `unsent-<attemptId>`), dihapus setelah server menyimpannya, dan dikirim ulang tiap 5 detik
- Waktu habis: ujian baru ditutup setelah semua jawaban terkirim. Server menerima jawaban sampai 30 detik setelah batas waktu
- Login siswa diperpanjang setiap mulai ujian, supaya tidak habis di tengah ujian

## Library
`react-router`, `axios`, `tailwindcss` + `@tailwindcss/vite`, `toastify-js`, `socket.io-client`, `lucide-react`, `recharts`, `katex`, `vite-plugin-pwa`, `@fontsource-variable/plus-jakarta-sans`

## Struktur
```
client/src/
├── main.jsx  App.jsx  index.css
├── assets/      silentVideo.mp4
├── constants/   baseUrl.js, isDemo.js
├── helpers/     api.js, notification.js, formatDate.js, downloadFile.js
├── contexts/    initialContext.js (themeContext), ThemeProvider.jsx
├── socket/      socket.js
├── views/       (lihat tabel halaman) + Login, BaseLayout, NotFound
└── components/  Navbar, Loading, EmptyState, ErrorMessage, Pagination, ConfirmModal,
                 StatusBadge, Button, ExamForm, QuestionForm, UserForm,
                 MathText, Timer, QuestionNav, ScoreChart, SilentVideo, DemoLogin
```

## Desain
Tenang & terpercaya: teal tua + aksen amber, font Plus Jakarta Sans. Mode gelap hanya untuk Admin/Guru; layar siswa selalu terang, kontras, tombol besar.

## Urutan kerja client
- [x] Setup Vite, Tailwind, font, lint, env, `.gitignore`
- [x] Fondasi: baseUrl, api, showNotification, tema (Context), App.jsx + RoleRoute, BaseLayout, Navbar, komponen dasar
- [x] Login (redirect per role) + logout
- [x] Admin: Classes, Subjects, Users (search, filter, pagination), Add/Edit User, Import Excel
- [x] Guru: Exams, Add/Edit Exam, ExamDetail + soal (gambar, rumus), TokenProjector
- [x] Siswa: StudentExams + token, ExamRoom (anti-curang, timer, autosave, ragu-ragu, konfirmasi)
- [x] Guru: Monitor realtime, Results + grafik + export, AttemptDetail + nilai essay
- [x] PWA, NotFound, judul tab, favicon, code splitting
- [x] Lint, build, audit, cek keamanan client
- [x] Import soal dari Word: halaman ImportQuestions + template-soal.docx
- [x] Layar HP tetap nyala selama ujian + peringatan di layar mulai
- [x] Betulkan kunci jawaban setelah ujian berjalan, nilai siswa dihitung ulang
- [x] Tes di iPhone asli: layar tetap nyala selama ujian, pindah aplikasi dihitung pelanggaran
- [ ] Tes di HP Android asli: layar penuh, layar tetap nyala, pindah aplikasi dihitung pelanggaran

---

# PORTOFOLIO

Aplikasi ini dipakai untuk portofolio, belum ditawarkan ke sekolah. Demo online ada di https://exam-guard-demo.vercel.app (server `https://exam-guard-demo-api.vercel.app`), menyala dengan `DEMO_MODE=true` (server) dan `VITE_DEMO_MODE=true` (client):
- Masuk sekali klik sebagai Siswa, Guru, atau Admin. Siswa selalu dapat akun baru dan token langsung terisi.
- Data contoh (`data/*.json` + `data/demoAttempts.json`) dikunci `demoGuard`, dan diisi ulang `prepareDemo` saat ada yang masuk setelah 30 menit sepi atau setelah 24 jam.
- Gambar soal disimpan di tabel `Images`, karena Vercel tidak bisa menyimpan file. Versi biasa tetap memakai `uploads/`.
- Halaman Monitor mengambil data tiap 5 detik. Versi biasa tetap realtime lewat socket.

## Urutan kerja
- [x] Nama aplikasi jadi Exam Guard
- [x] Versi demo
- [x] Deploy: client dan server di Vercel, database di Neon (Render minta kartu pembayaran, jadi tidak dipakai)
- [x] README: link demo + screenshot
- [x] Repo dibuat publik, lalu masuk ke web portofolio (https://muhammad-ghadafi.vercel.app dan https://muhammad-ghadafi-idcard.vercel.app)
