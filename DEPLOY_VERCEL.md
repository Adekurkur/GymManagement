# Deployment FORMA ke Vercel

Paket ini adalah aplikasi statis HTML, CSS, dan JavaScript. Tidak perlu database, build command, atau instalasi dependensi untuk demo. Vercel menyajikan `index.html` dari folder proyek.

## Cara deploy dengan Vercel CLI

1. Ekstrak ZIP deployment.
2. Buka Terminal pada folder hasil ekstrak.
3. Jalankan `npx vercel` lalu ikuti langkah login dan pembuatan project.
4. Setelah deployment preview tersedia dan sudah ditinjau, jalankan `npx vercel --prod` untuk production.

Alternatifnya, masukkan folder ini ke repository GitHub, lalu impor repository tersebut melalui Vercel Dashboard. `vercel.json` sudah memilih preset **Other** dan folder output root (`.`).

## Akun demo

| Pengguna | ID | Kata sandi |
|---|---|---|
| Raka Aditya (Owner) | `USR-001` | `forma123` |
| Budi Santoso (Branch Manager) | `USR-002` | `budi123` |
| Ayu Lestari (Finance) | `USR-003` | `finance123` |
| Maya Sari (Personal Trainer) | `USR-004` | `trainer123` |
| Administrator | `USR-005` | `forma123` |

Gunakan akun demo untuk presentasi saja. Pada pembukaan pertama di browser, aplikasi membuat sekitar 100 anggota demo per cabang dan transaksi contoh secara otomatis. Perubahan disimpan di `localStorage` browser tersebut, bukan pada database bersama.

## Catatan penggunaan

- Untuk kembali ke data awal di browser, gunakan **Pulihkan data contoh** pada Pengaturan.
- Akun dan kata sandi demo berada di sisi klien dan dapat dilihat dari file aplikasi. Jangan gunakan data atau kredensial produksi pada deployment demo ini.
- Aplikasi ini belum memiliki backend, database bersama, autentikasi server, atau kontrol akses cabang di server. Deployment ini sesuai untuk demo antarmuka, bukan untuk mengelola data anggota sebenarnya.
- Google Fonts dimuat dari internet; jika tidak tersedia, aplikasi memakai font pengganti lokal browser.
