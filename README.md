# FORGE

FORGE — Built Through Progress. Gym Management & Fitness Performance Platform.

Monorepo berisi frontend Vue.js dan backend Express.js.

## Struktur

```
forge-app/
├── apps/
│   ├── web/        # Frontend Vue 3 + Vite (@forge/web)
│   └── api/        # Backend Express.js (@forge/api)
├── packages/
│   └── shared/     # Tipe & konstanta bersama (@forge/shared)
├── docker-compose.yml
└── package.json    # root workspace (npm workspaces)
```

## Prasyarat

- Node.js `^22.18.0 || >=24.12.0`
- npm (workspaces)

## Setup

```sh
npm install
```

## Environment

```sh
# Backend
cp apps/api/.env.example apps/api/.env

# Frontend
cp apps/web/.env.example apps/web/.env
```

Variabel backend opsional:
- `GYM_TIMEZONE` — zona waktu untuk menentukan tanggal attendance (default `Asia/Jakarta`).
- `MEMBERSHIP_REMINDER_DAYS` — jadwal pengingat membership dalam hari sebelum berakhir (default `7,3,1,0`).
- `PUBLIC_APP_URL` — URL aplikasi web yang ditanam di QR check-in (default `CORS_ORIGIN` atau `http://localhost:5173`).
- `ATTENDANCE_QR_TTL_SECONDS` — masa berlaku token QR check-in dalam detik (default `300`).
- `GYM_NAME` — nama gym awal saat baris Settings pertama kali dibuat.

> `GYM_TIMEZONE`, `MEMBERSHIP_REMINDER_DAYS`, `ATTENDANCE_QR_TTL_SECONDS`, dan `GYM_NAME` hanya dipakai untuk **seed awal**. Setelah itu, nilai aktif dikelola lewat halaman **Settings** dan disimpan di database.

## Database (Prisma)

Jalankan PostgreSQL lokal dulu (lihat bagian Infrastruktur lokal), lalu:

```sh
# Generate Prisma Client
npm run prisma:generate -w @forge/api

# Terapkan migrasi (butuh DB aktif)
npm run prisma:migrate -w @forge/api

# Atau terapkan migrasi yang sudah ada tanpa membuat migrasi baru
npm run prisma:deploy -w @forge/api

# Seed data dev minimal (idempotent)
npm run prisma:seed -w @forge/api

# Opsional: Prisma Studio
npm run prisma:studio -w @forge/api
```

> Seed membuat akun development **owner@forge.local / password123**. Kredensial ini hanya untuk lokal dan wajib diganti di luar development.

## Authentication

Backend memakai JWT Bearer token dengan otorisasi role di backend.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `POST /api/auth/login` | Publik | Login email + password |
| `POST /api/auth/logout` | Publik | Logout (token bersifat stateless) |
| `GET /api/auth/me` | Terautentikasi | Profil pengguna saat ini |
| `POST /api/auth/password-reset/request` | Publik | Membuat permintaan reset password |
| `POST /api/auth/password-reset/confirm` | Publik | Reset password dengan token |

Di development, respons permintaan reset menyertakan token agar alur bisa diuji tanpa email. Di production token harus dikirim via email.

Catatan keamanan:
- Logout mencabut seluruh token aktif pengguna (increment `tokenVersion`).
- Reset password juga mencabut sesi lama.
- `JWT_SECRET` wajib diganti dengan nilai kuat di production.
- Endpoint login dan reset password dibatasi rate limit.

## Member Management

Otorisasi diterapkan di backend, bukan hanya menyembunyikan menu. Owner/Admin melihat semua member, Trainer hanya member yang ditugaskan, dan Member hanya profil miliknya sendiri.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/members` | Owner/Admin/Trainer/Member | List + search/filter, ter-scope per peran |
| `POST /api/members` | Owner/Admin | Buat member (kode otomatis `MBR-00001`) |
| `GET /api/members/:id` | Owner/Admin/Trainer/Member | Detail member, ter-scope |
| `PATCH /api/members/:id` | Owner/Admin | Update profil |
| `PATCH /api/members/:id/status` | Owner/Admin | Ubah status member |
| `PATCH /api/members/:id/trainer` | Owner/Admin | Assign/unassign trainer |
| `GET /api/members/trainers` | Owner/Admin | Opsi trainer aktif |
| `GET /api/members/linkable-users` | Owner/Admin | Akun member yang belum terhubung |
| `GET /api/members/export` | Owner/Admin/Trainer | Export CSV, ter-scope |

Catatan:
- Profil member terpisah dari akun login pengguna. Relasi akun bersifat opsional.
- Status member (`active`, `inactive`, `suspended`, `archived`) terpisah dari status membership.
- Arsip tidak menghapus data: status diubah menjadi `archived` dan riwayat tetap utuh.

## Membership

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/membership/plans` | Semua terautentikasi | List paket |
| `POST /api/membership/plans` | Owner/Admin | Buat paket |
| `PATCH /api/membership/plans/:id` | Owner/Admin | Update/nonaktifkan paket |
| `GET /api/membership` | Semua terautentikasi | List membership, ter-scope per peran |
| `POST /api/membership` | Owner/Admin | Buat membership baru (status `pending`) |
| `GET /api/membership/:id` | Semua terautentikasi | Detail membership, ter-scope |
| `POST /api/membership/:id/renew` | Owner/Admin | Perpanjang sebagai record baru |
| `PATCH /api/membership/:id/cancel` | Owner/Admin | Batalkan dengan alasan |

Kebijakan siklus hidup:
- Membership baru selalu `pending` sampai ada pembayaran lunas.
- Perpanjangan membuat record membership baru; record lama tidak ditimpa.
- Tanggal selesai bersifat inklusif (hari terakhir dihitung penuh).
- Status `expired` disinkronkan saat list/detail dibaca berdasarkan tanggal.
- Pembatalan menyimpan `cancelledAt` dan alasan, bukan menghapus record.

## Payments

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/payments` | Owner/Admin/Member | Owner/Admin semua, Member hanya miliknya; Trainer 403 |
| `POST /api/payments` | Owner/Admin | Catat pembayaran |
| `GET /api/payments/:id` | Owner/Admin/Member | Detail, ter-scope |
| `PATCH /api/payments/:id/status` | Owner/Admin | Ubah status/refund |

Kebijakan pembayaran:
- Nomor invoice berformat `INV-YYYYMMDD-XXXX`.
- Pembayaran berstatus `paid` mengaktifkan membership `pending` secara otomatis.
- Refund dan perubahan status dicatat ke `AuditLog`; data pembayaran tidak dihapus.
- Semua operasi tulis member, membership, dan payment meninggalkan jejak audit.

## Attendance

Attendance core mencakup check-in manual, riwayat, check-out opsional, dan laporan harian.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/attendance` | Owner/Admin/Trainer/Member | List + filter tanggal/status/metode/search; Owner/Admin semua, Trainer member yang ditugaskan, Member miliknya |
| `POST /api/attendance` | Owner/Admin | Check-in manual member |
| `GET /api/attendance/qr-token` | Owner/Admin | Buat token QR check-in jangka pendek + data URL QR |
| `POST /api/attendance/self-check-in` | Member | Check-in mandiri; kirim `token` QR untuk metode `QR`, tanpa token untuk metode `SELF` |
| `GET /api/attendance/:id` | Owner/Admin/Trainer/Member | Detail attendance, ter-scope |
| `PATCH /api/attendance/:id` | Owner/Admin | Isi/ubah check-out atau catatan |

Kebijakan attendance:
- Satu member hanya boleh memiliki **satu record attendance per tanggal gym**; duplikat mengembalikan `409`.
- Check-in hanya untuk member non-`archived` yang memiliki membership `active` dan belum kedaluwarsa; jika tidak, API mengembalikan `400`.
- Tanggal attendance mengikuti zona waktu gym dari `GYM_TIMEZONE` (default `Asia/Jakarta`) dan disimpan sebagai `DATE`.
- Check-in manual memakai metode `MANUAL`; QR memakai `QR`; check-in mandiri tanpa QR memakai `SELF`.
- QR check-in memakai JWT bertipe `attendance-qr` dengan masa berlaku `ATTENDANCE_QR_TTL_SECONDS` (default 300 detik). QR berisi URL `${PUBLIC_APP_URL}/attendance?checkin=<token>`; setelah member login, halaman attendance mengirim token ke API dan mencatat check-in. Token tidak disimpan di database.
- Check-in mandiri hanya untuk akun Member yang terhubung ke profil member; validasi membership dan aturan duplikat tetap berlaku di backend.
- Check-out opsional; durasi dihitung dari selisih check-in dan check-out.
- Ringkasan list berisi `total`, `currentlyIn`, `checkedOut`, `uniqueMembers`, dan `averageDurationMinutes`.
- Check-in, check-out, dan perubahan catatan dicatat ke `AuditLog`; record tidak dihapus.

## Body Metrics

Body Metrics mencatat berat badan, tinggi badan, lingkar tubuh opsional, dan body fat opsional per tanggal pengukuran.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/body-metrics` | Owner/Admin/Trainer/Member | List + pagination, filter `memberId`, `from`, `to`; Owner/Admin semua, Trainer member yang ditugaskan, Member miliknya |
| `GET /api/body-metrics/trend` | Owner/Admin/Trainer/Member | Titik tren berat/tinggi/body fat + `latest` & `previous`, ter-scope |
| `POST /api/body-metrics` | Owner/Admin/Trainer | Catat pengukuran baru |
| `GET /api/body-metrics/:id` | Owner/Admin/Trainer/Member | Detail pengukuran, ter-scope |
| `PATCH /api/body-metrics/:id` | Owner/Admin/Trainer | Koreksi pengukuran; field opsional bisa dikosongkan dengan `null` |

Kebijakan body metrics:
- `weightKg` dan `heightCm` wajib; `waistCm`, `chestCm`, `armsCm`, `thighCm`, dan `bodyFatPercent` opsional.
- Satu member hanya boleh memiliki **satu pengukuran per tanggal**; duplikat mengembalikan `409`.
- `measuredAt` diserialisasi `YYYY-MM-DD` dan disimpan sebagai `DATE`; decimal dikirim sebagai string.
- Member hanya bisa membaca data miliknya; Trainer hanya member yang ditugaskan; Owner/Admin melihat semua member.
- Koreksi dilakukan lewat `PATCH`, bukan hapus; perubahan meninggalkan jejak `AuditLog`.
- Data hanya untuk pemantauan tren dan histori, **bukan diagnosis atau klaim kesehatan otomatis**. Foto tubuh masuk fase berikutnya.

## Notifications

Notification Center internal (in-app) menampilkan pengingat membership, status pembayaran, dan program baru.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/notifications` | Semua terautentikasi | List notifikasi milik sendiri + pagination; filter `unreadOnly=true` |
| `GET /api/notifications/unread-count` | Semua terautentikasi | Jumlah notifikasi belum dibaca |
| `PATCH /api/notifications/:id/read` | Semua terautentikasi | Tandai satu notifikasi sebagai dibaca (idempotent) |
| `POST /api/notifications/read-all` | Semua terautentikasi | Tandai semua notifikasi milik sendiri sebagai dibaca |

Kebijakan notifikasi:
- Semua endpoint hanya mengakses notifikasi milik user yang login; notifikasi user lain `404`.
- Setiap notifikasi memiliki `dedupeKey` unik per user sehingga pengingat yang sama tidak dibuat berulang.
- Pengingat membership mengikuti `MEMBERSHIP_REMINDER_DAYS` (default 7/3/1/0 hari) dan dibuat saat daftar/penghitung notifikasi diminta.
- Owner/Admin menerima pengingat membership member dan pembayaran `pending`; Member menerima pengingat membership miliknya.
- Pembayaran `paid` mengirim notifikasi konfirmasi ke Member (jika akun member terhubung); assignment program baru mengirim notifikasi ke Member.
- Kanal saat ini hanya in-app. Email/WhatsApp/push serta reminder workout/PR/inactive member masuk fase berikutnya.
- Notifikasi bersifat append-only; menandai dibaca hanya mengisi `readAt`, tidak menghapus riwayat.

## Dashboard & Analytics

Dashboard role-scoped dan halaman analytics Owner/Admin dihitung dari data tersimpan (member, membership, pembayaran, attendance, sesi latihan, body metric, dan PR).

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/dashboard?preset=` | Semua terautentikasi | Ringkasan dashboard sesuai role; preset `7d`, `30d`, `90d`, `12m`, atau custom `from`/`to` |
| `GET /api/analytics/overview?preset=` | Owner/Admin | Metrik dan chart analytics operasional per periode |

Aturan dashboard & analytics:
- `preset` default `30d`. Custom memakai `from` dan `to` format `YYYY-MM-DD`, harus diisi bersamaan dan `from <= to`.
- Batas tanggal mengikuti zona waktu gym yang dikonfigurasi di Settings (default `Asia/Jakarta`, di-seed dari `GYM_TIMEZONE`); label chart dibentuk di backend.
- Owner/Admin: total/aktif/expired/baru member, membership akan berakhir, revenue periode, pembayaran pending, attendance hari ini, tren revenue/attendance/member growth, distribusi membership & metode pembayaran, pembayaran terbaru, dan daftar membership akan berakhir.
- Trainer: hanya member dengan `assignedTrainerId` dirinya; assignment aktif, sesi minggu ini/hari ini, attendance hari ini, member perlu perhatian (≥ 7 hari tanpa sesi), dan sesi terbaru.
- Member: hanya profil member miliknya; membership, program aktif, sesi/kehadiran/volume/PR pada periode, tren body metric, serta sesi dan kehadiran terbaru. Data member lain tidak pernah dikirim.
- Analytics Owner/Admin menambahkan renewal rate, retention rate, attendance rate, dan chart membership renewal.
- Endpoint analytics mengembalikan `403` untuk Trainer/Member; dashboard tanpa autentikasi mengembalikan `401`.
- Tidak ada metrik hardcoded; semua agregasi berasal dari database dan target respons dashboard < 3 detik.

## Settings

Halaman Settings (Owner/Admin) menyimpan identitas gym dan default operasional di database.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/settings` | Owner/Admin | Baca pengaturan umum |
| `PATCH /api/settings` | Owner/Admin | Ubah pengaturan umum; minimal satu field; perubahan dicatat di `AuditLog` |

Field yang dapat diubah:
- Identitas gym: `gymName` (wajib), `gymTagline`, `gymAddress`, `gymPhone`, `gymEmail`.
- `timezone` — zona waktu gym (default `Asia/Jakarta`); dipakai untuk menentukan tanggal attendance dan periode dashboard/analytics.
- `membershipReminderDays` — array hari pengingat membership sebelum berakhir (default `7,3,1,0`), dinormalisasi unik dan urut menurun (0–90 hari).
- `attendanceQrTtlSeconds` — masa berlaku QR check-in dalam detik, 60–3600 (default `300`).

Catatan:
- Database adalah sumber kebenaran. Env `GYM_NAME`, `GYM_TIMEZONE`, `MEMBERSHIP_REMINDER_DAYS`, dan `ATTENDANCE_QR_TTL_SECONDS` hanya dipakai untuk mengisi nilai awal saat baris Settings pertama kali dibuat.
- Halaman `/settings` menampilkan referensi role & akses. Hak akses tetap ditegakkan di backend, bukan hanya dari visibilitas menu.
- Endpoint mengembalikan `403` untuk Trainer/Member dan `401` tanpa autentikasi.
- Perubahan settings memengaruhi attendance, QR check-in, pengingat membership, dan periode dashboard/analytics secara langsung.

## PWA

Aplikasi web FORGE dapat dipasang sebagai PWA (Progressive Web App).

- Manifest dan service worker dihasilkan oleh `vite-plugin-pwa` saat production build (`dist/manifest.webmanifest`, `dist/sw.js`).
- Mode tampilan `standalone`, theme color `#27272a`, ikon `pwa-192x192.png`, `pwa-512x512.png` (termasuk maskable), dan `apple-touch-icon.png` ada di `apps/web/public`.
- Service worker mem-precache app shell (HTML/JS/CSS/ikon) dan memakai navigation fallback ke `index.html`; halaman yang sudah dimuat tetap bisa dibuka saat koneksi bermasalah.
- **Respons API tidak pernah di-cache** (`NetworkOnly`), sehingga data member, pembayaran, dan attendance tidak tersimpan di cache perangkat dan selalu diambil dari server.
- Service worker aktif pada production build/preview, bukan pada `vite dev`. Strategi update `autoUpdate`; versi baru mengambil alih setelah reload.
- Untuk menguji: `npm run build -w @forge/web` lalu `npm run preview -w @forge/web`, buka di browser dan gunakan opsi “Install app”.

## Exercise Library

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/exercises` | Semua terautentikasi | List + search/filter muscle group, equipment, status |
| `POST /api/exercises` | Owner/Admin/Trainer | Buat exercise |
| `GET /api/exercises/:id` | Semua terautentikasi | Detail exercise |
| `PATCH /api/exercises/:id` | Owner/Admin/Trainer | Update exercise |
| `PATCH /api/exercises/:id/status` | Owner/Admin/Trainer | Aktif/nonaktifkan |
| `POST /api/exercises/:id/duplicate` | Owner/Admin/Trainer | Duplikasi sebagai exercise nonaktif |

Catatan:
- Muscle group dan equipment mengikuti daftar standar PRD.
- Exercise yang sudah dipakai program tidak dihapus; gunakan status `inactive`.
- Duplikasi memudahkan pembuatan variasi tanpa mengubah exercise sumber.

## Workout Programs

Program dibangun dari hari latihan dan exercise, lalu dibekukan menjadi versi snapshot.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/programs` | Owner/Admin/Trainer | List + search/filter status/tujuan |
| `POST /api/programs` | Owner/Admin/Trainer | Buat program (status `draft`) |
| `GET /api/programs/:id` | Owner/Admin/Trainer | Detail builder + riwayat versi |
| `PATCH /api/programs/:id` | Owner/Admin/Trainer | Update metadata/status |
| `POST /api/programs/:id/duplicate` | Owner/Admin/Trainer | Duplikasi program sebagai draft |
| `POST /api/programs/:id/versions` | Owner/Admin/Trainer | Publikasikan snapshot versi baru |
| `GET /api/programs/:id/versions/:versionId` | Owner/Admin/Trainer | Detail snapshot versi |
| `POST /api/programs/:id/days` | Owner/Admin/Trainer | Tambah hari latihan |
| `PATCH /api/programs/:id/days/:dayId` | Owner/Admin/Trainer | Update hari latihan |
| `DELETE /api/programs/:id/days/:dayId` | Owner/Admin/Trainer | Hapus hari latihan |
| `POST /api/programs/:id/days/reorder` | Owner/Admin/Trainer | Ubah urutan hari |
| `POST /api/programs/:id/days/:dayId/exercises` | Owner/Admin/Trainer | Tambah exercise ke hari |
| `PATCH /api/programs/:id/days/:dayId/exercises/:exerciseRowId` | Owner/Admin/Trainer | Update target set/reps/beban |
| `DELETE /api/programs/:id/days/:dayId/exercises/:exerciseRowId` | Owner/Admin/Trainer | Hapus exercise dari hari |
| `POST /api/programs/:id/days/:dayId/exercises/reorder` | Owner/Admin/Trainer | Ubah urutan exercise |

Kebijakan versi & snapshot:
- Publikasi membutuhkan minimal satu exercise dan otomatis mengubah program `draft` menjadi `active`.
- Snapshot menyimpan salinan JSON hari + exercise beserta targetnya.
- Assignment **selalu** mengacu ke `programVersionId`; mengubah template tidak mengubah riwayat assignment.
- Program `archived` bersifat read-only: tidak dapat diubah atau dipublikasikan ulang.
- Semua perubahan builder dan publikasi dicatat ke `AuditLog`.

## Program Assignments

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/assignments` | Semua terautentikasi | Owner/Admin semua; Trainer sesuai member/trainer-nya; Member hanya miliknya |
| `POST /api/assignments` | Owner/Admin/Trainer | Tugaskan versi program ke member |
| `GET /api/assignments/:id` | Semua terautentikasi | Detail assignment + snapshot, ter-scope |
| `PATCH /api/assignments/:id` | Owner/Admin/Trainer | Update status (active/completed/cancelled), tanggal selesai, catatan |

Catatan:
- Assignment baru memakai versi terbaru jika `programVersionId` tidak diisi.
- Membuat assignment aktif baru otomatis membatalkan assignment aktif sebelumnya untuk member tersebut; record lama tetap tersimpan dan diaudit.
- Trainer hanya dapat memberi program kepada member yang ditugaskan kepadanya.
- Member memiliki akses baca-saja dan hanya melihat assignment miliknya; filter pencarian tetap dibatasi oleh scope backend.


## Workout Sessions & Logging

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/sessions` | Semua terautentikasi | Riwayat sesi; Owner/Admin semua, Trainer sesuai member/trainer-nya, Member hanya miliknya |
| `POST /api/sessions` | Semua terautentikasi | Mulai sesi dari assignment aktif + hari snapshot; Member otomatis memakai profil sendiri |
| `GET /api/sessions/:id` | Semua terautentikasi | Detail sesi, set logs, ringkasan, dan performa sebelumnya |
| `PATCH /api/sessions/:id` | Semua terautentikasi | Update catatan, selesaikan (`completed`) atau batalkan (`abandoned`) |
| `PATCH /api/sessions/:id/exercises/:exerciseLogId` | Semua terautentikasi | Update catatan exercise atau substitusi exercise |
| `PUT /api/sessions/:id/exercises/:exerciseLogId/sets/:setNumber` | Semua terautentikasi | Upsert set (weight, reps, RPE, completed, notes) untuk autosave |

Kebijakan sesi & logging:
- Sesi dimulai dari assignment aktif dan snapshot versi program; target set/reps/beban disalin ke log sesi sehingga perubahan template tidak mengubah riwayat.
- Satu member hanya boleh memiliki satu sesi `in_progress`; permintaan kedua ditolak `409`.
- Member hanya dapat mencatat sesi miliknya. Trainer hanya untuk member yang ditugaskan kepadanya.
- Setelah sesi selesai/dibatalkan, set log tidak dapat diubah lagi; data tetap tersimpan sebagai riwayat.
- `previous` performance diambil dari sesi `completed` terakhir untuk exercise yang sama.
- Volume sesi dihitung dari set `completed` (`weight × reps`) dan dirinci per muscle group.
- Autosave frontend memakai debounce + cache `localStorage` sementara; sinkronisasi offline penuh belum termasuk MVP.
- Mulai, selesai, dan substitusi exercise dicatat ke `AuditLog`.
- Rest timer berbasis timestamp di browser: saat hitungan selesai muncul banner + suara (Web Audio) dan notifikasi browser jika diizinkan. Tidak ada push notification saat halaman/browser ditutup; preferensi suara disimpan di `localStorage`.


## Progressive Overload & Analytics

| Endpoint | Akses | Keterangan |
|---|---|---|
| `GET /api/progression/summary?memberId=&weeks=` | Semua terautentikasi | Ringkasan progres, volume mingguan, distribusi muscle group, PR periode, status per exercise |
| `GET /api/progression/exercises/:exerciseId?memberId=&limit=` | Semua terautentikasi | Detail satu exercise: saran double progression, riwayat, estimasi 1RM, PR |

Kebijakan progresi & analitik:
- Metode MVP adalah **double progression**: pertahankan beban hingga seluruh working set mencapai batas atas repetisi target, lalu sarankan kenaikan kecil.
- Konfigurasi progresi bersifat **per exercise**, bukan global: `Exercise.weightIncrement` (default `2.5` kg) dan `Exercise.progressionMinSessions` (default `1` sesi berturut-turut).
- Target diambil dari snapshot program (`targetSets`, `targetRepsMin`, `targetRepsMax`, RPE, rest) yang tersimpan pada log sesi, sehingga riwayat tidak berubah saat template diedit.
- Saran kenaikan hanya diberikan jika semua set selesai memenuhi `targetRepsMax` selama `progressionMinSessions` sesi terakhir pada beban teratas yang sama; beban saran = beban teratas + increment exercise.
- Tanpa beban (bodyweight), saran tidak berisi angka; sistem menyarankan menambah beban/kesulitan.
- Urutan prioritas status: `review_required` (catatan nyeri/cedera) > `increase_suggested` > `performance_declined` > `pr_achieved` > `reps_progression` > `maintain`.
- PR dihitung dinamis dari set `completed` (tanpa tabel PR): beban maksimum, estimasi 1RM terbaik (Epley: `weight × (1 + reps / 30)`), volume sesi terbaik, dan rep terbaik pada beban maksimum. Hanya peningkatan ketat yang dianggap PR.
- Completion rate = sesi `completed` / (`completed` + `abandoned`). Bucket volume mingguan memakai minggu UTC yang dimulai Senin.
- Member selalu memakai profilnya sendiri dan mengabaikan `memberId`; Trainer dibatasi `assignedTrainerId`; akses member di luar scope mengembalikan `404`.
- Belum termasuk MVP: body metrics, notifikasi PR, penyimpanan event PR, dan aksi simpan/abaikan saran.


## Menjalankan

```sh
# Frontend (http://localhost:5173, login: /login)
npm run dev:web

# Backend (http://localhost:3000, health: /api/health, db: /api/health/db)
npm run dev:api
```

Halaman yang tersedia saat ini:
- `/login`, `/forgot-password`, `/reset-password`
- `/` — dashboard role-scoped: operasional gym (Owner/Admin), member binaan (Trainer), membership/program/aktivitas (Member)
- `/analytics` — analytics & reporting Owner/Admin: tren, renewal, retention, attendance, distribusi (periode fleksibel)
- `/members`, `/members/:id` — member management (ter-scope per peran)
- `/membership` — membership & paket
- `/payments` — pembayaran (Trainer tidak memiliki akses)
- `/exercises` — exercise library (semua peran; tulis hanya Owner/Admin/Trainer)
- `/programs`, `/programs/:id` — program builder & publikasi versi (Owner/Admin/Trainer)
- `/assignments` — assignment program; Member melihat sebagai “Program Saya” (read-only)
- `/workout` — riwayat & mulai sesi latihan (Member melihat sebagai “Latihan Saya”)
- `/workout/:id` — sesi latihan mobile-first: set logging, rest timer, autosave, ringkasan
- `/progress` — progres & analytics: volume mingguan, distribusi muscle group, saran double progression, PR, tren 1RM (Member melihat “Progress Saya”)
- `/attendance` — attendance: check-in manual, check-out, riwayat, dan laporan harian (Member melihat “Kehadiran Saya”, read-only)
- `/body-metrics` — metrik tubuh: berat, tinggi, lingkar tubuh, body fat, tren, dan riwayat (Member melihat “Metrik Tubuh Saya”, read-only)
- `/notifications` — notification center: pengingat membership, pembayaran, dan program baru (bell dengan badge belum dibaca di header)
- `/users` — user management (Owner/Admin)
- `/forbidden` — 403

## Type-check & build

```sh
npm run type-check
npm run build
```

Frontend memakai Vite proxy: request ke `/api` diteruskan ke `http://localhost:3000` saat development.

## Stack

- Frontend: Vue 3, Vue Router, Pinia, Axios, Tailwind CSS v4, Vite
- Backend: Express.js, TypeScript (tsx), Prisma
- Shared: `@forge/shared`
- Database: PostgreSQL, Redis (docker-compose)

## Infrastruktur lokal

```sh
docker compose up -d   # PostgreSQL + Redis
```
