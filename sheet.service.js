/* =========================================================
   الشيت: كشف العملاء اللي اتقبلوا
   أول ما السيلز يقبل ميتنج، بنحفظ صف في جدول approved_clients
   فيه بيانات العميل اللي اتقبلت وقت الموافقة بالظبط + مين قبله وامتى.
   الشيت بيقرا من الجدول ده، وبيجيب البريف وحالة المتابعة من الميتنج نفسه
   عشان أي حاجة بتتكتب بعد القبول تظهر على طول.
   ========================================================= */
const db = require('../db');

const now = () => new Date().toISOString();

/* ---------- استعلامات بتتجهّز كسول (مش وقت تحميل الملف) ---------- */
let stmtInsert = null;
function insertStmt() {
  if (!stmtInsert) {
    stmtInsert = db.prepare(`
      INSERT OR IGNORE INTO approved_clients
        (meeting_id, client_name, client_mobile, company, meeting_date, meeting_time, note,
         sales_rep_id, sales_rep_name, created_by, created_by_name,
         approved_by, approved_by_name, approved_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }
  return stmtInsert;
}

let stmtBackfill = null;
function backfillStmt() {
  if (!stmtBackfill) {
    // ترقية: أي ميتنج قديم اتقبل أو خلص قبل ما الشيت يتعمل بيتضاف مرة واحدة
    stmtBackfill = db.prepare(`
      INSERT OR IGNORE INTO approved_clients
        (meeting_id, client_name, client_mobile, company, meeting_date, meeting_time, note,
         sales_rep_id, sales_rep_name, created_by, created_by_name,
         approved_by, approved_by_name, approved_at, created_at)
      SELECT m.id, m.client_name, m.client_mobile, m.company, m.meeting_date, m.meeting_time, m.note,
             m.sales_rep_id, COALESCE(s.name, ''), m.created_by, COALESCE(c.name, ''),
             m.decided_by, COALESCE(d.name, ''), COALESCE(m.decided_at, m.created_at), m.created_at
        FROM meetings m
        LEFT JOIN users s ON s.id = m.sales_rep_id
        LEFT JOIN users c ON c.id = m.created_by
        LEFT JOIN users d ON d.id = m.decided_by
       WHERE m.status IN ('accepted', 'done')
    `);
  }
  return stmtBackfill;
}

/* ---------- تسجيل عميل متقبول ----------
   بتتنادى جوه عملية القبول نفسها، فلو القبول فشل مفيش صف بيتكتب. */
function recordApproval(meeting, actor) {
  try {
    insertStmt().run(
      Number(meeting.id),
      String(meeting.client_name || ''),
      String(meeting.client_mobile || ''),
      String(meeting.company || ''),
      String(meeting.meeting_date || ''),
      String(meeting.meeting_time || ''),
      String(meeting.note || ''),
      meeting.sales_rep_id ? Number(meeting.sales_rep_id) : null,
      String(meeting.sales_rep_name || ''),
      meeting.created_by ? Number(meeting.created_by) : null,
      String(meeting.creator_name || ''),
      actor ? actor.id : null,
      actor ? String(actor.name || '') : '',
      now(),
      now()
    );
  } catch (err) {
    // الشيت عمره ما يكسر عملية القبول
    console.error('[الشيت] فشل تسجيل عميل متقبول:', err.message);
  }
}

// ترقية القاعدة القديمة: بنملأ الشيت بالميتنجات اللي اتقبلت قبل كده
function backfill() {
  try {
    return backfillStmt().run().changes;
  } catch (err) {
    console.error('[الشيت] فشل تجهيز القديم:', err.message);
    return 0;
  }
}

/* ---------- قراءة ---------- */

// مين يشوف إيه: التيلي سيلز اللي سجّل، السيلز المسؤول، والأدمن الكل
function scopeSql(user) {
  if (user.role === 'admin') return { sql: '', params: [] };
  if (user.role === 'sales') return { sql: ' AND a.sales_rep_id = ?', params: [user.id] };
  return { sql: ' AND a.created_by = ?', params: [user.id] };
}

function buildWhere(user, filters) {
  const where = ["m.status IN ('accepted', 'done')"];
  const params = [];

  const scope = scopeSql(user);
  if (scope.sql) { where.push(scope.sql.replace(' AND ', '')); params.push.apply(params, scope.params); }

  if (filters.month && filters.month !== 'all') {
    where.push("substr(a.meeting_date, 1, 7) = ?");
    params.push(filters.month);
  }
  const q = String(filters.q || '').trim();
  if (q) {
    where.push('(a.client_name LIKE ? OR a.company LIKE ? OR a.client_mobile LIKE ?)');
    const like = '%' + q + '%';
    params.push(like, like, like);
  }
  return { sql: ' WHERE ' + where.join(' AND '), params };
}

const SELECT_SHEET = `
  SELECT a.*,
         m.status        AS status,
         m.brief         AS sales_brief,
         m.brief_at      AS sales_brief_at,
         m.tel_brief     AS tel_brief,
         m.tel_brief_at  AS tel_brief_at,
         m.followup_status AS followup,
         (SELECT COUNT(*) FROM meeting_files f WHERE f.meeting_id = m.id) AS files_count,
         (SELECT MAX(h.created_at) FROM meeting_history h
           WHERE h.meeting_id = m.id AND h.action = 'edit') AS edited_at
    FROM approved_clients a
    JOIN meetings m ON m.id = a.meeting_id
`;

function toApi(row) {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    date: row.meeting_date,
    time: row.meeting_time,
    client: row.client_name,
    phone: row.client_mobile,
    company: row.company,
    note: row.note,
    salesRep: row.sales_rep_name,
    loggedBy: row.created_by_name,
    approvedBy: row.approved_by_name,
    approvedAt: row.approved_at,
    status: row.status,
    brief: { sales: row.sales_brief || '', telesales: row.tel_brief || '' },
    briefAt: row.sales_brief_at || row.tel_brief_at || null,
    followup: row.followup || 'new',
    files: row.files_count || 0,
    edited: !!row.edited_at
  };
}

// قايمة الشيت مع فلاتر + ترقيم
function list(user, filters) {
  const f = filters || {};
  const where = buildWhere(user, f);
  const pageSize = Math.min(Math.max(Number(f.pageSize) || 20, 5), 100);
  const page = Math.max(Number(f.page) || 1, 1);

  const total = db.prepare('SELECT COUNT(*) AS n FROM approved_clients a JOIN meetings m ON m.id = a.meeting_id' + where.sql)
    .get(...where.params).n;

  const rows = db.prepare(
    SELECT_SHEET + where.sql + ' ORDER BY a.approved_at DESC, a.id DESC LIMIT ? OFFSET ?'
  ).all(...where.params, pageSize, (page - 1) * pageSize);

  // الشهور اللي فيها عملاء متقبلين (للفلتر)
  const scope = scopeSql(user);
  const months = db.prepare(
    'SELECT substr(a.meeting_date, 1, 7) AS m, COUNT(*) AS n FROM approved_clients a JOIN meetings m ON m.id = a.meeting_id'
    + " WHERE m.status IN ('accepted','done')" + scope.sql
    + ' GROUP BY 1 ORDER BY 1 DESC'
  ).all(...scope.params);

  // إجمالي كل الشيت (من غير فلتر) — الرقم اللي في العنوان
  const allTotal = db.prepare(
    'SELECT COUNT(*) AS n FROM approved_clients a JOIN meetings m ON m.id = a.meeting_id'
    + " WHERE m.status IN ('accepted','done')" + scope.sql
  ).get(...scope.params).n;

  return {
    items: rows.map(toApi),
    total: total,
    allTotal: allTotal,
    page: page,
    pages: Math.max(Math.ceil(total / pageSize), 1),
    pageSize: pageSize,
    months: months.map(r => ({ month: r.m, count: r.n }))
  };
}

// كل صفوف الشيت للتصدير (من غير ترقيم)
function allRows(user, filters) {
  const where = buildWhere(user, filters || {});
  return db.prepare(SELECT_SHEET + where.sql + ' ORDER BY a.approved_at DESC, a.id DESC')
    .all(...where.params).map(toApi);
}

module.exports = { recordApproval, backfill, list, allRows };
