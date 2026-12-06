# Panduan deploy FORMA ke GitHub dan Vercel

Paket ini menjalankan web app FORMA sebagai situs statis HTML, CSS, dan JavaScript. Tidak ada build command, instalasi dependency, maupun database.

## Hubungkan GitHub ke Vercel

1. Unggah isi folder paket ini ke root repository GitHub.
2. Di Vercel, pilih **Add New → Project** dan impor repository tersebut.
3. Atur Framework Preset ke **Other**, Build Command kosong, dan Output Directory `.`.
4. Deploy sebagai Preview, tinjau hasilnya, lalu promosikan ke Production jika sudah siap.

`vercel.json` sudah memakai konfigurasi tersebut. Jika menggunakan CLI, dari folder hasil ekstrak jalankan `npx vercel`; untuk deployment Production gunakan `npx vercel --prod` setelah Preview ditinjau.

## Akun demo web

| Pengguna | ID | Kata sandi |
|---|---|---|
| Raka Aditya (Owner) | `USR-001` | `forma123` |
| Budi Santoso (Branch Manager) | `USR-002` | `budi123` |
| Ayu Lestari (Finance) | `USR-003` | `finance123` |
| Maya Sari (Personal Trainer) | `USR-004` | `trainer123` |
| Administrator | `USR-005` | `forma123` |
| Staff Demo | `USR-006` | `staff123` |

## Penting

- Status pembayaran dan perubahan data demo disimpan di `localStorage` browser; data tidak menjadi database bersama.
- Kata sandi demo ada di sisi klien. Jangan masukkan data anggota atau kredensial produksi.
- Akses cabang pada paket menentukan klub dengan kelas gratis: All In cabang tertentu gratis di klub tersebut, All In Semua Club gratis di seluruh klub, dan Member Only membayar per visit.
- Data demo membuat minimal 100 anggota per cabang beserta transaksi dan check-in contoh; semuanya tersimpan di browser masing-masing.
- Jadwal PT mendukung 1–99 sesi dalam satu pertemuan. Jumlah dipotong saat penggunaan dicatat, dan sesi yang ditahan dilepas kembali jika jadwal dibatalkan.
- Aplikasi statis ini ditujukan untuk demo. Operasional live memerlukan backend, database, autentikasi server, dan kontrol akses cabang yang aman.
