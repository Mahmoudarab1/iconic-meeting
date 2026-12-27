/* =========================================================
   ICONIC — نقطة تشغيل السيرفر
   الترتيب: الإعدادات → الميدلوير → المسارات → الملفات الثابتة → الأخطاء
   ========================================================= */
require('dotenv').config();

const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

const config = require('./src/config');
const db = require('./src/db');                    // فتح قاعدة البيانات + إنشاء الجداول
const firstRunSeed = require('./src/db/first-run'); // تجهيز أول تشغيل (قائمة الفريق المتوقع)
const { attachUser } = require('./src/middleware/session');
const { notFound, errorHandler } = require('./src/middleware/errors');

const app = express();

// نسيب السيرفر يقرا IP الحقيقي لو اشتغل ورا بروكسي (Nginx أو هوست زي Railway/Render)
// من غير السطر ده الكوكي الآمنة (Secure) مش هتشتغل واللوجين هيلف في مكانه
app.set('trust proxy', 1);
app.disable('x-powered-by');

// قراءة جسم الطلب كـ JSON
app.use(express.json({ limit: '64kb' }));

// قراءة الكوكيز الموقّعة (فيها توكن الجلسة)
app.use(cookieParser(config.sessionSecret));

// في كل طلب: لو فيه جلسة سارية بنعرف مين المستخدم
app.use(attachUser);

/* ---------- أول تشغيل على قاعدة بيانات فاضية ----------
   على السيرفر مفيش حد بيكتب أوامر، فبنحط قائمة الفريق المتوقع هنا.
   لو فيه أي مستخدم موجود (زي على اللابتوب) الخطوة دي مش بتعمل حاجة. */
try {
  firstRunSeed();
} catch (err) {
  console.error('[أول تشغيل] فشل تجهيز قائمة الفريق:', err.message);
}

/* ---------- الشيت: تجهيز العملاء القدامى ----------
   أي ميتنج اتقبل قبل ما جدول الشيت يتعمل بيتضاف مرة واحدة.
   (الخطوة دي بعد ما قاعدة البيانات تخلص تحميل كامل، عشان مفيش require دائري) */
try {
  require('./src/services/sheet.service').backfill();
} catch (err) {
  console.error('[الشيت] فشل التجهيز: ' + err.message);
}

/* ---------- المسارات ---------- */
app.get('/api/health', (req, res) => {
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const googleReady = !!(config.google.clientId && config.google.clientSecret);
  res.json({ ok: true, users, google: googleReady, time: new Date().toISOString() });
});

app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/meetings', require('./src/routes/meetings.routes'));
app.use('/api/files', require('./src/routes/files.routes'));
app.use('/api/clients', require('./src/routes/clients.routes'));
app.use('/api/log', require('./src/routes/log.routes'));
app.use('/api/notifications', require('./src/routes/notifications.routes'));
app.use('/api/sheet', require('./src/routes/sheet.routes'));
app.use('/api/team', require('./src/routes/team.routes'));
app.use('/api/users', require('./src/routes/avatars.routes'));   // صورة المستخدم (لكل الفريق)
app.use('/api/users', require('./src/routes/users.routes'));

/* ---------- الواجهة (ملفات ثابتة) ---------- */
app.use(express.static(path.join(__dirname, 'public')));

// أي لينك تاني بيرجع صفحة التطبيق (الواجهة بتقرر تعرض إيه)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* ---------- الأخطاء ---------- */
app.use('/api', notFound);
app.use(errorHandler);

/* ---------- التشغيل ---------- */
// بنسمع على 0.0.0.0 عشان السيرفر يبقى متاح من برة (الهوست بيوصله من الشبكة)
const server = app.listen(config.port, config.host, () => {
  console.log('');
  console.log('  ICONIC — نظام اجتماعات فريق المبيعات');
  console.log('  شغال على:  http://' + config.host + ':' + config.port);
  if (config.publicUrl) console.log('  العنوان العام: ' + config.publicUrl);
  console.log('  قاعدة البيانات: ' + config.dbPath);
  console.log('  البيئة: ' + config.nodeEnv);
  console.log('  الدخول بجوجل: ' + (config.google.clientId && config.google.clientSecret
    ? 'متظبط'
    : '⚠ مش متظبط — حط GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في .env'));
  console.log('  الأدمن الأساسي: ' + (config.google.adminEmail || '⚠ مش محدد — حط ADMIN_EMAIL في .env'));
  console.log('');
});

/* ---------- إغلاق نظيف ----------
   Ctrl+C على اللابتوب (SIGINT)، أو الهوست لما بيعمل ريستارت (SIGTERM).
   بنقفل السيرفر والداتابيز عشان الملف ميبقاش مفتوح نص قفل. */
let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log('\n(' + signal + ') بنقفل السيرفر...');
  server.close(() => {
    try { db.close(); } catch (err) { /* مفيش حاجة نعملها */ }
    process.exit(0);
  });
  // لو في اتصال معلّق مش بيقفل، منستناش أكتر من ١٠ ثواني
  setTimeout(() => process.exit(0), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = app;
