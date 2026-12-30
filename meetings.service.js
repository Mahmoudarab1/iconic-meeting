/* =========================================================
   الميتنجات: الإنشاء، القرارات، الإلغاء، السجل، إحصائيات الفريق
   كل تغيير في الحالة بيتسجل في جدول meeting_history جوه transaction
   ========================================================= */
const db = require('../db');
const files = require('./files.service');
const notifications = require('./notifications.service');
const sheet = require('./sheet.service');
const { HttpError } = require('../utils/http');
const { saudiMobile, digits } = require('../utils/validate');

const now = () => new Date().toISOString();

// استعلام أساسي: الميتنج + اسم اللي سجّله + اسم اللي قرر + اسم اللي قبله + السيلز المسؤول
const SELECT_BASE = `
  SELECT m.*,
         c.name AS creator_name, c.role AS creator_role,
         d.name AS decider_name, d.role AS decider_role,
         a.name AS accepter_name,
         s.name AS sales_rep_name,
         fb.name AS followup_by_name,
         b.name AS brief_by_name,
         tb.name AS tel_brief_by_name,
         c.photo AS creator_photo,
         s.photo AS sales_photo,
         (SELECT MAX(h.created_at) FROM meeting_history h
           WHERE h.meeting_id = m.id AND h.action = 'edit') AS edited_at,
         (SELECT h.actor_name FROM meeting_history h
           WHERE h.meeting_id = m.id AND h.action = 'edit'
           ORDER BY h.id DESC LIMIT 1) AS edited_by_name,
         (SELECT COUNT(*) FROM meeting_history h
           WHERE h.meeting_id = m.id AND h.action = 'edit') AS edits_count
  FROM meetings m
  JOIN users c      ON c.id = m.created_by
  LEFT JOIN users d ON d.id = m.decided_by
  LEFT JOIN users a ON a.id = m.accepted_by
  LEFT JOIN users s ON s.id = m.sales_rep_id
  LEFT JOIN users fb ON fb.id = m.followup_by
  LEFT JOIN users b ON b.id = m.brief_by
  LEFT JOIN users tb ON tb.id = m.tel_brief_by
`;

// تحويل صف قاعدة البيانات للشكل اللي الواجهة بتستخدمه
function toApi(row) {
  if (!row) return null;
  return {
    id: row.id,
    company: row.company,
    client: row.client_name,
    phone: row.client_mobile,
    date: row.meeting_date,
    time: row.meeting_time,
    note: row.note,
    status: row.status,
    salesRep: row.sales_rep_id && row.sales_rep_name
      ? {
        id: row.sales_rep_id, name: row.sales_rep_name,
        photo: row.sales_photo ? '/api/users/' + row.sales_rep_id + '/photo' : null
      }
      : null,
    createdBy: {
      id: row.created_by, name: row.creator_name, role: row.creator_role,
      photo: row.creator_photo ? '/api/users/' + row.created_by + '/photo' : null
    },
    createdAt: row.created_at,
    acceptedBy: row.accepted_by ? { id: row.accepted_by, name: row.accepter_name } : null,
    acceptedAt: row.accepted_at,
    decidedBy: row.decided_by
      ? { id: row.decided_by, name: row.decider_name, role: row.decider_role }
      : null,
    decidedAt: row.decided_at,
    // البريفين: بريف السيلز + بريف التيلي سيلز (كل واحد بيكتب بتاعه)
    briefs: {
      sales: {
        text: row.brief || '',
        at: row.brief_at || null,
        by: row.brief_by ? { id: row.brief_by, name: row.brief_by_name || '' } : null
      },
      telesales: {
        text: row.tel_brief || '',
        at: row.tel_brief_at || null,
        by: row.tel_brief_by ? { id: row.tel_brief_by, name: row.tel_brief_by_name || '' } : null
      }
    },
    // آخر تعديل على الميتنج (لو اتعمل) — بيتعرض على الكارت في سطر هادي
    edited: row.edited_at
      ? { at: row.edited_at, by: row.edited_by_name || '', count: row.edits_count || 1 }
      : null,
    // حالة متابعة العميل (بتتغير من تبويب «العملاء»)
    followup: {
      status: row.followup_status || 'new',
      at: row.followup_at || null,
      by: row.followup_by ? { id: row.followup_by, name: row.followup_by_name || '' } : null
    },
    files: [],                                     // بتمتلي بعد كده من files.attachTo
    rejectReason: row.reject_chip || row.reject_text
      ? { chip: row.reject_chip, text: row.reject_text }
      : null
  };
}

// تسجيل التغيير في سجل التغييرات
// بنجهّزه أول مرة بس (مش وقت التحميل) عشان أي تعديل على الجدول مايكسرش الإقلاع
let stmtHistoryStmt = null;
function historyStmt() {
  if (!stmtHistoryStmt) {
    stmtHistoryStmt = db.prepare(`
      INSERT INTO meeting_history
        (meeting_id, from_status, to_status, action, reason_chip, reason_text, actor_id, actor_name, actor_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }
  return stmtHistoryStmt;
}

function addHistory(meetingId, from, to, action, actor, reason) {
  // بنرجّع رقم سطر السجل: ده «رقم الحدث» اللي الإشعارات بتستخدمه في منع التكرار
  const info = historyStmt().run(
    meetingId, from, to, action,
    (reason && reason.chip) || '',
    (reason && reason.text) || '',
    actor.id, actor.name, actor.role, now()
  );
  return info.lastInsertRowid;   // رقم الحدث (مش كائن النتيجة)
}

/* ---------- قراءة ---------- */

// الميتنجات اللي المستخدم مسموح له يشوفها
/* ---------- مين يشوف إيه ----------
   الأدمن: كل الميتنجات.
   التيلي سيلز: اللي سجّله هو بس.
   السيلز: اللي مرفوع باسمه هو بس، + الميتنجات اللي لسه من غير سيلز
   (بتظهر لكل السيلز عشان حد يقبلها، وأول ما يقبلها بتتحول باسمه). */
function visibilitySql(user) {
  if (user.role === 'admin') return { sql: '', params: [] };
  if (user.role === 'sales') return { sql: ' WHERE (m.sales_rep_id = ? OR m.sales_rep_id IS NULL)', params: [user.id] };
  return { sql: ' WHERE m.created_by = ?', params: [user.id] };
}

// هل الميتنج ده بتاع المستخدم ده؟
function canSee(user, row) {
  if (!user || !row) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'sales') return row.sales_rep_id === user.id || row.sales_rep_id === null;
  return row.created_by === user.id;
}

function listFor(user) {
  const v = visibilitySql(user);
  const rows = db.prepare(SELECT_BASE + v.sql + ' ORDER BY m.meeting_date DESC, m.meeting_time DESC').all(...v.params);
  return files.attachTo(rows.map(toApi));            // نربط ملفات PDF بكل ميتنج
}

function getById(user, id) {
  const row = db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');
  if (!canSee(user, row)) throw new HttpError(403, 'الميتنج ده مش بتاعك');
  const history = db.prepare(`
    SELECT from_status, to_status, action, reason_chip, reason_text, actor_name, actor_role, created_at
    FROM meeting_history WHERE meeting_id = ? ORDER BY id ASC
  `).all(id);
  return { meeting: files.attachTo([toApi(row)])[0], history };
}

/* ---------- إنشاء ---------- */

const createMeeting = db.transaction((user, data) => {
  const ts = now();
  const salesRepId = checkSalesRep(data.salesRepId);
  const info = db.prepare(`
    INSERT INTO meetings
      (org_id, client_name, client_mobile, company, meeting_date, meeting_time, note,
       status, created_by, sales_rep_id, created_at, updated_at)
    VALUES (1, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?)
  `).run(
    data.client, data.phone, data.company, data.date, data.time, data.note,
    user.id, salesRepId, ts, ts
  );

  const eventId = addHistory(info.lastInsertRowid, null, 'new', 'create', user, null);

  // إشعار السيلز المسؤول (أو كل السيلز لو الميتنج لسه من غير سيلز)
  notifications.onCreated(
    { id: info.lastInsertRowid, created_by: user.id, sales_rep_id: salesRepId,
      client_name: data.client, company: data.company },
    user, eventId
  );

  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(info.lastInsertRowid));
});

function create(user, data) {
  return createMeeting(user, data);
}

/* ---------- تعديل الميتنج ----------
   اللي سجّله (أو الأدمن) يقدر يعدّل بياناته في أي وقت — حتى بعد ما الميتنج
   يتقبل أو يخلص أو يتلغي. كل تعديل بيتسجل في meeting_history باسم صاحبه ووقته،
   فمفيش حد يقدر يغيّر ميتنج من غير أثر. */
function updateMeeting(user, id, data) {
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');

  // الملكية: الأدمن يعدّل أي ميتنج، وغيره يعدّل اللي سجّله هو بس.
  // مفيش قفل بالحالة — التيلي سيلز يعدّل في أي وقت (والتعديل بيتسجل في السجل).
  if (user.role !== 'admin' && row.created_by !== user.id) {
    throw new HttpError(403, 'الميتنج ده مش بتاعك');
  }

  const ts = now();
  db.prepare(`
    UPDATE meetings
       SET client_name = ?, client_mobile = ?, company = ?, meeting_date = ?, meeting_time = ?,
           note = ?, sales_rep_id = ?, updated_at = ?
     WHERE id = ?
  `).run(data.client, data.phone, data.company, data.date, data.time, data.note,
    checkSalesRep(data.salesRepId), ts, id);

  const eventId = addHistory(id, row.status, row.status, 'edit', user, null);

  // لو الميتنج اتقبل خلاص، السيلز المسؤول لازم يعرف إن بياناته اتغيرت
  if (row.status === 'accepted' || row.status === 'done') {
    const after = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
    notifications.onEdited(after, user, eventId);
  }

  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id));
}

/* ---------- بريف العميل ----------
   السيلز المسؤول (أو الأدمن) بيكتب اللي حصل في الاجتماع + النتيجة.
   ده اللي بيوضح «طلع إيه من الميتنج». */
function saveBrief(user, id, text, kind) {
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');

  // البريف بيتكتب بعد ما الميتنج يتقبل (يعني بعد ما السيلز دخل الاجتماع)
  if (row.status !== 'accepted' && row.status !== 'done') {
    throw new HttpError(422, 'البريف بيتكتب بعد ما تقبل الميتنج وتدخله');
  }

  const which = kind === 'telesales' ? 'telesales' : 'sales';
  const brief = String(text || '').trim();
  if (brief.length > 2000) throw new HttpError(422, 'البريف طويل أوي (٢٠٠٠ حرف كحد أقصى)');

  const ts = now();

  if (which === 'sales') {
    // بريف السيلز: السيلز المسؤول عن الميتنج أو الأدمن
    const isOwnerRep = user.role === 'sales' && row.sales_rep_id === user.id;
    if (user.role !== 'admin' && !isOwnerRep) {
      throw new HttpError(403, 'بريف السيلز بيكتبه السيلز المسؤول عن الميتنج أو الأدمن');
    }
    db.prepare('UPDATE meetings SET brief = ?, brief_at = ?, brief_by = ?, updated_at = ? WHERE id = ?')
      .run(brief, ts, user.id, ts, id);
  } else {
    // بريف التيلي سيلز: اللي سجّل الميتنج أو الأدمن
    if (user.role !== 'admin' && row.created_by !== user.id) {
      throw new HttpError(403, 'بريف التيلي سيلز بيكتبه اللي سجّل الميتنج أو الأدمن');
    }
    db.prepare('UPDATE meetings SET tel_brief = ?, tel_brief_at = ?, tel_brief_by = ?, updated_at = ? WHERE id = ?')
      .run(brief, ts, user.id, ts, id);
  }

  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id));
}

/* ---------- السيلز المسؤول (اللي هيدخل الميتنج) ---------- */

// السيلز المسؤول: لازم مستخدم نشط ودوره «سيلز» ومش مرفوض.
// مش شرط يكون سجّل دخول بجوجل — الاسم في قائمة الفريق المتوقع كفاية،
// لأن التيلي سيلز بيسجّل «مين هيدخل الميتنج»، مش بيدّي صلاحية دخول.
function checkSalesRep(id) {
  if (id === null || id === undefined || id === '') return null;

  const row = db.prepare('SELECT id, role, status, is_active FROM users WHERE id = ?').get(Number(id));
  if (!row || row.role !== 'sales' || row.status === 'rejected' || !row.is_active) {
    throw new HttpError(422, 'اختار سيلز من القائمة');
  }
  return row.id;
}

// السيلز المتاحين للاختيار في فورم الميتنج:
// كل السيلز النشطين، حتى اللي لسه مسجّلش دخول (invited/pending)،
// ومابنستبعدش غير المرفوضين والموقوفين.
function salesReps() {
  return db.prepare(`
    SELECT id, name FROM users
     WHERE role = 'sales' AND is_active = 1 AND status <> 'rejected'
     ORDER BY name ASC
  `).all().map(r => ({ id: r.id, name: r.name }));
}

// الأدمن بيصحّح السيلز المسؤول بعد ما الميتنج اتسجل
const setSalesRep = db.transaction((user, id, salesRepId) => {
  if (user.role !== 'admin') throw new HttpError(403, 'تغيير السيلز متاح للأدمن بس');

  const row = db.prepare('SELECT id FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');

  db.prepare('UPDATE meetings SET sales_rep_id = ?, updated_at = ? WHERE id = ?')
    .run(checkSalesRep(salesRepId), now(), id);

  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id));
});

/* ---------- القرارات ---------- */

// قبول: من «جديد» بس، وبواسطة السيلز
const acceptMeeting = db.transaction((user, id) => {
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');
  if (row.status !== 'new') throw new HttpError(409, 'الميتنج ده اتقرر خلاص، مش ممكن تقبله');

  const ts = now();
  const changed = db.prepare(`
    UPDATE meetings
       SET status = 'accepted', decided_by = ?, decided_at = ?, accepted_by = ?, accepted_at = ?,
           sales_rep_id = COALESCE(sales_rep_id, ?), updated_at = ?
     WHERE id = ? AND status = 'new'
  `).run(user.id, ts, user.id, ts, user.id, ts, id);

  if (changed.changes !== 1) throw new HttpError(409, 'الميتنج اتغير من حد تاني، حدّث الصفحة وجرّب تاني');
  const eventId = addHistory(id, 'new', 'accepted', 'accept', user, null);
  const after = db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id);

  // الشيت: أول ما الميتنج يتقبل، بنحفظ صف ببيانات العميل اللي اتقبلت
  sheet.recordApproval(after, user);

  notifications.onDecision(after, user, eventId, 'accepted', null);
  return toApi(after);
});

// رفض: من «جديد» بس، ولازم سبب
const rejectMeeting = db.transaction((user, id, reason) => {
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');
  if (row.status !== 'new') throw new HttpError(409, 'الميتنج ده اتقرر خلاص، مش ممكن ترفضه');

  const ts = now();
  const changed = db.prepare(`
    UPDATE meetings
       SET status = 'rejected', decided_by = ?, decided_at = ?,
           reject_chip = ?, reject_text = ?, updated_at = ?
     WHERE id = ? AND status = 'new'
  `).run(user.id, ts, reason.chip, reason.text, ts, id);

  if (changed.changes !== 1) throw new HttpError(409, 'الميتنج اتغير من حد تاني، حدّث الصفحة وجرّب تاني');
  const eventId = addHistory(id, 'new', 'rejected', 'reject', user, reason);
  notifications.onDecision(db.prepare('SELECT * FROM meetings WHERE id = ?').get(id), user, eventId, 'rejected', reason);
  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id));
});

// تم التنفيذ: من «مقبول» بس
const markDone = db.transaction((user, id) => {
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');
  if (row.status !== 'accepted') throw new HttpError(409, 'الميتنج لازم يكون مقبول الأول');

  const ts = now();
  const changed = db.prepare(`
    UPDATE meetings SET status = 'done', decided_by = ?, decided_at = ?, updated_at = ?
     WHERE id = ? AND status = 'accepted'
  `).run(user.id, ts, ts, id);

  if (changed.changes !== 1) throw new HttpError(409, 'الميتنج اتغير من حد تاني، حدّث الصفحة وجرّب تاني');
  const eventId = addHistory(id, 'accepted', 'done', 'done', user, null);
  notifications.onStatus(db.prepare('SELECT * FROM meetings WHERE id = ?').get(id), user, eventId, 'done');
  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id));
});

// إلغاء: التيلي سيلز بيلغي ميتنجه طالما لسه ماتقررش (جديد)، والأدمن بيلغي أي ميتنج
const cancelMeeting = db.transaction((user, id) => {
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');

  if (user.role !== 'admin') {
    if (row.created_by !== user.id) throw new HttpError(403, 'تقدر تلغي ميتنجاتك انت بس');
    if (row.status !== 'new') throw new HttpError(409, 'مينفعش تلغي ميتنج اتقرر خلاص');
  } else if (row.status === 'cancelled') {
    throw new HttpError(409, 'الميتنج ده ملغي خلاص');
  }

  const ts = now();
  db.prepare(`
    UPDATE meetings SET status = 'cancelled', decided_by = ?, decided_at = ?, updated_at = ?
     WHERE id = ?
  `).run(user.id, ts, ts, id);

  const eventId = addHistory(id, row.status, 'cancelled', 'cancel', user, null);
  notifications.onStatus(db.prepare('SELECT * FROM meetings WHERE id = ?').get(id), user, eventId, 'cancelled');
  return toApi(db.prepare(SELECT_BASE + ' WHERE m.id = ?').get(id));
});

// حذف ميتنج: الأدمن بس (الباقي بيترفض من الصلاحيات، وده تأكيد تاني جوه الخدمة)
const deleteMeeting = db.transaction((user, id) => {
  if (user.role !== 'admin') throw new HttpError(403, 'مفيش حد غير الأدمن يقدر يحذف ميتنج');

  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'الميتنج مش موجود');

  // سجل التغييرات بيتشال مع الميتنج (ON DELETE CASCADE)
  db.prepare('DELETE FROM meetings WHERE id = ?').run(id);
  return { ok: true, id: Number(id), client: row.client_name };
});

/* ---------- السجل مع الفلاتر والترقيم ---------- */

const STATUSES = ['new', 'accepted', 'rejected', 'done', 'cancelled'];

function buildLogWhere(user, filters) {
  const where = [];
  const params = [];

  // كل واحد بيشوف ميتنجاته هو: التيلي اللي سجّلها، والسيلز اللي مرفوعة باسمه، والأدمن الكل
  if (user.role === 'telesales') {
    where.push('m.created_by = ?');
    params.push(user.id);
  } else if (user.role === 'sales') {
    where.push('(m.sales_rep_id = ? OR m.sales_rep_id IS NULL)');
    params.push(user.id);
  }
  if (filters.status && filters.status !== 'all') {
    if (!STATUSES.includes(filters.status)) throw new HttpError(422, 'فلتر الحالة غير صحيح');
    where.push('m.status = ?');
    params.push(filters.status);
  }
  if (filters.month && filters.month !== 'all') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month)) throw new HttpError(422, 'فلتر الشهر غير صحيح');
    where.push("substr(m.meeting_date, 1, 7) = ?");
    params.push(filters.month);
  }
  if (filters.member && filters.member !== 'all') {
    const memberId = Number(filters.member);
    if (!Number.isInteger(memberId) || memberId <= 0) throw new HttpError(422, 'فلتر عضو الفريق غير صحيح');
    where.push('m.created_by = ?');
    params.push(memberId);
  }
  if (filters.q) {
    const like = '%' + filters.q + '%';
    const phoneLikes = [like];
    const qDigits = digits(filters.q);

    // لو اللي مكتوب في البحث رقم: بندور كمان بالشكل الموحّد (9665xxxxxxxx)
    // وكمان من غير الصفر اللي قدام، عشان 0512... يلاقي 966512...
    if (qDigits.length >= 3) {
      const asSaudi = saudiMobile(filters.q);
      if (asSaudi) phoneLikes.push('%' + asSaudi + '%');
      if (qDigits.startsWith('0')) phoneLikes.push('%' + qDigits.slice(1) + '%');
    }

    where.push('(m.client_name LIKE ? OR m.company LIKE ? OR '
      + phoneLikes.map(() => 'm.client_mobile LIKE ?').join(' OR ') + ')');
    params.push(like, like, ...phoneLikes);
  }
  return { sql: where.length ? ' WHERE ' + where.join(' AND ') : '', params };
}

function logQuery(user, filters) {
  const page = Math.max(1, Number(filters.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(filters.pageSize) || 10));
  const { sql, params } = buildLogWhere(user, filters);

  const total = db.prepare('SELECT COUNT(*) AS n FROM meetings m' + sql).get(...params).n;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);

  const rows = db.prepare(
    SELECT_BASE + sql + ' ORDER BY m.meeting_date DESC, m.meeting_time DESC, m.id DESC LIMIT ? OFFSET ?'
  ).all(...params, pageSize, (safePage - 1) * pageSize);

  // عدادات الحالات (على نفس نطاق المستخدم، من غير فلتر الحالة نفسه)
  const scope = user.role === 'telesales' ? ' WHERE created_by = ?' : '';
  const scopeParams = user.role === 'telesales' ? [user.id] : [];
  const counts = { all: db.prepare('SELECT COUNT(*) AS n FROM meetings' + scope).get(...scopeParams).n };
  STATUSES.forEach(s => {
    counts[s] = db.prepare('SELECT COUNT(*) AS n FROM meetings' + scope + (scope ? ' AND' : ' WHERE') + ' status = ?')
      .get(...scopeParams, s).n;
  });

  // الشهور المتاحة في الفلتر
  const months = db.prepare(
    'SELECT DISTINCT substr(meeting_date, 1, 7) AS m FROM meetings' + scope + ' ORDER BY m DESC'
  ).all(...scopeParams).map(r => r.m);

  return {
    items: rows.map(toApi),
    total,
    page: safePage,
    pages,
    pageSize,
    counts,
    months
  };
}

// نفس فلتر السجل بس من غير ترقيم — للتصدير CSV
function logAll(user, filters) {
  const { sql, params } = buildLogWhere(user, filters);
  return db.prepare(
    SELECT_BASE + sql + ' ORDER BY m.meeting_date DESC, m.meeting_time DESC, m.id DESC'
  ).all(...params).map(toApi);
}

/* ---------- إحصائيات الفريق ---------- */

function teamStats(user) {
  // الأدمن بيشوف الفريق كله، وغيره بيشوف أرقامه هو بس (مفيش تسريب لأرقام حد تاني)
  const only = user && user.role !== 'admin' ? ' AND u.id = ' + Number(user.id) : '';

  const rows = db.prepare(`
    SELECT u.id, u.name, u.role, u.is_active,
      (SELECT COUNT(*) FROM meetings m WHERE m.created_by = u.id) AS logged,
      (SELECT COUNT(*) FROM meetings m WHERE m.decided_by = u.id) AS decided,
      (SELECT COUNT(*) FROM meetings m WHERE m.decided_by = u.id AND m.status = 'done') AS done,
      (SELECT COUNT(*) FROM meetings m WHERE m.accepted_by = u.id) AS taken
    FROM users u
    WHERE u.status = 'approved'${only}
    ORDER BY (logged + decided) DESC, u.name ASC
  `).all();

  return rows.map(r => ({
    id: r.id,
    name: r.name,
    role: r.role,
    isActive: !!r.is_active,
    logged: r.logged,
    decided: r.decided,
    done: r.done,
    taken: r.taken
  }));
}

module.exports = {
  STATUSES,
  toApi,
  listFor,
  getById,
  create,
  salesReps,
  setSalesRep,
  acceptMeeting,
  rejectMeeting,
  markDone,
  cancelMeeting,
  deleteMeeting,
  saveBrief,
  updateMeeting,
  canSee,
  logQuery,
  logAll,
  teamStats
};
