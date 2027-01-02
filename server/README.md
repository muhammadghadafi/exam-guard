# Exam Guard (Server)

REST API untuk Exam Guard, aplikasi ujian online (CBT) yang dikerjakan siswa lewat HP, dengan fokus **anti-curang**.

- Siswa yang keluar dari halaman ujian (pindah tab atau aplikasi, keluar fullscreen) tercatat sebagai pelanggaran. Setelah batas tertentu, ujiannya **terkunci otomatis**.
- Ujian hanya bisa dimulai dengan **token 6 huruf yang berganti tiap 15 menit**, yang ditulis pengawas di papan.
- Endpoint siswa hanya menerima request dari **jaringan WiFi sekolah**, jadi siswa yang memakai data seluler ditolak.
- Urutan soal dan opsi jawaban **diacak per siswa**.
- Guru bisa memantau siswa **secara realtime** (socket.io), membuka kunci, menilai essay, dan mengunduh nilai ke Excel.
- Admin bisa **import akun siswa dari Excel** dan langsung mendapat kartu login berisi password yang siap dicetak.

## Tech stack

Node.js, Express 5, Sequelize, PostgreSQL, JWT, bcryptjs, socket.io, multer, exceljs, jszip + @xmldom/xmldom (baca Word), helmet, express-rate-limit, Jest + Supertest

## Role

| Fitur | Admin | Guru | Siswa |
|---|---|---|---|
| Kelola kelas, mapel, akun, import siswa Excel | ✅ | ❌ | ❌ |
| CRUD ujian & soal | ✅ semua | ✅ miliknya | ❌ |
| Token, monitor, buka kunci, nilai, nilai essay, export Excel | ✅ semua | ✅ miliknya | ❌ |
| Lihat ujian kelasnya, mengerjakan ujian | ❌ | ❌ | ✅ |

## ERD

```mermaid
erDiagram
    Classes ||--o{ Users : "punya siswa"
    Classes ||--o{ ExamClasses : ""
    Exams ||--o{ ExamClasses : "untuk kelas"
    Subjects ||--o{ Exams : ""
    Users ||--o{ Exams : "guru (teacherId)"
    Exams ||--o{ Questions : ""
    Exams ||--o{ Attempts : ""
    Users ||--o{ Attempts : "siswa (studentId)"
    Attempts ||--o{ Answers : ""
    Questions ||--o{ Answers : ""
    Attempts ||--o{ Violations : ""

    Classes {
        int id PK
        string name UK
    }
    Users {
        int id PK
        string name
        string username UK
        string password
        string role
        int classId FK
    }
    Subjects {
        int id PK
        string name UK
    }
    Exams {
        int id PK
        string title
        int subjectId FK
        int teacherId FK
        int duration
        date startTime
        date endTime
        string token
        date tokenUpdatedAt
        int maxViolation
        boolean isShuffle
    }
    ExamClasses {
        int id PK
        int examId FK
        int classId FK
    }
    Questions {
        int id PK
        int examId FK
        string type
        text text
        string imgUrl
        text optionA_E
        string correctAnswer
        int point
    }
    Attempts {
        int id PK
        int examId FK
        int studentId FK
        date startedAt
        date finishedAt
        float score
        string status
        int violationCount
        json questionOrder
    }
    Answers {
        int id PK
        int attemptId FK
        int questionId FK
        text answer
        float score
    }
    Violations {
        int id PK
        int attemptId FK
        string type
    }
    Images {
        int id PK
        string fileName UK
        blob data
    }
```

`Images` hanya terisi di versi demo online. Di versi biasa, gambar soal disimpan di folder `uploads/`.

## Menjalankan di lokal

Prasyarat: Node.js 20+ dan PostgreSQL.

```bash
cd server
npm install
```

1. Salin `env-template.txt` menjadi `.env`, lalu isi nilainya (lihat tabel di bawah).
2. Sesuaikan `username` dan `password` PostgreSQL di `config/config.json`.
3. Siapkan database:

```bash
npx sequelize-cli db:create
npx sequelize-cli db:migrate
npx sequelize-cli db:seed:all
npm start
```

Server berjalan di `http://localhost:3000`.

### Environment variable

| Nama | Wajib | Keterangan |
|---|---|---|
| `PORT` | ❌ | Port server, default `3000` |
| `SECRET_KEY` | ✅ | Kunci JWT, string acak yang panjang. Server tidak mau start kalau kosong. |
| `ALLOWED_IP` | ❌ | Awalan IP jaringan WiFi sekolah, boleh lebih dari satu (pisahkan dengan koma), contoh `192.168.10.,10.10.`. Kosong = pengecekan dilewati (untuk development). |
| `CLIENT_URL` | ✅ di production | Alamat client untuk CORS dan socket. Boleh lebih dari satu, pisahkan dengan koma, contoh `http://localhost:5173,http://192.168.10.5:5173`. Kosong = semua alamat diizinkan. |
| `DATABASE_URL` | ✅ di production | URL PostgreSQL saat `NODE_ENV=production`. Koneksinya memakai SSL, contoh: Neon. |
| `DEMO_MODE` | ❌ | Isi `true` hanya untuk demo online: masuk tanpa password, data contoh dikunci, dan **semua data dihapus lalu diisi ulang** saat ada yang masuk setelah 30 menit sepi atau setelah 24 jam. Ditolak kalau nama database tidak mengandung `demo`. |
| `TRUST_PROXY` | ❌ | Jumlah proxy di depan server, contoh `1` untuk Nginx atau hosting online. Kosongkan di jaringan sekolah, supaya siswa tidak bisa memalsukan IP. |

### Akun demo (dari seeder)

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Guru (Matematika) | `siti.rahmawati` | `guru123` |
| Guru (B. Indonesia) | `andi.pratama` | `guru123` |
| Siswa X IPA 1 | `2024001`, `2024002`, `2024003` | `siswa123` |
| Siswa XI IPS 1 | `2023001`, `2023002`, `2023003` | `siswa123` |
| Siswa XII IPA 1 | `2022001`, `2022002`, `2022003` | `siswa123` |

## Testing

```bash
npm run dbTest        # sekali saja: buat database test
npm run migrateTest   # sekali saja / setiap ada migration baru
npm test
```

Hasil saat ini: 9 file test, 315 test lolos.

## Deploy demo online

Demo berjalan di [Vercel](https://vercel.com) dengan database [Neon](https://neon.tech), keduanya paket gratis. Server dan client adalah dua project Vercel dari repo yang sama.

1. Buat database Neon yang namanya mengandung `demo`, contoh `exam_guard_demo`.
2. Buat project Vercel dengan root directory `server`, region yang sama dengan database, lalu isi `DATABASE_URL`, `SECRET_KEY`, `CLIENT_URL` (alamat web demo), `DEMO_MODE=true`, dan `TRUST_PROXY=1`.
3. Buat project Vercel kedua untuk client, lihat [client/README.md](../client/README.md#deploy).

Setiap ada perubahan di branch `main`, keduanya terpasang otomatis dan migration dijalankan oleh `buildCommand` di `vercel.json`. Data contoh terisi sendiri saat pengunjung pertama masuk.

Vercel menjalankan `app.js` langsung (tanpa `bin/www.js`), tidak bisa menyimpan file, dan tidak cocok untuk socket yang terbuka terus. Karena itu, di versi demo:
- gambar soal disimpan di tabel `Images`, lewat `helpers/imageStorage.js`
- halaman Monitor mengambil data tiap 5 detik, tanpa socket
- file Word yang diimpor maksimal 4,5MB (versi biasa 5MB), karena Vercel menolak kiriman yang lebih besar

## Panduan jaringan ujian (untuk admin IT)

Web tidak bisa mematikan data seluler atau memblokir aplikasi lain di HP siswa. Karena itu, pengamanan jaringan dilakukan di dua tempat:

1. **Server hanya menerima siswa dari WiFi sekolah.** Isi `ALLOWED_IP` dengan awalan IP jaringan WiFi ujian.
   - Contoh: kalau HP yang tersambung ke WiFi ujian mendapat IP `192.168.10.xxx`, isi `ALLOWED_IP=192.168.10.`
   - Siswa yang memakai data seluler akan mendapat pesan `Please connect to the school WiFi`.
2. **WiFi ujian tanpa internet (disarankan).** Jalankan server dan client di komputer sekolah (jaringan lokal), lalu atur router/access point WiFi ujian supaya:
   - **tidak punya akses internet** (matikan WAN atau pasang firewall untuk SSID ujian), sehingga Google dan situs lain tidak bisa dibuka
   - hanya bisa mengakses IP komputer server (contoh `192.168.10.5`)
   - memakai SSID dan password khusus ujian yang diganti setiap periode ujian

   Kalau kedua langkah ini dipakai bersama, HP siswa praktis hanya bisa membuka web ujian.
3. Kalau server ditaruh di belakang reverse proxy (Nginx atau hosting online), IP asli siswa hanya terbaca kalau `TRUST_PROXY` diisi jumlah proxy-nya (biasanya `1`). Tanpa itu, pengecekan `ALLOWED_IP` tidak akan cocok.

Alur di hari ujian:
1. Guru membuka halaman token (mode proyektor) atau `GET /exams/:id/token`, lalu menampilkannya di depan kelas. Token berganti otomatis tiap 15 menit.
2. Siswa mematikan data seluler, login dengan NIS, memilih ujian, lalu memasukkan token. Kalau HP memberi tahu bahwa WiFi-nya tidak punya internet, siswa tetap memilih tersambung.
3. Guru memantau dari halaman monitor. Kalau ujian siswa terkunci karena pelanggaran, guru bisa membukanya kembali.

---

## API Docs

Base URL: `http://localhost:3000`

Endpoint yang butuh login memakai header:

```
Authorization: Bearer <access_token>
```

### Error umum

| Status | Contoh response | Kapan |
|---|---|---|
| 400 | `{ "message": "Validation error", "errors": [{ "field": "title", "message": "Title is required" }] }` | Validasi data gagal |
| 400 | `{ "message": "Invalid input" }` | Id atau query tidak valid (contoh `/exams/abc`) |
| 401 | `{ "message": "Please login first" }` | Tanpa token, token salah atau kedaluwarsa, atau user sudah dihapus |
| 403 | `{ "message": "You dont have any access" }` | Role tidak sesuai, atau bukan pemilik data |
| 403 | `{ "message": "Please connect to the school WiFi" }` | Siswa di luar jaringan sekolah |
| 403 | `{ "message": "Sample data cannot be changed in demo mode" }` | Versi demo: data contoh dikunci |
| 404 | `{ "message": "Data not found" }` | Data atau route tidak ada |
| 413 | `{ "message": "Request body is too large" }` | Body lebih dari 100kb |
| 429 | `{ "message": "Too many login attempts, please try again in 15 minutes" }` | Login gagal 10 kali dalam 15 menit |
| 500 | `{ "message": "Internal Server Error" }` | Error server |

---

### Auth & User

#### `POST /users/login`
Public. Dibatasi 10 kali login gagal per 15 menit (per IP + username).

Body:
```json
{ "username": "admin", "password": "admin123" }
```
Response `200`:
```json
{
  "message": "Success login",
  "access_token": "eyJhbGciOi...",
  "user": { "id": 1, "name": "Budi Santoso", "username": "admin", "role": "Admin", "classId": null }
}
```
Error: `400` username atau password kosong, `401` `{ "message": "invalid username or email or password" }`, `429`.

#### `POST /users/demo-login` (khusus versi demo)
Public, tanpa password. Hanya aktif kalau `DEMO_MODE=true`, selain itu `404`. Dibatasi 30 kali per 15 menit per IP.

Body (`Siswa`, `Guru`, atau `Admin`):
```json
{ "role": "Siswa" }
```
Response `200` sama seperti `POST /users/login`. `Siswa` selalu mendapat akun baru di kelas X IPA 1, `Guru` dan `Admin` masuk ke akun contoh. Kalau data contoh masih kosong, sudah 30 menit tidak ada yang masuk, atau umurnya lewat 24 jam, semua data diisi ulang dulu.

Error: `400` role tidak dikenal, `404`, `429`.

#### `GET /users` (Admin)
Query (opsional): `search` (nama atau NIS), `role`, `classId`, `page` (default 1), `limit` (default 10, maksimal 100).

Response `200`:
```json
{
  "message": "Success read users",
  "users": [{ "id": 4, "name": "Aisyah Putri", "username": "2024001", "role": "Siswa", "classId": 1, "Class": { "id": 1, "name": "X IPA 1" } }],
  "totalUsers": 12,
  "totalPages": 2,
  "currentPage": 1
}
```

#### `GET /users/:id` (Admin)
Response `200`: `{ "message": "Success read user with id 4", "user": { ... } }`. Error `404`.

#### `POST /users` (Admin)
Body:
```json
{ "name": "Joko Susilo", "username": "2024099", "password": "siswa123", "role": "Siswa", "classId": 1 }
```
- `role`: `Admin` / `Guru` / `Siswa`
- `classId` wajib untuk Siswa, dan diabaikan untuk role lain
- Password minimal 6 karakter

Response `201`: `{ "message": "Success create new user", "user": { "id": 13, "name": "Joko Susilo", ... } }`
Error `400`: `Username already taken`, `Class is required for student`, dll.

#### `PUT /users/:id` (Admin)
Body sama seperti `POST /users`. `password` boleh dikosongkan; kalau diisi, password user di-reset.
Response `200`: `{ "message": "Success edit user with id 13", "user": { ... } }`
Error `400` `You cannot change your own role`, `404`.

#### `DELETE /users/:id` (Admin)
Response `200`: `{ "message": "Success delete user with id 13" }`
Error `400` `You cannot delete your own account` / `User still has exams`, `404`.

#### `GET /users/import/template` (Admin)
Response `200`: file `template-import-siswa.xlsx` dengan kolom **NIS | Nama | Kelas | Password (boleh kosong)**.

#### `POST /users/import` (Admin)
Body `multipart/form-data`, field `file`: file `.xlsx`, maksimal 2MB dan 500 siswa (30 di versi demo).
- Nama kelas harus sudah ada (tidak peka huruf besar/kecil).
- Password yang dikosongkan diganti password acak 6 karakter.
- Kalau ada satu baris saja yang salah, tidak ada data yang disimpan.

Response `201`: file Excel **kartu login** (No, NIS, Nama, Kelas, Password). Header `X-Total-Imported` berisi jumlah siswa.

Error `400`:
```json
{
  "message": "Import failed, please fix the rows below",
  "errors": [
    { "row": 2, "message": "Class \"X IPA 9\" not found" },
    { "row": 7, "message": "NIS 2024001 already registered" }
  ]
}
```
Error lain: `Please upload an Excel file`, `Only .xlsx files are allowed`, `Invalid Excel file`.

---

### Kelas & Mapel

| Method | Path | Role | Body |
|---|---|---|---|
| GET | `/classes` | Admin, Guru | |
| POST | `/classes` | Admin | `{ "name": "X IPS 2" }` |
| PUT | `/classes/:id` | Admin | `{ "name": "X IPS 3" }` |
| DELETE | `/classes/:id` | Admin | |
| GET | `/subjects` | Admin, Guru | |
| POST | `/subjects` | Admin | `{ "name": "Kimia" }` |
| PUT | `/subjects/:id` | Admin | `{ "name": "Kimia Dasar" }` |
| DELETE | `/subjects/:id` | Admin | |

Response:
- `GET /classes`: `{ "message": "Success read classes", "classes": [{ "id": 1, "name": "X IPA 1" }] }`. Bentuk response mapel sama, dengan key `subjects`.
- `POST`: `201` `{ "message": "Success create new class", "class": { "id": 4, "name": "X IPS 2" } }`

Error:
- `400` `Class name already exists`
- `400` `Class still has students` (kelas masih punya siswa)
- `400` `Subject still has exams` (mapel masih dipakai ujian)
- `404`

---

### Ujian (Admin, Guru)

Guru hanya bisa mengakses ujian miliknya; Admin bisa mengakses semua ujian.

#### `GET /exams`
Query: `search` (judul), `subjectId`, `page`, `limit`.
Response `200`:
```json
{
  "message": "Success read exams",
  "exams": [{
    "id": 1, "title": "Penilaian Akhir Semester Ganjil Matematika", "subjectId": 1, "teacherId": 2,
    "duration": 90, "startTime": "2026-12-01T00:00:00.000Z", "endTime": "2027-12-31T08:00:00.000Z",
    "maxViolation": 3, "isShuffle": true,
    "Subject": { "id": 1, "name": "Matematika" },
    "Teacher": { "id": 2, "name": "Siti Rahmawati" },
    "Classes": [{ "id": 1, "name": "X IPA 1" }, { "id": 3, "name": "XII IPA 1" }]
  }],
  "totalExams": 1, "totalPages": 1, "currentPage": 1
}
```

#### `GET /exams/:id`
Response `200`: `{ "message": "...", "exam": { ... }, "totalQuestions": 6, "totalAttempts": 0 }`

`totalAttempts` adalah jumlah siswa yang sudah mulai. Kalau lebih dari 0, soal tidak bisa diubah lagi, kecuali kunci jawabannya.

#### `POST /exams`
Body:
```json
{
  "title": "Ulangan Harian Fisika",
  "subjectId": 3,
  "duration": 45,
  "startTime": "2026-12-20T07:00:00+07:00",
  "endTime": "2026-12-20T12:00:00+07:00",
  "maxViolation": 3,
  "isShuffle": true,
  "classIds": [1, 3]
}
```
- `teacherId` otomatis diisi dengan id akun yang login
- `maxViolation` (default 3) dan `isShuffle` (default `true`) opsional

Response `201`: `{ "message": "Success create new exam", "exam": { ..., "classIds": [1, 3] } }`
Error `400`: `Please choose at least one class`, `Invalid class`, `End time must be after start time`.

#### `PUT /exams/:id`
Body sama seperti `POST /exams`. Daftar kelas diganti seluruhnya dengan `classIds` yang baru.

#### `DELETE /exams/:id`
Response `200`. Error `400` `Exam already has attempts`: ujian yang sudah dikerjakan siswa tidak bisa dihapus, supaya nilainya tidak hilang.

#### `GET /exams/:id/token`
Response `200`:
```json
{ "message": "Success read token for exam with id 1", "token": "K7PQ2M", "expiredAt": "2026-12-14T00:45:00.000Z" }
```
Token dibuat ulang otomatis setelah 15 menit.

---

### Soal (Admin, Guru pemilik ujian)

#### `GET /exams/:id/questions`
Response `200`: `{ "message": "...", "questions": [{ "id": 1, "type": "pg", "text": "...", "imgUrl": null, "optionA": "5", ..., "correctAnswer": "B", "point": 2 }] }`

#### `POST /exams/:id/questions`
Body bisa berupa JSON, atau `multipart/form-data` kalau ada gambar (field `image`: jpg/png/webp, maksimal 2MB).

Soal pilihan ganda:
```json
{ "type": "pg", "text": "Satuan gaya adalah ...", "optionA": "Joule", "optionB": "Newton", "optionC": "Watt", "optionD": "Pascal", "optionE": "", "correctAnswer": "B", "point": 2 }
```
Soal essay (opsi dan kunci jawaban diabaikan):
```json
{ "type": "essay", "text": "Jelaskan hukum Newton 1!", "point": 10 }
```
Response `201`: `{ "message": "Success create new question", "question": { ..., "imgUrl": "/uploads/1797...png" } }`
Gambar bisa dibuka di `http://localhost:3000/uploads/<nama-file>`.

Error `400`:
- `Option A to D are required for multiple choice`
- `Correct answer option is empty`
- `Only jpg, png, or webp images are allowed`
- `File size must be less than 2MB`
- `Exam already has attempts, questions cannot be changed`

#### `PUT /questions/:id`
Body sama seperti `POST`. Kalau ada gambar baru, gambar lama dihapus.

#### `PATCH /questions/:id/answer-key`
Membetulkan kunci jawaban yang salah. Bisa dilakukan kapan saja, termasuk saat ujian berjalan atau sudah selesai.
- Nilai siswa yang sudah selesai dihitung ulang. Nilai essay dan waktu selesainya tidak berubah.
- Siswa yang masih mengerjakan dinilai dengan kunci baru saat selesai.
- Kalau gagal di tengah, kunci dan semua nilai kembali seperti semula.

Body:
```json
{ "correctAnswer": "B" }
```
Response `200`, `totalRecalculated` adalah jumlah siswa yang nilainya dihitung ulang:
```json
{ "message": "Success fix answer key of question with id 1", "question": { "id": 1, "type": "pg", ..., "correctAnswer": "B", "point": 2 }, "totalRecalculated": 32 }
```
Error `400`:
- `Essay question has no answer key`
- `Correct answer must be A, B, C, D, or E`
- `Correct answer option is empty`

#### `DELETE /questions/:id`
Response `200`. Gambar soal ikut dihapus.

#### `POST /exams/:id/questions/import/preview`
Membaca soal dari file Word, **belum disimpan** ke database. `multipart/form-data`, field `document`: file `.docx` maksimal 5MB, maksimal 100 soal.

Naskah ujian biasa bisa langsung dibaca, tidak harus memakai template. Bentuk paling sederhananya (contoh lengkap di `client/public/template-soal.docx`):
```
1. Ibu kota Indonesia adalah ...
A. Bandung
B. Jakarta
C. Surabaya
D. Medan
Kunci: B
Poin: 2

2. Jelaskan proses fotosintesis!
Jenis: Essay
Poin: 10
```
- **Nomor dan pilihan** boleh diketik manual atau penomoran otomatis Word. Pilihan boleh `A.`, `a)`, `(A)`, sebaris, dua kolom, atau di dalam tabel.
- **Kunci jawaban**: `Kunci: B` di bawah soal, daftar `KUNCI JAWABAN` di akhir (baris atau tabel), atau pilihan yang ditebalkan, diberi warna, atau diberi bintang. Kalau tidak jelas, kunci dikosongkan supaya diisi guru.
- **Bagian ujian** seperti `A. PILIHAN GANDA` dan `B. ESSAY` dikenali. Soal tanpa pilihan dianggap essay. Poin kosong = 1.
- **Teks atau gambar** "untuk menjawab soal nomor 5-7" disalin ke tiap soal itu, karena urutan soal bisa diacak.
- **Rumus** Word (Equation) diubah menjadi LaTeX `$...$`. Rumus MathType dan Equation versi lama ditulis `[rumus tidak terbaca]`.
- **Gambar**: satu per soal (jpg/png/webp maksimal 2MB), langsung disimpan di `uploads/`. Yang tidak bisa dipakai dihitung di `skippedImages`, termasuk grafik, panah, atau tanda akar yang digambar langsung di Word. `isImageChanged` bernilai `true` kalau di Word gambarnya dipotong atau diberi tulisan.
- `skippedLines` berisi baris yang tidak dijadikan soal (judul, petunjuk, pembahasan), untuk dicek kalau ada soal yang kurang.

Pembacanya ada di `helpers/`: `wordReader.js` membaca isi file menjadi baris teks, `wordMath.js` mengubah rumus, `wordQuestion.js` menyusun baris menjadi soal.

Response `200`:
```json
{
  "message": "Success read 2 questions from Word file",
  "questions": [{ "type": "pg", "text": "...", "optionA": "Bandung", ..., "correctAnswer": "B", "point": 2, "imgUrl": null, "isImageChanged": false, "skippedImages": 0 }],
  "skippedImages": 0,
  "skippedLines": ["ULANGAN HARIAN"]
}
```
Error `400`: `Please upload a Word file`, `Only .docx files are allowed`, `File size must be less than 5MB`, `Word file cannot be read`, `Word file is too long, maximum 100 questions per file`, `No questions found, please follow the template format`, `Maximum 100 questions per file`, `Exam already has attempts, questions cannot be changed`

#### `POST /exams/:id/questions/import/image`
Upload gambar untuk soal di pratinjau, misalnya grafik yang tidak terbaca dari Word. `multipart/form-data`, field `image`: jpg/png/webp, maksimal 2MB. `imgUrl` dari sini dikirim lagi saat menyimpan soal.

Response `201`: `{ "message": "Success upload image", "imgUrl": "/uploads/1797...png" }`

Error `400`: `Please upload an image`, `Only jpg, png, or webp images are allowed`, `File size must be less than 2MB`, `Exam already has attempts, questions cannot be changed`

#### `POST /exams/:id/questions/import`
Menyimpan banyak soal sekaligus (hasil pratinjau yang sudah dicek guru). Kalau satu soal salah, tidak ada yang disimpan. Body JSON maksimal 1MB:
```json
{ "questions": [{ "type": "pg", "text": "...", "optionA": "...", "optionB": "...", "optionC": "...", "optionD": "...", "optionE": "", "correctAnswer": "B", "point": 2, "imgUrl": "/uploads/1797...png" }] }
```
`imgUrl` hanya diterima kalau berasal dari pratinjau atau upload gambar di atas (file ada di `uploads/` dan belum dipakai soal lain), selain itu diabaikan.

Response `201`: `{ "message": "Success import 2 questions", "totalImported": 2 }`

Error `400`: `Questions are required`, `Maximum 100 questions per import`, `Question number 2: Correct answer option is empty`, `Exam already has attempts, questions cannot be changed`

---

### Monitor, hasil & penilaian (Admin, Guru pemilik ujian)

#### `GET /exams/:id/monitor`
Semua siswa di kelas peserta, termasuk yang belum mulai.
```json
{
  "message": "Success read monitor for exam with id 1",
  "exam": { "id": 1, "title": "...", "duration": 90, "maxViolation": 3, "Classes": [...] },
  "summary": { "notStarted": 4, "ongoing": 0, "locked": 1, "finished": 1 },
  "students": [{
    "id": 4, "name": "Aisyah Putri", "username": "2024001", "Class": { "id": 1, "name": "X IPA 1" },
    "attempt": { "id": 1, "status": "finished", "violationCount": 0, "startedAt": "...", "finishedAt": "...", "deadline": "..." }
  }]
}
```
`attempt` bernilai `null` kalau siswa belum mulai.

#### `GET /exams/:id/results`
```json
{
  "message": "...",
  "exam": { ... },
  "summary": { "totalFinished": 1, "average": 70, "highest": 70, "lowest": 70 },
  "results": [{ "id": 1, "Student": { ... }, "status": "finished", "score": 70, "violationCount": 0, "startedAt": "...", "finishedAt": "...", "pendingEssay": 0 }]
}
```
`pendingEssay` adalah jumlah jawaban essay yang belum dinilai.

#### `GET /exams/:id/results/export`
Response `200`: file Excel nilai semua siswa peserta (NIS, nama, kelas, status, nilai, essay yang belum dinilai, pelanggaran, waktu mulai dan selesai).

#### `GET /attempts/:id`
Detail jawaban satu siswa, sesuai urutan soal yang dia lihat, lengkap dengan kunci jawaban dan riwayat pelanggaran.
```json
{
  "attempt": { "id": 1, "status": "finished", "score": 70, ... },
  "exam": { "id": 1, "title": "..." },
  "student": { "id": 4, "name": "Aisyah Putri", ... },
  "questions": [{ "number": 1, "questionId": 5, "type": "pg", "text": "...", "optionA": "...", "correctAnswer": "C", "point": 2, "answer": { "id": 3, "answer": "C", "score": 2 } }],
  "violations": [{ "id": 1, "type": "tab", "createdAt": "..." }]
}
```

#### `PATCH /attempts/:id/unlock`
Membuka ujian siswa yang terkunci. Jumlah pelanggarannya **tidak** di-reset, jadi satu pelanggaran lagi akan langsung mengunci ujiannya lagi. Kalau waktunya sudah habis, ujian langsung ditutup dan dinilai.

Response `200`: `{ "message": "Success unlock attempt with id 2", "attempt": { "id": 2, "status": "ongoing" } }`
Error `400` `Attempt is not locked`.

#### `PATCH /answers/:id/score`
Menilai jawaban essay. Hanya bisa dilakukan setelah siswa selesai.

Body:
```json
{ "score": 8 }
```
Response `200`:
```json
{ "message": "Success score answer with id 3", "answer": { "id": 3, "questionId": 6, "score": 8 }, "attemptScore": 60 }
```
Error `400`:
- `Only essay answers can be scored manually`
- `Score must be between 0 and 10` (maksimal sesuai poin soal)
- `Attempt is not finished yet`

---

### Siswa (role Siswa, wajib dari WiFi sekolah)

#### `GET /student/exams`
Daftar ujian untuk kelas siswa. Nilai **tidak** ditampilkan ke siswa.
```json
{
  "message": "Success read exams",
  "exams": [{
    "id": 1, "title": "...", "duration": 90, "startTime": "...", "endTime": "...",
    "Subject": { "id": 1, "name": "Matematika" }, "Teacher": { "id": 2, "name": "Siti Rahmawati" },
    "examStatus": "open",
    "attempt": { "id": 1, "status": "ongoing" }
  }]
}
```
- `examStatus`: `upcoming` / `open` / `closed`
- `attempt` bernilai `null` kalau siswa belum mulai
- Di versi demo, ujian yang bisa dimulai juga membawa `token`, karena tidak ada pengawas yang membagikannya

#### `POST /student/exams/:id/start`
Body:
```json
{ "token": "K7PQ2M" }
```
Token tidak peka huruf besar/kecil.
- `201` `Success start exam`: attempt baru
- `200` `Success continue exam`: siswa sudah pernah mulai (misalnya HP mati), jadi lanjut di attempt yang sama

Response:
```json
{ "message": "Success start exam", "access_token": "eyJhbGciOi...", "attempt": { "id": 1, "status": "ongoing", "startedAt": "..." } }
```
`access_token` adalah login baru untuk siswa. Client memakainya untuk menggantikan token lama, supaya login dari hari sebelumnya tidak habis di tengah ujian.

Error:
- `400` `Invalid or expired token`, `Exam has not started yet`, `Exam is closed`, `You have finished this exam`
- `403` `Your exam is locked, please contact your teacher`
- `404` ujian bukan untuk kelas siswa

#### `GET /student/attempts/:id`
Soal sesuai urutan acak milik siswa. **Kunci jawaban tidak dikirim.**
```json
{
  "attempt": { "id": 1, "status": "ongoing", "startedAt": "...", "deadline": "...", "serverTime": "...", "violationCount": 0, "maxViolation": 3 },
  "exam": { "id": 1, "title": "...", "Subject": { "id": 1, "name": "Matematika" } },
  "questions": [{
    "id": 5, "number": 1, "type": "pg", "text": "...", "imgUrl": null,
    "options": [{ "key": "C", "text": "7" }, { "key": "A", "text": "5" }],
    "answer": null
  }]
}
```
`deadline` dipakai client untuk timer: nilainya mana yang lebih dulu antara waktu mulai + durasi atau jam tutup ujian. `serverTime` adalah jam server saat response dikirim, supaya timer tetap benar walaupun jam HP siswa salah.

#### `PUT /student/attempts/:id/answers`
Simpan otomatis satu jawaban. Untuk PG, `answer` diisi key opsi; untuk essay, teks (maksimal 5000 karakter). Isi `null` atau `""` untuk menghapus jawaban.
```json
{ "questionId": 5, "answer": "C" }
```
Response `200`: `{ "message": "Success save answer", "answer": { "questionId": 5, "answer": "C" }, "deadline": "..." }`

`deadline` ikut dikirim supaya timer siswa berubah kalau guru menambah waktu. Jawaban yang terlambat sampai 30 detik setelah `deadline` masih diterima, karena WiFi bisa lambat saat semua siswa selesai bersamaan. Setelah itu server membalas `Time is up`, lalu ujian ditutup dan dinilai dengan jam selesai sama dengan `deadline`.

Error `400` `Invalid question` / `Invalid answer` / `Time is up`, `403` terkunci.

#### `POST /student/attempts/:id/violations`
Dikirim client saat siswa pindah tab (`tab`), keluar fullscreen (`fullscreen`), atau halaman kehilangan fokus (`blur`).
```json
{ "type": "tab" }
```
Response `201`:
```json
{ "message": "Violation recorded", "violationCount": 1, "maxViolation": 3, "status": "ongoing" }
```
Pada pelanggaran ke-`maxViolation`, `status` menjadi `locked` dan message berisi `Your exam is locked, please contact your teacher`.

#### `POST /student/attempts/:id/finish`
Response `200`: `{ "message": "Success finish exam", "attempt": { "id": 1, "status": "finished", "finishedAt": "..." } }`

---

### Socket (monitor realtime guru)

Socket memakai URL yang sama dengan server. Akun siswa ditolak. Versi demo online tidak memakai socket.

```js
import { io } from 'socket.io-client'

const socket = io('http://localhost:3000', { auth: { access_token } })

socket.emit('monitor:join', examId)
socket.on('monitor:joined', ({ examId }) => {})
socket.on('monitor:error', ({ message }) => {})

socket.on('attempt:update', (data) => {
    // { id, examId, studentId, status, violationCount, startedAt, finishedAt }
})

socket.emit('monitor:leave', examId)
```

`attempt:update` dikirim saat siswa mulai, melanggar, terkunci, selesai (termasuk saat waktu habis), dan saat guru membuka kunci. Perubahan selama socket terputus tidak dikirim ulang, jadi client mengambil `GET /exams/:id/monitor` lagi setiap menerima `monitor:joined`.
