/**
 * ============================================================
 *  Toko — penghubung Google Sheet ↔ website
 * ============================================================
 *  Tempel seluruh isi file ini di: Sheet → Extensions → Apps Script
 *
 *  Isi dulu 2 Script properties (Project Settings → Script properties):
 *    SITE_URL       → https://nama-web-lu.vercel.app   (tanpa garis miring di akhir)
 *    SHEETS_SECRET  → teks acak yang SAMA dengan SHEETS_SECRET di Vercel
 *
 *  Menu "Toko" akan muncul di Sheet setelah di-refresh.
 * ============================================================
 */

var TAB_PRODUK = 'Produk';
var TAB_ORDER = 'Order';

// Urutan kolom tab Produk. Jangan ubah urutan header tanpa ubah ini juga.
var KOLOM_PRODUK = ['slug', 'nama', 'deskripsi', 'harga', 'aktif', 'urutan', 'file', 'gambar'];
var KOLOM_ORDER = ['Waktu bayar (WIB)', 'Nomor pesanan', 'Produk', 'Total', 'Nama', 'Email', 'Metode bayar'];

var WARNA_ERROR = '#fde2e2';

/* ---------------------------- Menu ---------------------------- */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Toko')
    .addItem('🚀 Publish produk ke website', 'publishProduk')
    .addSeparator()
    .addItem('Cek koneksi ke website', 'cekKoneksi')
    .addItem('Siapkan sheet (sekali di awal)', 'siapkanSheet')
    .addToUi();
}

/* ----------------------- Setup awal sheet ---------------------- */

function siapkanSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Jakarta');

  // Tab Produk
  var produk = ss.getSheetByName(TAB_PRODUK) || ss.insertSheet(TAB_PRODUK);
  if (produk.getLastRow() === 0) {
    produk.appendRow(KOLOM_PRODUK);
    produk.appendRow(['template-cv-ats', 'Template CV ATS-Friendly',
      'Template CV yang lolos sistem rekrutmen otomatis. Format Google Docs & Word.',
      25000, true, 1, 'template-cv-ats.pdf', '']);
    produk.appendRow(['ebook-ui-ux-pemula', 'E-book UI/UX untuk Pemula',
      'Panduan 80 halaman dari riset sampai prototipe, lengkap dengan studi kasus.',
      49000, true, 2, 'ebook-ui-ux-pemula.pdf', '']);
  }
  produk.setFrozenRows(1);
  produk.getRange(1, 1, 1, KOLOM_PRODUK.length).setFontWeight('bold').setBackground('#f4f4f5');
  produk.getRange('E2:E').insertCheckboxes();          // aktif
  produk.getRange('D2:D').setNumberFormat('#,##0');    // harga
  produk.getRange('A1').setNote('slug = alamat produk di web, contoh: template-cv-ats\n' +
    'Huruf kecil, angka, strip. JANGAN diganti setelah ada yang beli.');
  produk.getRange('G1').setNote('Nama file di Supabase Storage (bucket produk-digital), contoh: template-cv-ats.pdf');
  produk.getRange('H1').setNote('Link gambar, harus diawali https://. Boleh kosong.');

  // Tab Order
  var order = ss.getSheetByName(TAB_ORDER) || ss.insertSheet(TAB_ORDER);
  if (order.getLastRow() === 0) order.appendRow(KOLOM_ORDER);
  order.setFrozenRows(1);
  order.getRange(1, 1, 1, KOLOM_ORDER.length).setFontWeight('bold').setBackground('#f4f4f5');
  order.getRange('A2:A').setNumberFormat('dd mmm yyyy, HH:mm');
  order.getRange('D2:D').setNumberFormat('"Rp"#,##0');

  SpreadsheetApp.getUi().alert('Sheet siap ✅',
    'Tab "Produk" dan "Order" udah dibuat.\n\n' +
    'Tab Order diisi otomatis oleh website, jangan diedit manual ya.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

/* ---------------------- Publish produk ------------------------ */

function publishProduk() {
  var ui = SpreadsheetApp.getUi();
  var cfg = ambilConfig_();
  if (!cfg) return;

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB_PRODUK);
  if (!sheet) {
    ui.alert('Tab "Produk" belum ada. Jalankan menu Toko → Siapkan sheet dulu.');
    return;
  }

  var lastRow = sheet.getLastRow();
  var data = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, KOLOM_PRODUK.length).getValues() : [];
  // Bersihkan tanda error dari publish sebelumnya.
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, KOLOM_PRODUK.length).setBackground(null);

  var produk = [];
  data.forEach(function (r, i) {
    // Baris dianggap kosong kalau slug, nama, dan harga kosong.
    // (Kotak centang kosong bernilai FALSE, jadi gak dihitung.)
    var isi = function (v) { return v !== '' && v !== null && String(v).trim() !== ''; };
    if (!isi(r[0]) && !isi(r[1]) && !isi(r[3])) return;
    produk.push({
      row: i + 2,
      slug: String(r[0]).trim(),
      name: String(r[1]).trim(),
      description: String(r[2]).trim(),
      price: typeof r[3] === 'number' ? r[3] : String(r[3]),
      is_active: r[4] === true || r[4] === false ? r[4] : String(r[4]),
      sort_order: typeof r[5] === 'number' ? r[5] : i + 1,
      file_path: String(r[6]).trim(),
      image_url: String(r[7]).trim(),
    });
  });

  var aktif = produk.filter(function (p) { return p.is_active === true; }).length;
  var jawab = ui.alert('Publish ke website?',
    produk.length + ' produk akan dikirim (' + aktif + ' aktif, ' + (produk.length - aktif) + ' disembunyikan).\n\n' +
    'Produk yang udah gak ada di tab ini akan disembunyikan dari web.',
    ui.ButtonSet.YES_NO);
  if (jawab !== ui.Button.YES) return;

  SpreadsheetApp.getActiveSpreadsheet().toast('Mengirim ke website…', 'Toko', 10);

  var res;
  try {
    res = UrlFetchApp.fetch(cfg.siteUrl + '/api/sync-products', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + cfg.secret },
      payload: JSON.stringify({ products: produk }),
      muteHttpExceptions: true,
    });
  } catch (e) {
    ui.alert('Gagal nyambung ke website ❌',
      'Cek SITE_URL di Script properties dan koneksi internet.\n\nDetail: ' + e.message, ui.ButtonSet.OK);
    return;
  }

  var body = {};
  try { body = JSON.parse(res.getContentText()); } catch (e) { body = {}; }

  if (res.getResponseCode() === 200 && body.ok) {
    var s = body.summary;
    ui.alert('Berhasil dipublish ✅',
      s.active + ' produk tampil di web.\n' +
      (s.total - s.active) + ' produk disembunyikan (kolom aktif gak dicentang).\n' +
      (s.hiddenBecauseRemoved ? s.hiddenBecauseRemoved + ' produk lama disembunyikan karena udah gak ada di sheet.\n' : '') +
      '\nBuka web dan refresh buat lihat hasilnya.',
      ui.ButtonSet.OK);
    return;
  }

  if (res.getResponseCode() === 422 && body.errors) {
    // Tandai baris yang salah dengan warna merah muda.
    body.errors.forEach(function (msg) {
      var m = /^Baris (\d+)/.exec(msg);
      if (m) sheet.getRange(Number(m[1]), 1, 1, KOLOM_PRODUK.length).setBackground(WARNA_ERROR);
    });
    ui.alert('Belum dipublish, ada yang perlu dibenerin ✋',
      'Gak ada perubahan yang disimpan. Baris yang bermasalah udah ditandai merah muda.\n\n' +
      body.errors.join('\n'),
      ui.ButtonSet.OK);
    return;
  }

  if (res.getResponseCode() === 401) {
    ui.alert('Kunci rahasia gak cocok 🔑',
      'SHEETS_SECRET di Script properties harus sama persis dengan yang di Vercel.', ui.ButtonSet.OK);
    return;
  }

  ui.alert('Publish gagal ❌',
    (body.error || 'Website lagi gangguan.') + '\n\n(Kode ' + res.getResponseCode() + ')', ui.ButtonSet.OK);
}

function cekKoneksi() {
  var ui = SpreadsheetApp.getUi();
  var cfg = ambilConfig_();
  if (!cfg) return;
  try {
    var res = UrlFetchApp.fetch(cfg.siteUrl + '/api/sync-products', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + cfg.secret },
      payload: JSON.stringify({ products: 'cek' }),
      muteHttpExceptions: true,
    });
    var code = res.getResponseCode();
    if (code === 400) ui.alert('Koneksi aman ✅', 'Website bisa dihubungi dan kunci rahasianya cocok.', ui.ButtonSet.OK);
    else if (code === 401) ui.alert('Kunci rahasia gak cocok 🔑', 'Samakan SHEETS_SECRET di sini dan di Vercel.', ui.ButtonSet.OK);
    else ui.alert('Ada yang aneh', 'Website menjawab dengan kode ' + code + '. Cek SITE_URL.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Gagal nyambung ❌', 'Cek SITE_URL.\n\nDetail: ' + e.message, ui.ButtonSet.OK);
  }
}

/* ------------- Terima order lunas dari website ---------------- */
/* Dipanggil website lewat URL Web App (Deploy → Web app).         */

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var cfg = PropertiesService.getScriptProperties();
    var body = JSON.parse(e.postData.contents);

    if (!body || body.secret !== cfg.getProperty('SHEETS_SECRET')) {
      return json_({ ok: false, error: 'unauthorized' });
    }
    if (body.type !== 'order_paid' || !body.order) {
      return json_({ ok: false, error: 'unknown type' });
    }

    var o = body.order;
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB_ORDER);
    if (!sheet) return json_({ ok: false, error: 'tab Order belum ada' });

    // Jangan catat dobel.
    var sudahAda = sheet.getRange('B:B').createTextFinder(o.order_code).matchEntireCell(true).findNext();
    if (sudahAda) return json_({ ok: true, duplicate: true });

    sheet.appendRow([
      o.paid_at ? new Date(o.paid_at) : new Date(),
      o.order_code,
      aman_(o.product_name),
      Number(o.amount),
      aman_(o.buyer_name),
      aman_(o.buyer_email),
      namaMetode_(o.payment_type),
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* -------------------------- Helper ---------------------------- */

function ambilConfig_() {
  var p = PropertiesService.getScriptProperties();
  var siteUrl = (p.getProperty('SITE_URL') || '').replace(/\/+$/, '');
  var secret = p.getProperty('SHEETS_SECRET') || '';
  if (!/^https:\/\//.test(siteUrl) || secret.length < 32) {
    SpreadsheetApp.getUi().alert('Setting belum lengkap ⚙️',
      'Isi Script properties dulu (Extensions → Apps Script → Project Settings):\n\n' +
      '• SITE_URL = https://nama-web-lu.vercel.app\n' +
      '• SHEETS_SECRET = sama dengan di Vercel (min. 32 karakter)',
      SpreadsheetApp.getUi().ButtonSet.OK);
    return null;
  }
  return { siteUrl: siteUrl, secret: secret };
}

// Cegah isian pembeli dibaca sebagai rumus (=, +, -, @) oleh Google Sheets.
function aman_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function namaMetode_(t) {
  var map = {
    bank_transfer: 'Virtual Account', echannel: 'Mandiri Bill', qris: 'QRIS',
    gopay: 'GoPay', shopeepay: 'ShopeePay', credit_card: 'Kartu kredit', cstore: 'Gerai retail',
  };
  return map[t] || t || '-';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
