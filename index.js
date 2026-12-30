/* =========================================================
   فتح قاعدة البيانات مرة واحدة واستخدامها في كل المشروع
   ========================================================= */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('../config');
const migrate = require('./migrate');

// نتأكد إن فولدر البيانات موجود
fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const db = new Database(config.dbPath);

// WAL بيخلي القراءة والكتابة في نفس الوقت أسرع
db.pragma('journal_mode = WAL');
// تفعيل العلاقات بين الجداول
db.pragma('foreign_keys = ON');

// لو فيه قاعدة بيانات من النسخة القديمة (بكلمة سر)، بنحوّلها الأول
migrate(db, config.dbPath);

// إنشاء الجداول لو مش موجودة (مش بيمسح أي بيانات موجودة)
const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schemaSql);

// شبكة أمان: أي عمود مكتوب في schema.sql وناقص من قاعدة موجودة بيتضاف هنا.
// كده عمود جديد عمره ما يوقف السيرفر على قاعدة قديمة.
try {
  migrate.syncSchemaColumns(db, schemaSql);
} catch (err) {
  console.error('[ترقية] فشل تأكيد الأعمدة: ' + err.message);
}

/* ---------- سر توقيع الجلسة على السيرفر ----------
   على اللابتوب السر جاي من .env.
   على الهوست ممكن حد ينسى يحط SESSION_SECRET، فبدل ما السيرفر يقف،
   بنولّد سر عشوائي أول مرة وبنحفظه في الداتابيز (اللي على القرص الدائم)،
   وبعد كده بنقراه منها. كده الجلسات مش بتبوظ مع كل ريستارت،
   ومفيش سر بيتكتب في أي ملف أو داشبورد. */
if (!process.env.SESSION_SECRET && config.isProd) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'session_secret'").get();
  if (row) {
    config.sessionSecret = row.value;
  } else {
    const generated = require('crypto').randomBytes(32).toString('hex');
    db.prepare("INSERT INTO settings (key, value) VALUES ('session_secret', ?)").run(generated);
    config.sessionSecret = generated;
    console.log('[إعدادات] SESSION_SECRET مش موجود في البيئة — اتولّد سر واتحفظ في قاعدة البيانات.');
  }
}

module.exports = db;
