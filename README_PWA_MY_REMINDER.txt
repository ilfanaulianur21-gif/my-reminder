MY REMINDER PWA — PAKET GITHUB PAGES

ISI PAKET:
- index.html: tampilan PWA, tetap memakai desain MY REMINDER.
- manifest.json: identitas agar Chrome mengenali aplikasi untuk instalasi.
- service-worker.js: cache aset dan menampilkan notifikasi melalui showNotification.
- icons/: ikon 192 dan 512.
- MY_REMINDER_Code_PWA.gs: backend Apps Script dengan endpoint JSONP untuk dipanggil dari GitHub Pages.

LANGKAH WAJIB:
1. Di Apps Script, buka file Code.gs. Ganti seluruh isinya dengan isi MY_REMINDER_Code_PWA.gs, lalu Simpan.
2. Deploy > Manage deployments > Edit (ikon pensil) > Version: New version > Deploy. Pertahankan akses yang sesuai dengan akun pemilik aplikasi. Backend memakai pemeriksaan OWNER_EMAIL yang sudah ada.
3. Pada repository GitHub Pages, unggah index.html, manifest.json, service-worker.js, dan folder icons/ ke folder publik yang sama (root jika URL Pages berakhiran github.io/nama-repo/).
4. Pastikan URL Pages dapat membuka /manifest.json dan /service-worker.js secara langsung.
5. Buka ulang URL GitHub Pages dengan Chrome. Muat ulang sekali atau dua kali agar service worker aktif. Chrome Android: menu ⋮ > Instal aplikasi / Tambahkan ke layar utama. Desktop: ikon Instal di address bar atau tombol instal di aplikasi jika Chrome memunculkannya.

CATATAN:
- Kode PWA memanggil Apps Script melalui JSONP untuk membaca/menyimpan data. Jika deployment Apps Script tidak dapat diakses dari browser publik atau meminta login/otorisasi, permintaan akan gagal dan harus disesuaikan dengan pengaturan akses deployment.
- Pengingat browser yang dijadwalkan dari JavaScript hanya berjalan ketika aplikasi/page aktif. Service worker tidak dapat menjalankan timer sendiri setelah aplikasi ditutup. Notifikasi saat aplikasi tertutup memerlukan Web Push + server pengirim push; paket ini tidak mengklaim fitur itu.
- Email reminder otomatis Apps Script tetap berjalan sesuai trigger backend.
