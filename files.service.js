/* =========================================================
   ملفات العملاء (PDF) + متابعة العميل
   الملف نفسه بيتحفظ على القرص في مجلد uploads (جنب قاعدة البيانات)،
   وقاعدة البيانات بتحفظ بياناته بس (الاسم، الحجم، مين رفعه، إمتى).
   كل الملفات بتمر من هنا: الرفع، التنزيل، الحذف، وقائمة العملاء.
   ========================================================= */
const fs = require('fs');
const path = require('path');
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/http');

// نتأكد إن مجلد الملفات موجود أول ما السيرفر يقوم
fs.mkdirSync(config.uploadsDir, { recursive: true });

// حالات متابعة العميل: لسه / اتكلمت / خلص
const FOLLOWUP = ['new', 'talked', 'done'];

/* ---------- مين يقدر يشوف ميتنج معيّن ----------
   الأدمن: كل حاجة.
   التيلي سيلز: الميتنجات اللي سجلها هو.
   السيلز: الميتنجات اللي هو مسؤول عنها (أو اللي سجلها بنفسه).
   ده أضيق من قائمة العرض (السيلز بيشوف الكل)،
   لأن ملفات العميل بيانات خاصة بالميتنج نفسه. */
function canAccess(user, meeting) {
  if (!meeting || !user) return false;
  if (user.role === 'admin') return true;
  if (meeting.created_by === user.id) return true;
  if (meeting.sales_rep_id === user.id) return true;
  return false;
}

// نجيب الميتنج أو نرمي 404
function meetingRow(id) {
  const row = db.prepare('SELECT id, created_by, sales_rep_id, client_name, company FROM meetings WHERE id = ?').get(Number(id));
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');
  return row;
}

// نتأكد إن المستخدم مسموح له بالميتنج، وإلا 403
function assertMeetingAccess(user, id) {
  const row = meetingRow(id);
  if (!canAccess(user, row)) throw new HttpError(403, 'الميتنج ده مش بتاعك');
  return row;
}

/* ---------- تحويل صف الملف للشكل اللي الواجهة بتستخدمه ---------- */
function toFile(row) {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    name: row.original_name,
    size: row.size_bytes,
    createdAt: row.created_at,
    uploadedBy: { id: row.uploaded_by, name: row.uploader_name || '—' },
    url: '/api/files/' + row.id                 // لينك التنزيل (بعد فحص الصلاحية)
  };
}

// كل ملفات ميتنج واحد
function listForMeeting(meetingId) {
  const rows = db.prepare(`
    SELECT f.*, u.name AS uploader_name
    FROM meeting_files f JOIN users u ON u.id = f.uploaded_by
    WHERE f.meeting_id = ? ORDER BY f.id ASC
  `).all(Number(meetingId));
  return rows.map(toFile);
}

/* ---------- ربط الملفات بقائمة ميتنجات في استعلام واحد ----------
   عشان صفحة الميتنجات متعملش استعلام لكل كارت. */
function attachTo(meetings) {
  if (!meetings || !meetings.length) return meetings;
  const ids = meetings.map(m => m.id);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT f.*, u.name AS uploader_name
    FROM meeting_files f JOIN users u ON u.id = f.uploaded_by
    WHERE f.meeting_id IN (${placeholders}) ORDER BY f.id ASC
  `).all(...ids);

  const byMeeting = new Map();
  rows.forEach(r => {
    if (!byMeeting.has(r.meeting_id)) byMeeting.set(r.meeting_id, []);
    byMeeting.get(r.meeting_id).push(toFile(r));
  });
  meetings.forEach(m => { m.files = byMeeting.get(m.id) || []; });
  return meetings;
}

/* ---------- اسم الملف العربي ----------
   المتصفح بيبعت اسم الملف بترميز latin1، فالحروف العربية بتوصل مشفّرة غلط.
   بنحوّلها لـ UTF-8 عشان الاسم يتخزن ويتعرض صح. */
function fixName(name) {
  const raw = String(name || 'ملف.pdf');
  if (!/[\u0080-\u00ff]/.test(raw)) return raw;          // إنجليزي عادي — زي ما هو
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? raw : decoded;      // لو التحويل بوّظ الاسم، نسيب الأصلي
}

/* ---------- إضافة ملف ----------
   الملف نفسه وصل من multer على القرص، هنا بنحفظ بياناته بس. */
function addFile(user, meetingId, file) {
  assertMeetingAccess(user, meetingId);
  if (!file) throw new HttpError(422, 'اختار ملف PDF الأول');

  const ts = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO meeting_files (meeting_id, original_name, stored_name, mime_type, size_bytes, uploaded_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(Number(meetingId), fixName(file.originalname), file.filename, file.mimetype || 'application/pdf', file.size || 0, user.id, ts);

  const row = db.prepare(`
    SELECT f.*, u.name AS uploader_name FROM meeting_files f JOIN users u ON u.id = f.uploaded_by
    WHERE f.id = ?
  `).get(info.lastInsertRowid);
  return toFile(row);
}

/* ---------- تنزيل ملف ----------
   بيرجع مسار الملف على القرص + الاسم الأصلي، بعد فحص الصلاحية. */
function forDownload(user, fileId) {
  const row = db.prepare(`
    SELECT f.*, m.created_by, m.sales_rep_id
    FROM meeting_files f JOIN meetings m ON m.id = f.meeting_id
    WHERE f.id = ?
  `).get(Number(fileId));
  if (!row) throw new HttpError(404, 'الملف مش موجود');
  if (!canAccess(user, row)) throw new HttpError(403, 'الملف ده مش بتاعك');

  const abs = path.join(config.uploadsDir, row.stored_name);
  if (!fs.existsSync(abs)) throw new HttpError(404, 'الملف نفسه مش موجود على السيرفر');
  return { abs, name: row.original_name };
}

/* ---------- حذف ملف ----------
   اللي رفعه أو الأدمن بس. الملف بيتشال من القرص كمان. */
function removeFile(user, fileId) {
  const row = db.prepare('SELECT * FROM meeting_files WHERE id = ?').get(Number(fileId));
  if (!row) throw new HttpError(404, 'الملف مش موجود');
  if (user.role !== 'admin' && row.uploaded_by !== user.id) {
    throw new HttpError(403, 'مينفعش تمسح ملف مش من رفعك');
  }

  db.prepare('DELETE FROM meeting_files WHERE id = ?').run(row.id);
  const abs = path.join(config.uploadsDir, row.stored_name);
  try { if (fs.existsSync(abs)) fs.unlinkSync(abs); } catch (err) { /* لو القرص رفض، السجل اتشال خلاص */ }
  return { deleted: true, id: row.id };
}

/* ---------- تغيير حالة متابعة العميل ---------- */
function setFollowup(user, meetingId, status) {
  const meeting = assertMeetingAccess(user, meetingId);
  if (!FOLLOWUP.includes(status)) throw new HttpError(422, 'حالة المتابعة غير معروفة');

  const ts = new Date().toISOString();
  db.prepare('UPDATE meetings SET followup_status = ?, followup_at = ?, followup_by = ?, updated_at = ? WHERE id = ?')
    .run(status, ts, user.id, ts, meeting.id);

  return { id: meeting.id, followup: { status, at: ts, by: { id: user.id, name: user.name } } };
}

/* ---------- قائمة العملاء ----------
   كل عميل عنده ملف PDF واحد على الأقل.
   الأدمن بيشوف الكل، وغيره بيشوف عملاء ميتنجاته هو. */
function clients(user, statusFilter) {
  const where = ['EXISTS (SELECT 1 FROM meeting_files f WHERE f.meeting_id = m.id)'];
  const params = [];

  if (user.role === 'telesales') {
    where.push('m.created_by = ?');
    params.push(user.id);
  } else if (user.role === 'sales') {
    where.push('m.sales_rep_id = ?');
    params.push(user.id);
  }
  if (statusFilter && FOLLOWUP.includes(statusFilter)) {
    where.push('m.followup_status = ?');
    params.push(statusFilter);
  }

  const rows = db.prepare(`
    SELECT m.id, m.client_name, m.company, m.client_mobile, m.meeting_date, m.meeting_time,
           m.status, m.followup_status, m.followup_at, m.created_by, m.sales_rep_id,
           m.brief, m.brief_at, m.tel_brief, m.tel_brief_at,
           c.name AS creator_name, s.name AS sales_rep_name,
           fb.name AS followup_by_name,
           (SELECT COUNT(*) FROM meeting_files f WHERE f.meeting_id = m.id) AS file_count,
           (SELECT MAX(f.created_at) FROM meeting_files f WHERE f.meeting_id = m.id) AS last_file_at
    FROM meetings m
    JOIN users c ON c.id = m.created_by
    LEFT JOIN users s ON s.id = m.sales_rep_id
    LEFT JOIN users fb ON fb.id = m.followup_by
    WHERE ${where.join(' AND ')}
    ORDER BY (last_file_at) DESC
  `).all(...params);

  const items = rows.map(r => ({
    meetingId: r.id,
    client: r.client_name,
    company: r.company,
    phone: r.client_mobile,
    meetingDate: r.meeting_date,
    meetingTime: r.meeting_time,
    status: r.status,
    filesCount: r.file_count,
    lastFileAt: r.last_file_at,
    createdBy: { id: r.created_by, name: r.creator_name },
    salesRep: r.sales_rep_id ? { id: r.sales_rep_id, name: r.sales_rep_name } : null,
    briefs: {
      sales: { text: r.brief || '', at: r.brief_at || null },
      telesales: { text: r.tel_brief || '', at: r.tel_brief_at || null }
    },
    followup: {
      status: r.followup_status || 'new',
      at: r.followup_at,
      by: r.followup_by_name ? { name: r.followup_by_name } : null
    },
    files: []
  }));

  // نضيف ملفات كل عميل (مين عمل الـ PDF وإمتى) في استعلام واحد
  if (items.length) {
    const ids = items.map(i => i.meetingId);
    const rowsF = db.prepare(`
      SELECT f.*, u.name AS uploader_name FROM meeting_files f JOIN users u ON u.id = f.uploaded_by
      WHERE f.meeting_id IN (${ids.map(() => '?').join(',')}) ORDER BY f.id ASC
    `).all(...ids);
    const map = new Map();
    rowsF.forEach(r => {
      if (!map.has(r.meeting_id)) map.set(r.meeting_id, []);
      map.get(r.meeting_id).push(toFile(r));
    });
    items.forEach(i => { i.files = map.get(i.meetingId) || []; });
  }

  return items;
}

module.exports = {
  FOLLOWUP,
  canAccess,
  assertMeetingAccess,
  listForMeeting,
  attachTo,
  addFile,
  forDownload,
  removeFile,
  setFollowup,
  clients
};
