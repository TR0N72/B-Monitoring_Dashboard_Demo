'use strict';
// DB menyimpan UTC; tanggal saja (YYYY-MM-DD) dibaca sebagai hari WIB agar cocok dengan jam yang dilihat pengguna.
// shortcut: offset tetap (WIB tanpa DST), ubah lewat BMON_TZ_OFFSET_HOURS bila lokasi lain.
const OFFSET_H = Number(process.env.BMON_TZ_OFFSET_HOURS ?? 7) || 0;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const bound = (s, h, m, sec) => {
  if (typeof s !== 'string' || !DAY_RE.test(s)) return s;
  const [y, mo, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h - OFFSET_H, m, sec)).toISOString().slice(0, 19).replace('T', ' ');
};
const startOfDay = (s) => bound(s, 0, 0, 0);
const endOfDay = (s) => bound(s, 23, 59, 59);
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?$/;
// Tanggal kalender nyata? (menolak 2026-13-45 yang lolos regex)
const validDate = (s) => {
  const m = typeof s === 'string' && DATE_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
// Middleware: start_date/end_date rusak -> 400, bukan 500 dari MySQL.
const dateGuard = (req, res, next) => {
  for (const k of ['start_date', 'end_date']) {
    if (req.query[k] !== undefined && req.query[k] !== '' && !validDate(req.query[k])) {
      return res.status(400).json({ error: `${k} tidak valid (format YYYY-MM-DD atau YYYY-MM-DD HH:mm:ss).` });
    }
  }
  next();
};
module.exports = { startOfDay, endOfDay, validDate, dateGuard };
