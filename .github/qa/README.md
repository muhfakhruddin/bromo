# BROMO website QA

Pemeriksaan otomatis BROMO berjalan terpisah dari publikasi bawaan GitHub Pages. Pengujian berjalan di Chrome pada salinan berkas yang disiapkan untuk rilis. Tidak perlu layanan AI, API key pribadi, atau akun pengunjung.

## Pembagian tugas

| Pelaksana | Tanggung jawab |
| --- | --- |
| Pengelola website (Hilal) | Batasi perubahan, periksa diff, uji fitur yang berubah, tinjau hasil QA dan putuskan merge sesuai mandat. Verifikasi situs publik setelah rilis. |
| GitHub Actions, job BROMO QA | Jalankan pemeriksaan otomatis pada push dan pull request. Tampilkan ringkasan dan, bila tersedia, simpan bukti kegagalan selama tujuh hari. |
| GitHub Pages | Selama sumber publikasi berupa branch main, Pages membangun situs secara independen dari QA. |
| Penanggung jawab riset (Pak Fakhruddin) | Konfirmasi substansi ilmiah, perubahan data, metode, hasil dan identitas riset. Persetujuan dapat didokumentasikan di luar GitHub. |

## Publikasi dan tindak lanjut

- Mode saat ini adalah **Deploy from a branch** dari akar main. Setiap push biasa yang memuat workflow memicu pengujian versi terakhir pada push tersebut. PR juga diuji. Pada main, Pages dapat menerbitkan perubahan meski QA gagal. Hasil gagal tetap terlihat di Actions. Kegagalan build Pages sendiri tetap dapat menghalangi penerbitan.
- Untuk pekerjaan pengelola, gunakan branch terpisah, tinjau diff dan tunggu hasil QA PR yang sukses sebelum merge. Setelah merge, periksa SHA deployment Pages serta uji URL publik yang terdampak. Jangan mengandalkan tanda centang QA sebagai bukti deployment.
- Jika job BROMO QA gagal pada push oleh akun muhfakhruddin, workflow membuat satu Issue publik per ID run untuk azharhf. Tidak ada Issue otomatis untuk peringatan saja, pembatalan, PR atau push akun lain. Pemeriksaan menggunakan akun pemicu awal, bukan nama penulis commit. Pengulangan run mencari penanda yang sama termasuk pada Issue tertutup.
- Issue berisi nomor dan tautan run. Jangan tambahkan data privat ke Issue, Git, log maupun gambar. Hasil tes GitHub merangkum tahap yang gagal. Jalankan ulang secara lokal untuk melihat detail. Periksa job Assign QA follow-up jika penugasan gagal.
- Jika terjadi regresi, dokumentasikan commit dan halaman terdampak. Gunakan PR perbaikan terbatas atau revert yang ditinjau, lalu periksa ulang deployment. Tidak ada rollback otomatis.
- Bila kelak sumber Pages diubah oleh administrator menjadi GitHub Actions, alur berubah. Dalam mode itu, push atau Run workflow pada main hanya menerbitkan paket setelah QA sukses dan SHA main terbaru dikonfirmasi. Push branch kerja dan PR tidak melakukan deployment. Jangan mengaktifkan dua alur publikasi sekaligus.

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
