# BROMO website QA

Pemeriksaan ini menjaga jalur publikasi situs statis BROMO. Pengujian berjalan di Chrome pada salinan berkas yang disiapkan untuk rilis. Tidak perlu layanan AI, API key pribadi, atau akun pengunjung.

## Pembagian tugas

| Pelaksana | Tanggung jawab |
| --- | --- |
| Pengelola website (Hilal) | Batasi perubahan, periksa diff, uji fitur yang berubah, tinjau hasil QA dan putuskan merge sesuai mandat. Verifikasi situs publik setelah rilis. |
| GitHub Actions, job BROMO QA | Jalankan pemeriksaan otomatis pada push dan pull request. Tampilkan ringkasan dan, bila tersedia, simpan bukti kegagalan selama tujuh hari. |
| GitHub Actions, job Publish verified main | Terbitkan paket yang telah lulus dari main. Job ini memiliki izin Pages terpisah dari pengujian. |
| Penanggung jawab riset (Pak Fakhruddin) | Konfirmasi substansi ilmiah, perubahan data, metode, hasil dan identitas riset. Persetujuan dapat didokumentasikan di luar GitHub. |

## Aktivasi pertama

1. Pastikan branch yang akan diuji berisi workflow ini dan perbaikan NAV-01. Branch lama yang belum memuat workflow tidak menjalankannya saat push. Jangan kirim langsung ke main.
2. Setelah pengiriman diizinkan, jalankan QA di branch dan PR. Periksa tab Actions serta Files changed. Pastikan pemeriksaan bernama **BROMO QA** sukses sebelum integrasi. Pertahankan riwayat commit NAV-01 dan QA terpisah bila digabung dalam PR awal.
3. Minta admin mengatur aturan main. Wajibkan PR dan status **BROMO QA** dari GitHub Actions, versi cabang terkini sebelum merge, serta larangan force push dan penghapusan. Batasi bypass. Persetujuan manusia wajib dapat dibiarkan nonaktif jika pengelola tunggal diberi mandat merge. Jangan mewajibkan job deploy sebagai syarat PR.
4. Sebelum merge pertama, pemilik atau maintainer yang berwenang perlu memilih Settings → Pages → Build and deployment → Source → **GitHub Actions**. Pertahankan environment github-pages hanya untuk main. Jangan mengaktifkan workflow publikasi kedua. Selama sumber masih Deploy from a branch, publikasi bawaan bekerja sendiri dan dapat menerbitkan perubahan meskipun QA gagal.
5. Setelah aturan dan sumber dikonfirmasi, merge PR yang lolos. Periksa kedua job, SHA deployment dan situs publik. Uji beranda, perjalanan produk sampai Host–Vector, menu global, peta dan publikasi. Catat URL, commit dan hasil uji. Periksa ulang setelah cache diperbarui jika versi lama masih terlihat.

## Perilaku workflow

- Push biasa dan PR yang memuat workflow menjalankan tes. Push pada branch pengembangan dan PR tidak menerbitkan situs. Hindari instruksi skip CI. Pertahankan pemeriksaan wajib agar PR yang tidak memiliki hasil sukses tidak digabung.
- Pada push ke main, QA dijalankan ulang. Jika gagal, dibatalkan atau tidak dapat menghasilkan paket, workflow tidak menjalankan deploy. Tidak ada langkah untuk menghapus situs lama.
- **Run workflow** pada main juga dapat menerbitkan situs setelah QA lulus. Gunakan hanya untuk rilis ulang yang disetujui. Untuk menguji tanpa publikasi, gunakan branch kerja.
- Deploy diproses bergiliran. Sebelum mengirim paket, job memeriksa mode publikasi dan SHA main saat itu. Eksekusi yang sudah tertinggal ditolak. Jangan menerbitkan commit lama dengan menjalankan ulang workflow lama.
- Aturan ini tidak menjamin ketersediaan layanan GitHub, CDN atau tile peta. Jika terjadi gangguan setelah deploy, cek status Pages dan SHA yang benar-benar aktif. Hentikan rilis berikutnya. Jika regresi berasal dari kode, buat PR revert terbatas dari main terbaru, uji kembali dan verifikasi rilis pemulihan. Hindari force push dan penghapusan situs. Belum ada rollback otomatis setelah rilis.

## Pengujian lokal

Gunakan Node.js 22, Git, dan Google Chrome. Dari direktori repo, jalankan satu per satu.

```powershell
Set-Location -LiteralPath .github/qa
npm ci --ignore-scripts --no-fund --no-audit
npm test
```

Pengujian memakai berkas dalam daftar Git dengan isi saat ini dari folder kerja. Tambahkan berkas baru yang memang akan dirilis ke Git sebelum menguji. Isi yang dapat dipublikasikan dibatasi pada HTML tingkat atas, products/ dan assets/ dengan jenis berkas yang diizinkan dalam site.mjs. Tinjau daftar ini sebelum menambah jenis aset atau direktori baru. Jangan menyimpan data pribadi di sana.

## Cakupan dan batas

- Tes wajib meliputi halaman utama dan produk, tujuan navigasi, klik menu produk, logo, tautan internal dan fragmen, ID ganda, pemuatan gaya, sintaks JS, galat halaman, luapan horizontal pada empat lebar layar, serta uji aksesibilitas otomatis untuk temuan serius dan kritis.
- Leaflet dimuat dari dependensi terkunci. Permintaan eksternal tidak diteruskan ke internet selama tes browser. Respons penerbit, CDN dan ketersediaan tile perlu diperiksa tersendiri. Pemeriksaan konservatif terhadap protokol dan pembukaan tab baru tidak menggantikan audit keamanan.
- Filter peta diverifikasi terhadap data demonstrasi sekarang. Jika data berubah dengan persetujuan peneliti, tinjau angka harapan secara independen. Filter periode yang belum menghitung tanggal tidak dinilai sebagai fitur lulus.
- NAV-02 masih menjadi peringatan pada layar kecil. UX-03 memiliki pengecualian terbatas untuk pemilih jenis observasi nonaktif. Hapus pengecualian setelah perbaikan. Pemeriksaan otomatis tidak menilai validitas ilmiah, keseluruhan aksesibilitas atau kesesuaian desain.
- Hasil gagal saat proses browser tersedia di artifacts/ lokal atau artefak qa-failure di Actions. Jangan menempelkan data sensitif pada halaman pengujian atau bukti PR.

Pedoman resmi mencakup [publikasi Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), [workflow Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) dan [aturan main](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
