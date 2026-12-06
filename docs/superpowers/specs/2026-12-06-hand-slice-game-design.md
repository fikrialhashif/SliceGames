# Desain: Game 3D "Tebas Jari" (Hand-Tracking Slice Game)

Tanggal: 2026-12-06
Status: draf, menunggu persetujuan

## 1. Maksud dan alasan

Game 3D FPP berbasis web. Kamera laptop melacak tangan kanan player. Tangan itu muncul di dalam game sebagai tangan 3D low poly. Saat player membuat sign jari lalu mengibaskan tangan, objek yang dilewati kibasan (gedung, apartemen, pohon) terbelah mengikuti arah kibasan.

Alasan: proyek hobi untuk mengisi waktu luang. Yang dicari adalah rasa puas saat menebas, bukan game yang lengkap.

## 2. Sasaran, bukan sasaran, anti-sasaran

**Sasaran (versi pertama)**
- Buka situs → izinkan kamera → tangan terlihat di game → sign + kibas → objek terbelah.
- Satu peta kota kecil low poly berisi gedung, apartemen, dan pohon.
- Jalan di browser desktop (Chrome/Edge) di laptop dengan webcam, dideploy ke Vercel sebagai situs statis.

**Bukan sasaran (sekarang)**
- Level, misi, skor, musuh, suara/musik, multiplayer, akun, server, mobile.
- Gerak memakai gesture.

**Anti-sasaran (gagal meski secara teknis jalan)**
- Tebasan terpicu sendiri saat tangan bergerak biasa (false trigger).
- Lag tangan terasa: tangan di game jelas tertinggal dari tangan asli.
- Game patah-patah setelah beberapa kali menebas (FPS turun karena potongan menumpuk).

## 3. Batasan

- Hanya web; deploy Vercel; tanpa backend. Semua pemrosesan di browser.
- Kamera butuh HTTPS (Vercel sudah HTTPS; dev lokal memakai `localhost`) dan izin user.
- Laptop biasa: AI kamera dan render 3D berbagi tenaga yang sama.
- Gaya visual low poly (flat shading, warna polos, poligon sedikit).
- Kendali: tangan kiri di keyboard, tangan kanan di depan kamera. Mouse tidak dipakai.

## 4. Pendekatan yang dipertimbangkan

Bahasa untuk semua opsi: **TypeScript**. Deteksi tangan: **MediaPipe Hand Landmarker** (`@mediapipe/tasks-vision`, 21 titik per tangan, jalan di browser).

| Opsi | Isi | Untung | Rugi |
|---|---|---|---|
| **A. Three.js murni + Vite** (DIPILIH) | `three`, `three-bvh-csg` untuk potong, Rapier (`@dimforge/rapier3d-compat`) untuk physics | Paling ringan, game loop dikendalikan penuh, library potong paling matang | Struktur kode diatur sendiri |
| B. React Three Fiber | Library sama, dibungkus React | Akrab (user biasa React) | Lapisan ekstra; objek muncul/hilang tiap potong bisa memicu render ulang React |
| C. Babylon.js | Engine lebih lengkap, physics bawaan | Fitur game banyak | Bundle lebih besar, contoh/library potong mesh jauh lebih sedikit |

Dipilih **A** oleh user. Alasan: paling ringan dan stabil untuk potong + physics, dan AI kamera sudah memakan tenaga sehingga lapisan lain harus minim.

Ditolak juga: objek "sudah dipecah dari awal" (pre-fractured). Arah belahan harus mengikuti kibasan, jadi harus dihitung saat itu juga.

## 5. Yang sudah diputuskan user

- FPP, low poly, web saja, deploy Vercel.
- **Gerak:** tangan kiri di keyboard, tangan kanan di kamera.
- **Cara potong:** sign mengaktifkan "mode tebas", lalu kibasan tangan menjadi garis potong. Arah kibasan = arah belahan.
- **Tanpa pedang:** yang tampil dan "menebas" hanya jari tangan player.
- Peta: satu kota kecil, tanpa misi/skor dulu.

- **Posisi tebasan:** posisi tangan di kamera dipetakan ke seluruh layar (dicerminkan). Tebasan bisa kena di mana saja yang terlihat; tangan 3D ikut bergerak ke posisi itu (bukan diam di pojok).
- **Jangkauan:** terbatas, awal ±50 m dari player (konstanta yang mudah diubah). Hanya objek dalam jangkauan yang dipotong.
- **Perangkat acuan:** laptop Intel Core i7 gen 13. GPU tidak disebut; anggap grafis terintegrasi (Iris Xe) sebagai batas bawah.

## 6. Usulan saya yang sudah diterima user (bisa dikoreksi)

- **Arah pandang:** W/S maju-mundur, A/D putar badan (tank control). Tidak ada strafe.
- **Sign:** telunjuk + jari tengah lurus, jari manis + kelingking ditekuk (ibu jari bebas). Saat sign aktif, ujung jari bercahaya sebagai tanda siap.
- **Ambang kibasan:** tebasan hanya terjadi jika sign aktif DAN ujung jari bergerak cukup cepat. Kibas pelan tidak memotong.
- **Tangan 3D:** model tangan low poly yang ruas jarinya mengikuti 21 titik MediaPipe, posisinya ikut posisi tangan di layar.
- **Skala:** player seukuran manusia; gedung 3–15 lantai. Tebasan kena gedung karena jangkauan, bukan karena player raksasa.
- **Video kamera:** pratinjau kecil di pojok layar (dicerminkan) supaya player tahu tangannya terbaca.
- **Setelah potong:** bagian yang terlepas jatuh dengan physics, lalu hilang setelah beberapa detik. Objek yang sudah terbelah bisa dipotong lagi.

## 7. Rancangan teknis

### 7.1 Alur per frame
1. Ambil frame kamera terbaru → MediaPipe (`runningMode: "VIDEO"`, `numHands: 1`) → 21 landmark.
2. Haluskan landmark (filter, mis. One Euro) untuk mengurangi getar.
3. Klasifikasi sign dari sudut/jarak jari (berbasis aturan, tanpa training).
4. Jika sign aktif: simpan jejak posisi ujung jari (beberapa frame terakhir) dan hitung kecepatan.
5. Jika kecepatan melewati ambang: bentuk **bidang potong** dari garis kibasan (dua titik layar) + arah pandang kamera, lalu raycast/uji objek yang terkena.
6. Untuk tiap objek terkena: belah mesh dengan bidang itu memakai `three-bvh-csg` (dua operasi terhadap kotak/half-space besar) → dua mesh baru dengan permukaan potong tertutup.
7. Bagian di atas/di luar bidang potong yang tidak lagi menyentuh tanah diberi rigid body Rapier (collider convex hull) dan jatuh. Jika potongan tegak/miring membuat kedua belahan masih menyentuh tanah, kedua belahan dibuat dinamis dan diberi dorongan kecil saling menjauh, supaya selalu ada yang terlihat roboh. *(Keputusan saya, karena kepuasan menebas adalah inti game.)*
8. Update gerak player dari keyboard, physics step, render.

### 7.2 Modul
- `camera/` – akses webcam, izin, pratinjau.
- `tracking/` – MediaPipe, penghalus, klasifikasi sign, deteksi kibasan.
- `hand/` – model tangan 3D low poly yang digerakkan landmark.
- `slicing/` – bidang potong, pemilihan target, operasi CSG, pembersihan potongan.
- `physics/` – dunia Rapier, rigid body potongan.
- `world/` – peta kota low poly (gedung, apartemen, pohon) dibuat secara prosedural dari bentuk dasar.
- `player/` – kontrol tank WASD, kamera FPP.
- `ui/` – layar mulai, permintaan izin kamera, pesan error, indikator sign.

### 7.3 Anggaran performa
- Target 60 FPS render; tracking boleh lebih jarang (mis. 30 Hz) jika perlu.
- Batas jumlah potongan aktif; yang tertua dihapus duluan.
- Objek peta memakai poligon rendah supaya CSG cepat.

### 7.4 Kasus khusus
- Kamera ditolak / tidak ada: tampilkan pesan jelas dan tombol coba lagi.
- Tangan hilang dari kamera: tangan 3D disembunyikan/diturunkan, tebasan nonaktif.
- Tanah/jalan tidak bisa dipotong.

## 8. Diserahkan ke builder

- Struktur folder detail, nama file, dan alat test.
- Nilai ambang (sudut jari, kecepatan kibasan, jumlah frame jejak) – ditentukan lewat uji coba.
- Bentuk peta kota secara detail, palet warna, efek visual jejak tebasan.
- Apakah MediaPipe dijalankan di Web Worker. Saran: mulai di main thread dengan delegate GPU, ukur di laptop acuan, pindah ke Worker jika FPS di bawah target.
- Batas awal: maks ±5 objek dipotong per tebasan, maks ±40 potongan dinamis aktif (disetel lewat uji coba).
- Cara memuat model MediaPipe (dibundel di `public/` atau dari CDN).
