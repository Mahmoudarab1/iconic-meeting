/* =========================================================
   المستخدمين: الدخول بجوجل، طلبات الانضمام، الموافقة، الأدوار
   ========================================================= */
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/http');

// شكل المستخدم اللي بيطلع للواجهة
function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    mobile: row.mobile,
    role: row.role,
    status: row.status,
    isRoster: !!row.is_roster,
    firstName: row.first_name || null,
    lastName: row.last_name || null,
    profileDone: !!row.profile_done,          // خلّص شاشة الاسم الإنجليزي والدور؟
    photo: row.photo ? '/api/users/' + row.id + '/photo' : null,   // لينك الصورة (لو موجودة)
    prevRole: row.prev_role || null,
    theme: row.theme === 'light' ? 'light' : 'dark',  // وضع الشكل (افتراضي غامق)
    isActive: !!row.is_active,
    createdAt: row.created_at,
    decidedAt: row.decided_at
  };
}

const stmtByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
const stmtById = db.prepare('SELECT * FROM users WHERE id = ?');
const stmtAll = db.prepare(`
  SELECT u.*,
    (SELECT COUNT(*) FROM meetings m WHERE m.created_by = u.id)  AS cnt_logged,
    (SELECT COUNT(*) FROM meetings m WHERE m.accepted_by = u.id) AS cnt_taken
  FROM users u
  WHERE u.is_roster = 0
  ORDER BY CASE u.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, u.name ASC
`);
const stmtApproved = db.prepare("SELECT * FROM users WHERE status = 'approved' AND is_active = 1 ORDER BY role ASC, name ASC");
const stmtRoster = db.prepare("SELECT * FROM users WHERE is_roster = 1 ORDER BY role ASC, id ASC");
const stmtInvited = db.prepare("SELECT * FROM users WHERE is_roster = 1 AND status = 'invited'");

function findByEmail(email) {
  if (!email) return null;
  return stmtByEmail.get(String(email).toLowerCase()) || null;
}

function findById(id) {
  return stmtById.get(id) || null;
}

function listUsers() {
  // مع كل مستخدم: دخل كام ميتنج (تيلي) وأخد كام ميتنج (سيلز)
  return stmtAll.all().map(row => {
    const u = toPublic(row);
    u.logged = row.cnt_logged || 0;
    u.taken = row.cnt_taken || 0;
    return u;
  });
}

// الناس اللي مسموح لها تظهر في الفريق وفي فلاتر السجل
function listApproved() {
  return stmtApproved.all().map(toPublic);
}

// قائمة الفريق المتوقع: أسماء لسه مسجّلتش دخول
function listRoster() {
  return stmtRoster.all().map(toPublic);
}

// تنضيف الاسم للمقارنة (الهمزات والتاء المربوطة والمسافات)
function normalizeName(value) {
  return String(value || '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// بندور على اسم في القائمة المتوقعة يطابق اسم حساب جوجل
function findInvitedByName(name) {
  const target = normalizeName(name);
  if (!target) return null;

  const words = target.split(' ');
  return stmtInvited.all().find(row => {
    const slot = normalizeName(row.name);
    return slot === target
      || words[0] === slot
      || target.startsWith(slot + ' ')
      || slot.startsWith(target + ' ');
  }) || null;
}

/* ---------- الدخول بجوجل ---------- */

// بيجيب الحساب لو موجود، أو بيعمل حساب جديد «بانتظار الموافقة».
// الأدمن الأساسي (اللي إيميله في .env) بيتفعّل تلقائيًا كأدمن.
/* ---------- إكمال البروفايل بعد أول دخول ----------
   الاسم إنجليزي على جزئين (أول + عائلة) والدور اللي هو بيختاره.
   بتتنفذ مرة واحدة بس في العمر، وبعدها profile_done = 1. */
function completeProfile(userId, data) {
  const row = stmtById.get(userId);
  if (!row) throw new HttpError(404, 'الحساب مش موجود');

  const now = new Date().toISOString();
  const fullName = data.firstName + ' ' + data.lastName;

  db.prepare(`
    UPDATE users
       SET first_name = ?, last_name = ?, name = ?, role = ?, profile_done = 1, updated_at = ?
     WHERE id = ?
  `).run(data.firstName, data.lastName, fullName, data.role, now, userId);

  return findById(userId);
}

/* ---------- صورة المستخدم ----------
   بنحفظ اسم الملف بس في الداتابيز، والملف نفسه في مجلد uploads. */
function setPhoto(id, filename) {
  const row = stmtById.get(id);
  if (!row) throw new HttpError(404, 'المستخدم مش موجود');
  db.prepare('UPDATE users SET photo = ?, updated_at = ? WHERE id = ?')
    .run(filename, new Date().toISOString(), id);
  return findById(id);
}

// حفظ وضع الشكل (فاتح/غامق) للمستخدم عشان يفضل معاه على أي جهاز
function setTheme(id, theme) {
  const value = theme === 'light' ? 'light' : 'dark';
  db.prepare('UPDATE users SET theme = ?, updated_at = ? WHERE id = ?')
    .run(value, new Date().toISOString(), id);
  return value;
}

// بيانات صورة المستخدم (اسم الملف) أو null
function photoFile(id) {
  const row = stmtById.get(id);
  if (!row || !row.photo) return null;
  return { name: row.photo, owner: row.name };
}

function findOrCreateFromGoogle(profile) {
  const email = String(profile.email || '').toLowerCase();
  if (!email) throw new HttpError(400, 'حساب جوجل مفيش فيه إيميل');

  const now = new Date().toISOString();
  const isAdmin = !!config.google.adminEmail && email === config.google.adminEmail;
  const row = findByEmail(email);

  // ١) الحساب موجود بالإيميل ده (دخل قبل كده)
  if (row) {
    if (isAdmin) {
      db.prepare(`
        UPDATE users
           SET google_sub = COALESCE(?, google_sub), role = 'admin',
               status = 'approved', is_active = 1, updated_at = ?
         WHERE id = ?
      `).run(profile.sub || null, now, row.id);
    } else {
      db.prepare('UPDATE users SET google_sub = COALESCE(?, google_sub), updated_at = ? WHERE id = ?')
        .run(profile.sub || null, now, row.id);
    }
    return findById(row.id);
  }

  // ٢) الأدمن الأساسي (إيميله في .env) بيتعمل مقبول على طول
  if (isAdmin) {
    const info = db.prepare(`
      INSERT INTO users (org_id, name, email, role, status, is_active, google_sub, decided_at, created_at, updated_at)
      VALUES (1, ?, ?, 'admin', 'approved', 1, ?, ?, ?, ?)
    `).run(profile.name || email.split('@')[0], email, profile.sub || null, now, now, now);
    return findById(info.lastInsertRowid);
  }

  // ٣) اسم في قائمة الفريق المتوقع يطابق اسمه؟ بنربط الحساب بالاسم ده (مستني موافقة)
  const slot = findInvitedByName(profile.name);
  if (slot) {
    db.prepare(`
      UPDATE users SET email = ?, google_sub = ?, status = 'pending', profile_done = 0, updated_at = ? WHERE id = ?
    `).run(email, profile.sub || null, now, slot.id);
    return findById(slot.id);
  }

  // ٤) حد جديد خالص: طلب انضمام
  const info = db.prepare(`
    INSERT INTO users (org_id, name, email, role, status, is_active, google_sub, created_at, updated_at)
    VALUES (1, ?, ?, 'telesales', 'pending', 1, ?, ?, ?)
  `).run(profile.name || email.split('@')[0], email, profile.sub || null, now, now);

  return findById(info.lastInsertRowid);
}

/* ---------- قرارات الأدمن ---------- */

// الموافقة على طلب انضمام.
// لو اتبعت rosterId: بنربط حساب جوجل بالاسم ده في القائمة المتوقعة،
// وبنجيب الدور من القائمة، وبننقل الجلسة المفتوحة للاسم الجديد.
const approve = db.transaction((id, adminId, rosterId) => {
  const row = findById(id);
  if (!row) throw new HttpError(404, 'المستخدم مش موجود');
  if (row.status === 'approved') throw new HttpError(409, 'المستخدم ده متوافق عليه خلاص');

  const now = new Date().toISOString();

  if (row.status === 'invited') throw new HttpError(409, 'الشخص ده لسه مسجّلش دخول بجوجل');

  // الصف نفسه اسم في القائمة المتوقعة (اتربط وقت الدخول) → موافقة عادية
  if (row.is_roster) {
    db.prepare(`
      UPDATE users SET status = 'approved', is_active = 1, decided_by = ?, decided_at = ?, updated_at = ?
       WHERE id = ?
    `).run(adminId, now, now, id);
    return toPublic(findById(id));
  }

  if (rosterId) {
    const slot = findById(rosterId);
    if (!slot) throw new HttpError(404, 'الاسم ده مش موجود في القائمة');
    if (slot.status !== 'invited' || slot.email) {
      throw new HttpError(409, 'الاسم ده مربوط بحساب تاني خلاص');
    }
    if (!row.email) throw new HttpError(422, 'الطلب ده مش مربوط بحساب جوجل');

    // ١) الجلسة اللي فاتحة بطلب الانضمام بتتنقل للاسم الجديد عشان يدخل على طول
    db.prepare('UPDATE sessions SET user_id = ? WHERE user_id = ?').run(slot.id, row.id);

    // ٢) بنشيل صف الطلب (الإيميل والمعرّف انتقلوا للاسم في القائمة)
    db.prepare('DELETE FROM users WHERE id = ?').run(row.id);

    // ٣) الاسم والدور من القائمة، والإيميل والمعرّف من حساب جوجل
    db.prepare(`
      UPDATE users
         SET email = ?, google_sub = COALESCE(?, google_sub), status = 'approved',
             is_active = 1, decided_by = ?, decided_at = ?, updated_at = ?
       WHERE id = ?
    `).run(row.email, row.google_sub, adminId, now, now, slot.id);

    return toPublic(findById(slot.id));
  }

  db.prepare(`
    UPDATE users SET status = 'approved', is_active = 1, decided_by = ?, decided_at = ?, updated_at = ?
     WHERE id = ?
  `).run(adminId, now, now, id);

  return toPublic(findById(id));
});

function reject(id, adminId) {
  const row = findById(id);
  if (!row) throw new HttpError(404, 'المستخدم مش موجود');
  if (row.role === 'admin') throw new HttpError(422, 'مينفعش ترفض حساب أدمن');

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users SET status = 'rejected', decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?
  `).run(adminId, now, now, id);

  return toPublic(findById(id));
}

// تعديل الاسم أو الدور أو تشغيل/إيقاف الحساب
function updateUser(id, changes, adminId) {
  const row = findById(id);
  if (!row) throw new HttpError(404, 'المستخدم مش موجود');

  const name = changes.name !== undefined ? changes.name : row.name;
  const role = changes.role !== undefined ? changes.role : row.role;
  const isActive = changes.isActive !== undefined ? (changes.isActive ? 1 : 0) : row.is_active;

  // الأدمن مينفعش يوقف نفسه أو يقلّل دوره (عشان ميقفلش النظام على نفسه)
  if (id === adminId && (isActive === 0 || role !== 'admin')) {
    throw new HttpError(422, 'مينفعش توقف حسابك انت أو تغيّر دورك');
  }
  if (role !== 'admin' && row.role === 'admin' && countAdmins() <= 1) {
    throw new HttpError(422, 'لازم يفضل أدمن واحد على الأقل في النظام');
  }

  // لما حد يترقّى أدمن، بنحفظ دوره القديم عشان لو رجعناه يرجع لدوره مش لأي دور.
  const prevRole = role === 'admin'
    ? (row.role === 'admin' ? row.prev_role : row.role)
    : null;
  const finalRole = role !== 'admin' && row.role === 'admin'
    ? (row.prev_role || 'sales')
    : role;

  const mobile = changes.mobile !== undefined ? changes.mobile : row.mobile;

  db.prepare('UPDATE users SET name = ?, mobile = ?, role = ?, prev_role = ?, is_active = ?, updated_at = ? WHERE id = ?')
    .run(name, mobile, finalRole, prevRole, isActive, new Date().toISOString(), id);

  return toPublic(findById(id));
}

// المستخدم بيغيّر اسمه هو (بدل اسم حساب جوجل)
function updateOwnName(id, name) {
  const row = findById(id);
  if (!row) throw new HttpError(404, 'الحساب مش موجود');
  db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?')
    .run(name, new Date().toISOString(), id);
  return toPublic(findById(id));
}

// فك ربط اسم في القائمة بحساب جوجل (لو اتربط غلط) — بيرجع «لم يسجّل بعد»
function releaseClaim(id) {
  const row = findById(id);
  if (!row) throw new HttpError(404, 'الاسم مش موجود');
  if (!row.is_roster) throw new HttpError(422, 'ده مش اسم في قائمة الفريق');
  if (!row.email) throw new HttpError(422, 'الاسم ده مش مربوط بحساب أصلاً');

  const now = new Date().toISOString();
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  db.prepare(`
    UPDATE users SET email = NULL, google_sub = NULL, status = 'invited',
           decided_by = NULL, decided_at = NULL, updated_at = ?
     WHERE id = ?
  `).run(now, id);

  return toPublic(findById(id));
}

// إضافة اسم جديد لقائمة الفريق المتوقع (من غير إيميل)
function addRoster(name, role) {
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO users (org_id, name, email, role, status, is_active, is_roster, created_at, updated_at)
    VALUES (1, ?, NULL, ?, 'invited', 1, 1, ?, ?)
  `).run(name, role, now, now);
  return toPublic(findById(info.lastInsertRowid));
}

// مسح اسم من القائمة المتوقعة (بس لو لسه مسجّلش دخول)
function removeRoster(id) {
  const row = findById(id);
  if (!row) throw new HttpError(404, 'الاسم مش موجود');
  if (row.status !== 'invited') {
    throw new HttpError(422, 'مينفعش تمسح حساب دخل النظام — تقدر توقفه بدل كده');
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
}

function countAdmins() {
  return db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'approved'").get().n;
}

// لسكربت promote.js: بيفعّل إيميل معيّن كأدمن من غير ما يدخل بجوجل
function promoteEmail(email, role) {
  const target = String(email).toLowerCase();
  const row = findByEmail(target);
  const now = new Date().toISOString();

  if (row) {
    db.prepare("UPDATE users SET role = ?, status = 'approved', is_active = 1, updated_at = ? WHERE id = ?")
      .run(role || 'admin', now, row.id);
    return toPublic(findById(row.id));
  }

  const info = db.prepare(`
    INSERT INTO users (org_id, name, email, role, status, is_active, created_at, updated_at)
    VALUES (1, ?, ?, ?, 'approved', 1, ?, ?)
  `).run(target.split('@')[0], target, role || 'admin', now, now);

  return toPublic(findById(info.lastInsertRowid));
}

module.exports = {
  toPublic,
  findByEmail,
  findById,
  listUsers,
  listApproved,
  listRoster,
  releaseClaim,
  addRoster,
  removeRoster,
  findOrCreateFromGoogle,
  completeProfile,
  setPhoto,
  photoFile,
  setTheme,
  approve,
  reject,
  updateUser,
  countAdmins,
  promoteEmail,
  updateOwnName
};
