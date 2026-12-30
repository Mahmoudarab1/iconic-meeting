/* =========================================================
   الإشعارات (جرس التنبيهات)
   الفكرة: كل حدث مهم بيتحوّل لصف في جدول notifications لكل واحد
   المفروض يعرف. الحدث نفسه له رقم (eventId) جاي من meeting_history،
   وبنستخدمه في مفتاح تكرار (dedupe_key) عشان محدش ياخد إشعارين
   على نفس الحدث، مهما حصلت إعادة محاولة أو الطلب اتنفّذ مرتين.
   قاعدة ثابتة: صاحب الفعل مايتشعرش بفعله هو.
   ========================================================= */
const db = require('../db');

const now = () => new Date().toISOString();

/* ---------- استعلامات بتتجهّز كسول ----------
   مش بنجهّز أي استعلام وقت تحميل الملف (زي ما اتفقنا في بادج الأمان)،
   عشان أي عمود جديد يتضاف في الترقية مايكسرش إقلاع السيرفر. */
let stmtInsert = null;
function insertStmt() {
  if (!stmtInsert) {
    stmtInsert = db.prepare(`
      INSERT OR IGNORE INTO notifications
        (user_id, meeting_id, kind, title, body, client_name, company,
         actor_id, actor_name, dedupe_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }
  return stmtInsert;
}

let stmtSales = null;
function activeSalesStmt() {
  if (!stmtSales) {
    stmtSales = db.prepare(`
      SELECT id FROM users
       WHERE role = 'sales' AND is_active = 1 AND status <> 'rejected'
    `);
  }
  return stmtSales;
}

let stmtPrune = null;
function pruneStmt() {
  if (!stmtPrune) {
    // بنسيب آخر ٣٠٠ إشعار لكل مستخدم وبنشيل الأقدم (مش بنكبّر الداتابيز بلا داعي)
    stmtPrune = db.prepare(`
      DELETE FROM notifications
       WHERE user_id = ?
         AND id NOT IN (SELECT id FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 300)
    `);
  }
  return stmtPrune;
}

/* ---------- أدوات داخلية ---------- */

// نص مختصر للميتنج: الشركة لو موجودة، وإلا اسم العميل
function subjectOf(m) {
  const company = String(m.company || '').trim();
  const client = String(m.client_name || '').trim();
  return company || client || 'ميتنج';
}

// بنضيف إشعار واحد لمستخدم واحد. لو المستخدم هو اللي عمل الفعل، مفيش إشعار.
function addOne(userId, meetingId, kind, title, body, meeting, actor, eventId) {
  if (!userId) return;
  if (actor && Number(userId) === Number(actor.id)) return;   // مفيش إشعار لصاحب الفعل

  const dedupe = 'e' + eventId + ':u' + userId;
  try {
    insertStmt().run(
      Number(userId),
      meetingId ? Number(meetingId) : null,
      kind,
      title,
      body || '',
      String(meeting.client_name || ''),
      String(meeting.company || ''),
      actor ? actor.id : null,
      actor ? String(actor.name || '') : '',
      dedupe,
      now()
    );
    pruneStmt().run(Number(userId), Number(userId));
  } catch (err) {
    // الإشعار عمره ما يكسر العملية الأساسية (قبول/رفض/تعديل)
    console.error('[إشعارات] فشل حفظ إشعار:', err.message);
  }
}

// قائمة المستخدمين من غير تكرار ومن غير صاحب الفعل
function uniqueIds(rows, actor) {
  const seen = new Set();
  const out = [];
  rows.forEach(r => {
    const id = Number(r && (r.id !== undefined ? r.id : r));
    if (!id || seen.has(id)) return;
    if (actor && id === Number(actor.id)) return;
    seen.add(id);
    out.push(id);
  });
  return out;
}

/* ---------- الأحداث ---------- */

// ميتنج جديد: بيروح للسيلز المسؤول لو محدد، وإلا لكل السيلز النشطين
// (الميتنج من غير سيلز بيظهر لكل السيلز عشان حد يقبله)
function onCreated(meeting, actor, eventId) {
  let targets = [];
  if (meeting.sales_rep_id) {
    targets = [Number(meeting.sales_rep_id)];
  } else {
    targets = uniqueIds(activeSalesStmt().all(), actor);
  }

  const title = 'ميتنج جديد';
  const body = (actor ? actor.name + ' سجّل' : 'اتسجل') + ' ميتنج لـ ' + subjectOf(meeting);
  targets.forEach(uid => addOne(uid, meeting.id, 'new_meeting', title, body, meeting, actor, eventId));
}

// قبول أو رفض: بيروح للتيلي سيلز اللي سجّل الميتنج
function onDecision(meeting, actor, eventId, kind, reason) {
  const title = kind === 'accepted' ? 'تم قبول ميتنجك' : 'تم رفض ميتنجك';
  let body = (actor ? actor.name : 'السيلز') + (kind === 'accepted' ? ' قبِل' : ' رفض')
    + ' ميتنج ' + subjectOf(meeting);
  if (kind === 'rejected' && reason) {
    const why = [reason.chip, reason.text].filter(Boolean).join(' - ');
    if (why) body += ' · السبب: ' + why;
  }
  addOne(meeting.created_by, meeting.id, kind, title, body, meeting, actor, eventId);
}

// تعديل بعد القبول: بيروح للسيلز المسؤول (لو اللي عدّل حد تاني)
function onEdited(meeting, actor, eventId) {
  if (!meeting.sales_rep_id) return;
  const title = 'الميتنج اتعدّل بعد القبول';
  const body = (actor ? actor.name : 'حد') + ' عدّل بيانات ميتنج ' + subjectOf(meeting);
  addOne(meeting.sales_rep_id, meeting.id, 'edited', title, body, meeting, actor, eventId);
}

// «تم» أو «ملغي»: الطرف التاني بس اللي بياخد إشعار
// (السيلز عملها → التيلي سيلز يعرف، والتيلي سيلز عملها → السيلز يعرف)
function onStatus(meeting, actor, eventId, kind) {
  const title = kind === 'done' ? 'الميتنج تم' : 'الميتنج اتلغى';
  const body = (actor ? actor.name : 'حد') + (kind === 'done' ? ' علّم إن' : ' لغى')
    + ' ميتنج ' + subjectOf(meeting);

  const targets = [];
  if (meeting.created_by) targets.push(meeting.created_by);
  if (meeting.sales_rep_id) targets.push(meeting.sales_rep_id);

  uniqueIds(targets, actor).forEach(uid => addOne(uid, meeting.id, kind, title, body, meeting, actor, eventId));
}

/* ---------- القراءة ---------- */

let stmtList = null;
function listStmt() {
  if (!stmtList) {
    stmtList = db.prepare(`
      SELECT id, kind, title, body, client_name, company, actor_name,
             meeting_id, created_at, read_at
        FROM notifications
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ?
    `);
  }
  return stmtList;
}

let stmtUnread = null;
function unreadStmt() {
  if (!stmtUnread) {
    stmtUnread = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL');
  }
  return stmtUnread;
}

function toApi(row) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    client: row.client_name,
    company: row.company,
    actor: row.actor_name,
    meetingId: row.meeting_id,
    createdAt: row.created_at,
    read: !!row.read_at
  };
}

function unreadCount(user) {
  return unreadStmt().get(user.id).n;
}

function list(user, limit) {
  const n = Math.min(Math.max(Number(limit) || 30, 1), 100);
  return {
    items: listStmt().all(user.id, n).map(toApi),
    unread: unreadCount(user)
  };
}

/* ---------- القراءة (تعليم كمقروء) ---------- */

let stmtRead = null;
function readStmt() {
  if (!stmtRead) {
    // بنعلّم إشعارات المستخدم هو بس، ولو كانت مقروءة خلاص مفيش تغيير
    stmtRead = db.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL');
  }
  return stmtRead;
}

let stmtReadAll = null;
function readAllStmt() {
  if (!stmtReadAll) {
    stmtReadAll = db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL');
  }
  return stmtReadAll;
}

function markRead(user, ids) {
  const ts = now();
  const list = Array.isArray(ids) ? ids : [ids];
  const run = db.transaction(() => {
    list.forEach(id => {
      const n = Number(id);
      if (n) readStmt().run(ts, n, user.id);
    });
  });
  run();
  return { unread: unreadCount(user) };
}

function markAllRead(user) {
  readAllStmt().run(now(), user.id);
  return { unread: 0 };
}

module.exports = {
  onCreated,
  onDecision,
  onEdited,
  onStatus,
  list,
  unreadCount,
  markRead,
  markAllRead
};
