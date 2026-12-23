/* =========================================================
   الجلسات: توكن عشوائي بيتحفظ في قاعدة البيانات،
   والكوكي بتطلع موقّعة (signed) عشان محدش يقدر يزوّرها
   ========================================================= */
const crypto = require('crypto');
const db = require('../db');
const config = require('../config');

const COOKIE_NAME = 'iconic_session';
const DAY_MS = 24 * 60 * 60 * 1000;

const stmtInsert = db.prepare(
  'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
);
const stmtFind = db.prepare(`
  SELECT s.token, s.expires_at, u.id AS user_id, u.name, u.email, u.mobile, u.role,
         u.status, u.is_active, u.is_roster, u.first_name, u.last_name, u.profile_done, u.photo
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.token = ?
`);
const stmtDelete = db.prepare('DELETE FROM sessions WHERE token = ?');
const stmtPurge = db.prepare('DELETE FROM sessions WHERE expires_at < ?');

// بنفتح جلسة جديدة ونحط التوكن في كوكي موقّعة
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + config.sessionDays * DAY_MS);

  // تنضيف الجلسات القديمة كل ما حد يدخل
  stmtPurge.run(now.toISOString());
  stmtInsert.run(token, userId, now.toISOString(), expires.toISOString());

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,                                   // الجافاسكريبت مش بتشوفها
    signed: true,                                     // موقّعة بالسر
    sameSite: 'lax',
    secure: config.cookieSecure,                      // HTTPS بس لو مفعّلة
    maxAge: config.sessionDays * DAY_MS,
    path: '/'
  });
}

// ميدلوير: بتقرا الكوكي ولو فيها جلسة سارية بتحط المستخدم في req.user
function attachUser(req, res, next) {
  const token = req.signedCookies ? req.signedCookies[COOKIE_NAME] : null;
  if (!token) return next();

  const row = stmtFind.get(token);
  const expired = row && new Date(row.expires_at).getTime() <= Date.now();

  // ملاحظة: الحساب اللي لسه مستني موافقة بيفضل معاه جلسة،
  // عشان نقدر نقوله «حسابك في انتظار الموافقة» بدل ما نرجّعه لشاشة الدخول.
  if (!row || expired) {
    if (row) stmtDelete.run(token);
    res.clearCookie(COOKIE_NAME, { path: '/' });
    return next();
  }

  req.user = {
    id: row.user_id,
    name: row.name,
    email: row.email,
    mobile: row.mobile,
    role: row.role,
    status: row.status,
    isRoster: !!row.is_roster,
    isActive: !!row.is_active,
    firstName: row.first_name || null,
    lastName: row.last_name || null,
    profileDone: !!row.profile_done,     // خلّص شاشة الاسم والدور؟
    photo: row.photo ? '/api/users/' + row.user_id + '/photo' : null
  };
  req.sessionToken = token;
  next();
}

// تسجيل الخروج: بنمسح الجلسة من الداتابيز والكوكي
function endSession(req, res) {
  if (req.sessionToken) stmtDelete.run(req.sessionToken);
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

module.exports = { COOKIE_NAME, startSession, attachUser, endSession };
