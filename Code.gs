/**
 * MY REMINDER — Google Apps Script backend
 * Database: Google Sheets dengan sheet bernama KEGIATAN
 * Header wajib A:L (kolom LINK_BUKA ditambahkan untuk tautan pengingat).
 * A:K tetap seperti sebelumnya; L: LINK_BUKA
 */

const CONFIG = {
  APP_NAME: 'MY REMINDER',
  TIMEZONE: 'Asia/Makassar',
  SHEET_NAME: 'KEGIATAN',
  // Tempel ID Google Spreadsheet hasil konversi file XLSX di sini.
  // Contoh URL: https://docs.google.com/spreadsheets/d/ID_SPREADSHEET/edit
  SPREADSHEET_ID: 'TEMPEL_ID_SPREADSHEET_DI_SINI',
  CHECK_INTERVAL_MINUTES: 5
};

const HEADERS = [
  'ID', 'JUDUL', 'TANGGAL_JAM', 'KATEGORI', 'PRIORITAS',
  'CATATAN', 'REMINDER_MENIT', 'STATUS', 'EMAIL_SENT',
  'DIBUAT', 'DIUBAH', 'LINK_BUKA', 'JAM_PENGINGAT_1', 'JAM_PENGINGAT_2', 'HARI_PENGINGAT'
];

function setupMyReminder() {
  const id = CONFIG.SPREADSHEET_ID;
  if (!id || id === 'TEMPEL_ID_SPREADSHEET_DI_SINI') {
    throw new Error(
      'Isi CONFIG.SPREADSHEET_ID dengan ID Google Spreadsheet terlebih dahulu.'
    );
  }

  const ss = SpreadsheetApp.openById(id);
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet KEGIATAN tidak ditemukan. Periksa nama sheet.');
  }

  const first11 = sheet.getRange(1, 1, 1, 11).getDisplayValues()[0].map(v => String(v).trim());
  const expected11 = HEADERS.slice(0, 11);
  if (first11.join('|') !== expected11.join('|')) {
    throw new Error('Header sheet KEGIATAN kolom A sampai K tidak sesuai template MY REMINDER.');
  }
  const linkHeader = String(sheet.getRange(1, 12).getDisplayValue() || '').trim();
  if (!linkHeader) sheet.getRange(1, 12).setValue('LINK_BUKA');
  else if (linkHeader !== 'LINK_BUKA') throw new Error('Kolom L harus bernama LINK_BUKA.');
  if (!sheet.getRange(1, 13).getDisplayValue()) sheet.getRange(1, 13).setValue('JAM_PENGINGAT_1');
  if (!sheet.getRange(1, 14).getDisplayValue()) sheet.getRange(1, 14).setValue('JAM_PENGINGAT_2');
  if (!sheet.getRange(1, 15).getDisplayValue()) sheet.getRange(1, 15).setValue('HARI_PENGINGAT');

  ss.setSpreadsheetTimeZone(CONFIG.TIMEZONE);

  const props = PropertiesService.getScriptProperties();
  props.setProperty('DATABASE_ID', id);

  const ownerEmail = Session.getEffectiveUser().getEmail();
  if (!ownerEmail) {
    throw new Error('Email akun Google pemilik tidak dapat dibaca.');
  }
  props.setProperty('OWNER_EMAIL', ownerEmail);

  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'checkReminders') {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger('checkReminders')
    .timeBased()
    .everyMinutes(CONFIG.CHECK_INTERVAL_MINUTES)
    .create();

  return {
    success: true,
    email: ownerEmail,
    spreadsheetUrl: ss.getUrl(),
    message: 'Setup selesai. Trigger pengingat dibuat.'
  };
}

function authorizeUser_() {
  const props = PropertiesService.getScriptProperties();
  const owner = props.getProperty('OWNER_EMAIL');
  const active = Session.getActiveUser().getEmail();

  if (!owner) {
    throw new Error('Aplikasi belum disiapkan. Jalankan setupMyReminder().');
  }
  // Pada deployment "Only myself", Google sudah membatasi akses.
  // Pemeriksaan ini menjadi lapisan tambahan jika email aktif tersedia.
  if (active && active.toLowerCase() !== owner.toLowerCase()) {
    throw new Error('Akses ditolak. Aplikasi ini bersifat pribadi.');
  }
  return owner;
}

function getSheet_() {
  authorizeUser_();
  const id = PropertiesService.getScriptProperties().getProperty('DATABASE_ID');
  if (!id) throw new Error('Database belum dikonfigurasi.');
  const sheet = SpreadsheetApp.openById(id).getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) throw new Error('Sheet KEGIATAN tidak ditemukan.');
  return sheet;
}

function doGet(e) {
  if (e && e.parameter && e.parameter.api === '1') return handlePwaApi_(e);
  try {
    authorizeUser_();
  } catch (err) {
    return HtmlService.createHtmlOutput(
      '<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<body style="font-family:Arial;padding:30px;background:#101126;color:white">' +
      '<h2>MY REMINDER</h2><p>' + escapeHtml_(err.message) + '</p></body></html>'
    ).setTitle(CONFIG.APP_NAME);
  }

  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

function handlePwaApi_(e) {
  var callback = String((e.parameter && e.parameter.callback) || '');
  if (!/^[A-Za-z_$][0-9A-Za-z_$\.]*$/.test(callback)) callback = 'myReminderCallback';
  var result;
  try {
    var method = String(e.parameter.method || '');
    var payload = e.parameter.payload ? JSON.parse(e.parameter.payload) : {};
    if (method === 'getAppData') result = getAppData();
    else if (method === 'saveTask') result = saveTask(payload);
    else if (method === 'toggleTask') result = toggleTask(String(e.parameter.id || ''));
    else if (method === 'deleteTask') result = deleteTask(String(e.parameter.id || ''));
    else if (method === 'saveAttendanceSettings') result = saveAttendanceSettings(payload);
    else throw new Error('Metode API tidak dikenal.');
    result = { ok: true, data: result };
  } catch (err) {
    result = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  var js = callback + '(' + JSON.stringify(result).replace(/</g, '\\u003c') + ');';
  return ContentService.createTextOutput(js).setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function escapeHtml_(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function formatDateForClient_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm");
  }
  const s = String(value || '').trim();
  if (!s) return '';
  // Normalisasi nilai tanggal yang mungkin dibaca sebagai string dari XLSX.
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm");
  }
  return s;
}

function getAppData() {
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  const owner = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
  if (lastRow < 2) return { tasks: [], email: owner, attendance: getAttendanceSettings_() };

  const rows = sheet.getRange(2, 1, lastRow - 1, 15).getValues();
  const tasks = rows
    .filter(row => row[0] !== '' && row[0] !== null)
    .map(row => ({
      id: String(row[0]),
      title: String(row[1] || ''),
      dateTime: formatDateForClient_(row[2]),
      category: '',
      priority: String(row[4] || 'Sedang'),
      notes: String(row[5] || ''),
      reminderMinutes: Number(row[6] || 0),
      status: String(row[7] || 'BELUM'),
      emailSent: String(row[8] || ''),
      createdAt: row[9] ? String(row[9]) : '',
      updatedAt: row[10] ? String(row[10]) : '',
      openUrl: String(row[11] || ''),
      reminderTime1: normalizeTime_(row[12]),
      reminderTime2: normalizeTime_(row[13]),
      reminderDays: parseReminderDays_(row[14], row[2])
    }));

  return { tasks: tasks, email: owner, attendance: getAttendanceSettings_() };
}

function getAttendanceSettings_() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('ATTENDANCE_SETTINGS');
  if (raw) {
    try { return JSON.parse(raw); } catch (e) {}
  }
  return {
    enabled: false,
    clockIn: '07:00',
    clockOut: '13:00',
    days: [1, 2, 3, 4, 5, 6],
    url: 'https://jadwal-mengajar-guru-mimu.edgeone.dev'
  };
}

function getAttendanceSettings() {
  authorizeUser_();
  return getAttendanceSettings_();
}

function saveAttendanceSettings(data) {
  authorizeUser_();
  if (!data || typeof data !== 'object') throw new Error('Pengaturan jadwal tidak valid.');
  const clockIn = String(data.clockIn || '');
  const clockOut = String(data.clockOut || '');
  const url = String(data.url || '').trim();
  const days = Array.isArray(data.days) ? data.days.map(Number).filter(n => n >= 0 && n <= 6) : [];
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clockIn) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(clockOut)) {
    throw new Error('Jam masuk dan pulang harus menggunakan format jam yang valid.');
  }
  if (!/^https:\/\//i.test(url) || url.length > 2000) throw new Error('URL absensi harus diawali https://.');
  if (!days.length) throw new Error('Pilih minimal satu hari kerja.');
  const settings = { enabled: data.enabled === true, clockIn, clockOut, days: [...new Set(days)], url };
  PropertiesService.getScriptProperties().setProperty('ATTENDANCE_SETTINGS', JSON.stringify(settings));
  return { success: true, attendance: settings };
}

function checkAttendanceReminders_() {
  const settings = getAttendanceSettings_();
  if (!settings.enabled) return;
  const owner = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
  if (!owner) return;
  const now = new Date();
  const day = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'u')) % 7; // Minggu=0
  if (!settings.days.includes(day)) return;
  const dateKey = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const current = Utilities.formatDate(now, CONFIG.TIMEZONE, 'HH:mm');
  const props = PropertiesService.getScriptProperties();
  [
    { key: 'clockIn', label: 'ABSEN DATANG', time: settings.clockIn },
    { key: 'clockOut', label: 'ABSEN PULANG', time: settings.clockOut }
  ].forEach(item => {
    if (current < item.time) return;
    const sentKey = 'ATTENDANCE_SENT_' + item.key + '_' + dateKey;
    if (props.getProperty(sentKey) === 'SENT') return;
    MailApp.sendEmail({
      to: owner,
      subject: 'MY REMINDER - ' + item.label,
      body: 'Waktunya ' + item.label.toLowerCase() + '.\\n\\nBuka aplikasi Jadwal & Presensi MI Miftahul Ulum Anggana melalui tautan berikut:\\n' + settings.url + '\\n\\nPengingat otomatis MY REMINDER.'
    });
    props.setProperty(sentKey, 'SENT');
  });
}

function normalizeTime_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return Utilities.formatDate(value, CONFIG.TIMEZONE, 'HH:mm');
  const s = String(value || '').trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
}
function parseReminderDays_(value, legacyDate) {
  try {
    const parsed = Array.isArray(value) ? value : JSON.parse(String(value || '[]'));
    const days = [...new Set(parsed.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))];
    if (days.length) return days.sort((a,b) => a-b);
  } catch (e) {}
  // Data lama yang sebelumnya memakai satu tanggal tetap dijadwalkan pada hari tersebut.
  if (legacyDate instanceof Date && !isNaN(legacyDate.getTime())) {
    return [Number(Utilities.formatDate(legacyDate, CONFIG.TIMEZONE, 'u')) % 7];
  }
  return [];
}
function saveTask(data) {
  authorizeUser_();
  if (!data || typeof data !== 'object') throw new Error('Data tidak valid.');
  const title = String(data.title || '').trim();
  const time1 = normalizeTime_(data.reminderTime1);
  const time2 = normalizeTime_(data.reminderTime2);
  const days = Array.isArray(data.reminderDays) ? [...new Set(data.reminderDays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a,b) => a-b) : [];
  const priority = String(data.priority || 'Sedang');
  const notes = String(data.notes || '').trim();
  const openUrl = String(data.openUrl || '').trim();
  const reminder = Number(data.reminderMinutes);
  if (!title || title.length > 150) throw new Error('Nama kegiatan wajib diisi, maksimal 150 karakter.');
  if (!days.length) throw new Error('Pilih minimal satu hari pada jadwal pengingat.');
  if (!time1) throw new Error('Jam pengingat pertama wajib diisi.');
  if (data.reminderTime2 && !time2) throw new Error('Format jam pengingat kedua tidak valid.');
  if (time2 && time2 <= time1) throw new Error('Jam pengingat kedua harus setelah jam pengingat pertama.');
  if (notes.length > 2000) throw new Error('Catatan maksimal 2.000 karakter.');
  if (openUrl && (!/^https?:\/\//i.test(openUrl) || openUrl.length > 2000)) throw new Error('Tautan harus diawali http:// atau https:// dan maksimal 2.000 karakter.');
  if (!['Rendah','Sedang','Tinggi'].includes(priority)) throw new Error('Prioritas tidak valid.');
  if (![-1,0,5,15,30,60,1440].includes(reminder)) throw new Error('Waktu pengingat tidak valid.');

  const sheet = getSheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const lastRow = sheet.getLastRow();
    const id = data.id ? String(data.id) : Utilities.getUuid();
    let rowNumber = 0;
    if (data.id && lastRow >= 2) {
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
      const index = ids.indexOf(id);
      if (index < 0) throw new Error('Kegiatan tidak ditemukan.');
      rowNumber = index + 2;
    }
    let createdAt = new Date();
    if (rowNumber) createdAt = sheet.getRange(rowNumber, 10).getValue() || new Date();
    // Kolom C dipertahankan kosong untuk kompatibilitas database lama.
    const values = [[id, title, '', '', priority, notes, reminder, 'BELUM', '', createdAt, new Date(), openUrl, time1, time2, JSON.stringify(days)]];
    if (rowNumber) sheet.getRange(rowNumber, 1, 1, 15).setValues(values);
    else sheet.appendRow(values[0]);
    const targetRow = rowNumber || sheet.getLastRow();
    sheet.getRange(targetRow, 13, 1, 2).setNumberFormat('@');
    return { success: true, id: id };
  } finally { lock.releaseLock(); }
}

function toggleTask(id) {
  authorizeUser_();
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Data tidak ditemukan.');
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
  const index = ids.indexOf(String(id));
  if (index < 0) throw new Error('Kegiatan tidak ditemukan.');

  const row = index + 2;
  const current = String(sheet.getRange(row, 8).getValue());
  sheet.getRange(row, 8).setValue(current === 'SELESAI' ? 'BELUM' : 'SELESAI');
  sheet.getRange(row, 11).setValue(new Date());
  if (current === 'SELESAI') sheet.getRange(row, 9).clearContent();
  return { success: true };
}

function deleteTask(id) {
  authorizeUser_();
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Data tidak ditemukan.');
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
  const index = ids.indexOf(String(id));
  if (index < 0) throw new Error('Kegiatan tidak ditemukan.');
  sheet.deleteRow(index + 2);
  return { success: true };
}

function checkReminders() {
  const props = PropertiesService.getScriptProperties();
  const owner = props.getProperty('OWNER_EMAIL');
  const id = props.getProperty('DATABASE_ID');
  if (!owner || !id) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const sheet = SpreadsheetApp.openById(id).getSheetByName(CONFIG.SHEET_NAME);
    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      const rows = sheet.getRange(2, 1, lastRow - 1, 15).getValues();
      const now = new Date();
      const today = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd');
      const current = Utilities.formatDate(now, CONFIG.TIMEZONE, 'HH:mm');
      const day = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'u')) % 7;
      rows.forEach((row, i) => {
        if (String(row[7] || 'BELUM') !== 'BELUM') return;
        const days = parseReminderDays_(row[14], row[2]);
        if (!days.includes(day)) return;
        const t1 = normalizeTime_(row[12]);
        const t2 = normalizeTime_(row[13]);
        const extra = Number(row[6]);
        const sent = String(row[8] || '').split('|').filter(Boolean);
        const reminders = [];
        if (t1) reminders.push({key:today+':JAM1', time:t1, label:'Pengingat pertama'});
        if (t2) reminders.push({key:today+':JAM2', time:t2, label:'Pengingat kedua'});
        if (t1 && extra >= 0) reminders.push({key:today+':TAMBAHAN', time:offsetTime_(t1, -extra), label:'Pengingat tambahan'});
        reminders.forEach(rem => {
          if (sent.includes(rem.key) || current < rem.time || current >= offsetTime_(rem.time, 5)) return;
          const openUrl = String(row[11] || '');
          const body = [
            'Halo,', '', 'Ini ' + rem.label.toLowerCase() + ' dari MY REMINDER.',
            'Kegiatan: ' + String(row[1]), 'Hari: ' + ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][day],
            'Jam pengingat: ' + rem.time, 'Prioritas: ' + String(row[4] || 'Sedang'),
            'Catatan: ' + String(row[5] || '-'),
            ...(openUrl ? ['', 'Buka tautan kegiatan: ' + openUrl] : []), '', 'MY REMINDER'
          ].join('\n');
          MailApp.sendEmail(owner, 'MY REMINDER - ' + String(row[1]) + ' (' + rem.label + ')', body);
          sent.push(rem.key);
          sheet.getRange(i + 2, 9).setValue(sent.slice(-90).join('|'));
        });
      });
    }
    checkAttendanceReminders_();
  } finally { lock.releaseLock(); }
}

function offsetTime_(time, minutes) {
  const parts = time.split(':').map(Number);
  const total = parts[0] * 60 + parts[1] + minutes;
  const normalized = ((total % 1440) + 1440) % 1440;
  return String(Math.floor(normalized / 60)).padStart(2,'0') + ':' + String(normalized % 60).padStart(2,'0');
}
function offsetDateTime_(date, time, minutes) {
  const value = Utilities.parseDate(date + ' ' + time, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm');
  value.setMinutes(value.getMinutes() + minutes);
  return {date: Utilities.formatDate(value, CONFIG.TIMEZONE, 'yyyy-MM-dd'), time: Utilities.formatDate(value, CONFIG.TIMEZONE, 'HH:mm')};
}

function testReminderEmail() {
  const owner = authorizeUser_();
  MailApp.sendEmail(
    owner,
    'Tes MY REMINDER',
    'Email pengingat MY REMINDER berhasil dikonfigurasi.'
  );
  return 'Email tes dikirim ke ' + owner;
}
