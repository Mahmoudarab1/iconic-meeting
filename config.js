/* =========================================================
   الإعدادات العامة للسيرفر
   كل القيم بتتقرا من ملف .env، ولو مش موجودة بنستخدم قيمة افتراضية
   ========================================================= */
require('dotenv').config();

const path = require('path');

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const config = {
  // البورت اللي السيرفر بيسمع عليه
  // الهوستس (Railway / Render) بتحط البورت في المتغير PORT، فبنسيبه زي ما هو
  port: Number(process.env.PORT || 3000),

  // العنوان اللي السيرفر بيسمع عليه
  // 0.0.0.0 = يسمع على كل الشبكات، وده اللي بيخليه شغال من برة (على الهوست)
  host: process.env.HOST || '0.0.0.0',

  // مسار قاعدة البيانات
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'iconic.db'),

  // مجلد ملفات العملاء (PDF) — جنب قاعدة البيانات على نفس القرص الدائم
  uploadsDir: process.env.UPLOADS_DIR || path.join(path.dirname(process.env.DB_PATH || path.join(__dirname, '..', 'data', 'iconic.db')), 'uploads'),

  // أقصى حجم لملف PDF بالميجا
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),

  // السر اللي بيتوقّع بيه كوكي الجلسة
  sessionSecret: process.env.SESSION_SECRET || 'dev-secret-change-me',

  // مدة الجلسة بالأيام
  sessionDays: Number(process.env.SESSION_DAYS || 14),

  // الكوكي تتحط Secure بس لو الموقع HTTPS
  // على السيرفر الحقيقي (NODE_ENV=production) بنفعّلها تلقائيًا
  // إلا لو حد قال غير كده صريح في COOKIE_SECURE
  cookieSecure: process.env.COOKIE_SECURE !== undefined
    ? String(process.env.COOKIE_SECURE) === 'true'
    : isProd,

  // اسم المؤسسة الافتراضية
  orgName: process.env.ORG_NAME || 'ICONIC SOLUTION',

  // بيئة التشغيل
  nodeEnv: nodeEnv,

  // العنوان العام للموقع (اختياري) — بيظهر بس في اللوج أول التشغيل
  publicUrl: String(process.env.PUBLIC_URL || '').replace(/\/+$/, ''),

  // إعدادات الدخول بجوجل
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/google/callback',
    // إيميل الأدمن الأساسي (بيتفعّل تلقائيًا كأدمن)
    adminEmail: String(process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
    // العناوين دي بتتغير بس لو حبيت تختبر من غير جوجل الحقيقي
    authUrl: process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    userinfoUrl: process.env.GOOGLE_USERINFO_URL || 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile'
  }
};

config.isProd = isProd;

// ملاحظة: في الإنتاج لو SESSION_SECRET مش موجود في البيئة،
// src/db/index.js بيولّد سر عشوائي ويحفظه في قاعدة البيانات (على القرص الدائم)،
// فالسيرفر بيشتغل من غير ما حد ينسخ أسرار. السر اللي في البيئة دايمًا الأولوية.

module.exports = config;
