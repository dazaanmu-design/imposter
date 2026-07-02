# Imposter Arena — Mr White / Undercover-Style Edition

Game party web offline-first untuk dimainkan dengan 1 HP yang diputar antar pemain.

## Fitur utama

- 2.016 kata unik di `words.js`.
- Anti-repeat: kata yang sudah keluar disimpan di browser dan tidak dipakai lagi sampai stok kategori habis.
- Mode kata seperti Undercover:
  - Crewmate mendapat kata utama yang sama.
  - Imposter mendapat kata berbeda dari kategori yang sama.
  - Mr White tidak mendapat kata, kategori, atau clue apa pun.
- Jika Mr White ter-vote, dia punya 1 kesempatan menebak kata Crewmate.
- Input nama format kartu: tambah/hapus pemain satu per satu.
- Voting format kartu: setiap pemain mendapat giliran vote, pilih target dengan tap.
- Timer diskusi.
- UI responsif untuk HP.
- PWA-ready: bisa di-install setelah di-hosting.

## Cara deploy ke GitHub Pages

1. Upload semua file ke repository GitHub.
2. Pastikan `index.html`, `style.css`, `app.js`, `words.js`, `manifest.webmanifest`, `sw.js`, `icon.svg`, dan `_headers` berada di root repository.
3. Masuk ke **Settings > Pages**.
4. Pada **Build and deployment**, pilih **Deploy from a branch**.
5. Pilih branch `main` dan folder `/(root)`.
6. Klik **Save**.

## Cara deploy ke Netlify

1. Upload folder ini ke repository GitHub, atau drag-and-drop folder/ZIP ke Netlify.
2. Build command: kosongkan.
3. Publish directory: `.` atau root.
4. Deploy.

## Catatan penting

File `words.js` wajib ikut terupload. Kalau file ini tidak ada, bank kata 2.000+ tidak akan terbaca.
