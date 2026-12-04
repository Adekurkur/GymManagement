# FORMA — Gym Management

MVP aplikasi web untuk operasional gym multi-cabang, dibuat dari BRD Gym Management System.

## Menjalankan aplikasi

Jalankan server lokal dari folder proyek:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Lalu buka <http://127.0.0.1:8000/index.html> di browser. Jangan membuka file `index.html` langsung; beberapa browser memblokir akses lokal tersebut. Untuk menghentikan server, tekan **Ctrl+C** di terminal. Masuk menggunakan **ID pengguna atau email** dan kata sandi. Klik **Isi Budi** untuk mengisi akun Branch Manager, atau **Isi akun demo** untuk Owner. Untuk keluar, gunakan tombol **Keluar** di menu kiri. Aplikasi ini tidak memerlukan instalasi paket. Untuk pengalaman terbaik, gunakan Chrome, Edge, Firefox, atau Safari versi terbaru.

## Akun demo

| Pengguna | ID | Kata sandi | Akses cabang |
|---|---|---|---|
| Raka Aditya (Owner) | `USR-001` | `forma123` | Semua cabang |
| Budi Santoso (Branch Manager) | `USR-002` | `budi123` | Senopati |
| Ayu Lestari (Finance) | `USR-003` | `finance123` | Semua cabang |
| Maya Sari (Personal Trainer) | `USR-004` | `trainer123` | Kemang |
| Administrator | `USR-005` | `forma123` | Semua cabang |

Role Admin (Owner, Super Admin, Administrator, dan Admin Cabang) memakai kata sandi demo bersama `forma123`. Pengguna non-Admin memiliki kata sandi demo masing-masing.

## Fitur yang tersedia

- Dashboard ringkasan anggota, pendapatan, kehadiran, dan aktivitas.
- Pengguna & Akses: tambah, ubah, atau hapus akun; tetapkan role; dan batasi tiap akun ke satu, beberapa, atau semua cabang. Penugasan tersimpan lokal; pembatasan data yang aman perlu ditegakkan oleh backend.
- Manajemen anggota: tambah, cari, filter status, dan lihat detail.
- Filter anggota menurut cabang, tautan WhatsApp sekali klik, dan kartu member dengan QR ID anggota yang siap dicetak.
- Sisa sesi personal training ditampilkan di tabel anggota dan bertambah setelah pembayaran paket sesi PT dicatat lunas.
- Daftar paket membership: tambah dan ubah paket.
- Jadwal kelas: tambah kelas dan catat booking peserta.
- Check-in anggota manual.
- Pencatatan transaksi dan ekspor data CSV. Saat pembayaran membership dicatat **Lunas**, sistem otomatis mengaktifkan atau memperpanjang masa aktif sesuai durasi paket. Jika masih **Menunggu**, admin dapat memilih **Tandai lunas** setelah pembayaran diterima; masa aktif baru diperbarui pada saat itu.
- Ringkasan cabang serta laporan operasional.
- Pengaturan nama gym dan pemulihan data contoh.
- Tata letak responsif untuk desktop dan ponsel.

Data perubahan disimpan di `localStorage` browser yang sedang digunakan. Tombol **Pulihkan data contoh** mengembalikan dataset awal dan menghapus perubahan lokal untuk aplikasi ini di browser tersebut.

## Batasan versi MVP

Ini adalah prototipe sisi-klien untuk meninjau alur dan antarmuka. Kredensial demo tersimpan lokal di browser dan bukan autentikasi aman; jangan gunakan kata sandi ini untuk data produksi. Akses cabang Budi dibatasi pada tampilan data prototipe. Perpanjangan membership berjalan untuk transaksi yang dicatat melalui aplikasi ini; belum ada payment gateway/webhook yang mengirim status pembayaran secara otomatis. Belum ada backend atau database bersama, kontrol akses server, portal member, QR check-in aktif, pengiriman notifikasi, maupun rekonsiliasi keuangan. Data contoh dan angka pada dashboard/laporan bukan data produksi; beberapa KPI ditampilkan sebagai ilustrasi. Integrasi produksi memerlukan backend, skema basis data, autentikasi, kebijakan hak akses per cabang, dan provider eksternal sesuai keputusan bisnis di BRD.
# GymManagement
