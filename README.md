# FORMA Gym Management — Paket GitHub dan Vercel

Bundel statis untuk demo web FORMA. Unggah isi folder ini ke root repository GitHub, lalu impor repository tersebut di Vercel.

## Deploy melalui GitHub dan Vercel

1. Unggah atau commit seluruh isi folder ini ke repository GitHub.
2. Di Vercel, pilih **Add New → Project**, lalu impor repository tersebut.
3. Gunakan Framework Preset **Other**, tanpa Build Command, dan Output Directory `.`.
4. Deploy sebagai Preview terlebih dahulu. Setelah ditinjau, promosikan deployment ke Production.

`vercel.json` sudah mengatur preset dan output directory. Aplikasi tidak memerlukan instalasi dependensi atau database untuk demo.

## Akun demo web

| Pengguna | ID | Kata sandi |
|---|---|---|
| Raka Aditya (Owner) | `USR-001` | `forma123` |
| Budi Santoso (Branch Manager) | `USR-002` | `budi123` |
| Ayu Lestari (Finance) | `USR-003` | `finance123` |
| Maya Sari (Personal Trainer) | `USR-004` | `trainer123` |
| Administrator | `USR-005` | `forma123` |
| Staff Demo | `USR-006` | `staff123` |

## Aturan paket kelas

- Member Only membayar harga visit untuk kelas di cabang mana pun.
- All In pada satu cabang gratis di cabang akses paket dan membayar visit di cabang lain.
- All In dengan akses Semua Club gratis di seluruh cabang.
- Jadwal PT dapat memakai 1–99 sesi dalam satu pertemuan. Sesi yang dipilih dipotong saat penggunaan dicatat; pembatalan jadwal melepaskan sesi yang ditahan.

## Data demo

Aplikasi membuat minimal 100 anggota per cabang dengan status aktif dan kedaluwarsa, serta transaksi dan check-in contoh. Data disimpan di `localStorage` browser masing-masing.

## Batasan demo

Ini adalah aplikasi sisi klien. Data disimpan di `localStorage` masing-masing browser dan tidak dibagikan antar pengguna. Kredensial demo berada di sisi klien. Akses cabang belum ditegakkan oleh server. Gunakan paket ini untuk demo dan peninjauan UI, bukan untuk menyimpan data anggota produksi. Untuk data live, aplikasi memerlukan backend, database, autentikasi server, dan kontrol akses yang aman.
