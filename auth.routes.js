/* =========================================================
   مسارات الدخول: الدخول بجوجل + الخروج + مين اللي داخل
   ========================================================= */
const crypto = require('crypto');
const express = require('express');
const config = require('../config');
const google = require('../services/google.service');
const users = require('../services/users.service');
const validate = require('../utils/validate');
const { HttpError } = require('../utils/http');
const { wrap } = require('../utils/http');
const { startSession, endSession } = require('../middleware/session');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// كوكي مؤقتة بتحفظ الـ state بتاع OAuth (حماية من CSRF)
const STATE_COOKIE = 'iconic_oauth_state';

// GET /api/auth/google/start — بيودي المستخدم لصفحة جوجل
router.get('/google/start', (req, res) => {
  if (!config.google.clientId || !config.google.clientSecret) {
    return res.status(500).json({
      message: 'الدخول بجوجل مش متظبط لسه: لازم تحدد GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في ملف .env'
    });
  }

  const state = crypto.randomBytes(24).toString('hex');
  res.cookie(STATE_COOKIE, state, {
    httpOnly: true,
    signed: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 10 * 60 * 1000,   // صالحة ١٠ دقايق بس
    path: '/'
  });

  res.redirect(google.authUrl(state));
});

// GET /api/auth/google/callback — جوجل بترجع هنا بالكود
router.get('/google/callback', wrap(async (req, res) => {
  const { code, state, error } = req.query;
  const savedState = req.signedCookies ? req.signedCookies[STATE_COOKIE] : null;
  res.clearCookie(STATE_COOKIE, { path: '/' });

  // المستخدم رفض الموافقة على حساب جوجل
  if (error) {
    console.warn('[جوجل] المستخدم لغى الموافقة:', error);
    return res.redirect('/?auth=denied');
  }

  // الكود أو الـ state مش مطابقين
  if (!code || !state || !savedState || String(state) !== String(savedState)) {
    console.warn('[جوجل] state مش متطابق أو الكود ناقص');
    return res.redirect('/?auth=invalid');
  }

  let profile;
  try {
    const accessToken = await google.exchangeCode(String(code));
    profile = await google.fetchProfile(accessToken);
  } catch (err) {
    console.error('[جوجل] فشل الدخول:', err.message);
    return res.redirect('/?auth=failed');
  }

  // بنجيب الحساب أو بنعمله «بانتظار الموافقة»
  const user = users.findOrCreateFromGoogle(profile);
  startSession(res, user.id);

  res.redirect('/');
}));

// POST /api/auth/logout — الخروج
router.post('/logout', (req, res) => {
  endSession(req, res);
  res.json({ ok: true });
});

/* POST /api/auth/profile — إكمال البيانات بعد أول دخول
   (الاسم إنجليزي على جزئين + الدور). بيشتغل والحساب لسه pending. */
router.post('/profile', (req, res, next) => {
  try {
    if (!req.user) return next(new HttpError(401, 'لازم تسجل دخول الأول'));
    if (req.user.profileDone) return next(new HttpError(422, 'بياناتك مكتملة خلاص'));
    if (req.user.status === 'rejected') return next(new HttpError(403, 'طلب حسابك اترفض', { code: 'rejected' }));

    const data = validate.profile(req.body || {});
    const user = users.completeProfile(req.user.id, data);
    res.json({ user: users.toPublic(user) });
  } catch (err) { next(err); }
});

// POST /api/auth/theme — حفظ وضع الشكل (فاتح/غامق) للحساب
router.post('/theme', (req, res, next) => {
  try {
    if (!req.user) return next(new HttpError(401, 'لازم تسجل دخول الأول'));
    const theme = (req.body || {}).theme === 'light' ? 'light' : 'dark';
    users.setTheme(req.user.id, theme);
    res.json({ theme });
  } catch (err) { next(err); }
});

// GET /api/auth/me — مين اللي داخل دلوقتي وحالته إيه (لو مفيش جلسة بيرجع user = null)
/* PATCH /api/auth/name — تغيير الاسم اللي بيظهر للفريق
   (الاسم اللي هو كتبه، مش اسم حساب جوجل) */
router.patch('/name', requireAuth, (req, res, next) => {
  try {
    const name = validate.displayName((req.body || {}).name);
    res.json({ user: users.updateOwnName(req.user.id, name) });
  } catch (err) { next(err); }
});

router.get('/me', (req, res) => {
  res.json({ user: req.user || null });
});

module.exports = router;
