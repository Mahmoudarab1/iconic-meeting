/* =========================================================
   ترقية قاعدة بيانات قديمة للشكل الحالي
   الحالات اللي بيعالجها:
     ١) نسخة بكلمة سر (password_hash) → النسخة الحالية (دخول بجوجل)
     ٢) نسخة بجوجل من غير حالة «invited» (قائمة الفريق المتوقع)
     ٣) نسخة من غير عمود «السيلز المسؤول» في جدول الميتنجات
   في الحالتين بنعمل نسخة أمان من الملف، وبعدين نعيد بناء جدول users
   مع الحفاظ على نفس الأرقام (ids) وكل الميتنجات اللي بتشاور عليه.
   ========================================================= */
const fs = require('fs');
const path = require('path');

// شكل جدول users الحالي موجود في schema.sql — بنستخدمه عشان مفيش نسختين من نفس التعريف
const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

function tableExists(db, name) {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name);
}

function columnsOf(db, table) {
  return db.prepare('PRAGMA table_info(' + table + ')').all().map(c => c.name);
}

function usersTableSql(db) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  return (row && row.sql) || '';
}

// نسخة احتياطية من ملف الداتابيز قبل أي تعديل
function backup(dbPath) {
  if (!fs.existsSync(dbPath)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = dbPath + '.before-upgrade-' + stamp;
  fs.copyFileSync(dbPath, target);
  return target;
}

// إعادة بناء جدول users بالشكل الجديد مع نسخ البيانات بالـ SELECT اللي بنحدده
function rebuild(db, selectSql) {
  db.pragma('foreign_keys = OFF');
  db.pragma('legacy_alter_table = ON');   // عشان الجداول التانية تفضل بتشاور على «users»

  db.exec('BEGIN');
  try {
    db.exec('ALTER TABLE users RENAME TO users_old');
    db.exec(schemaSql);                   // بينشئ users بالشكل الجديد + الفهارس
    db.exec(selectSql);
    db.exec('DROP TABLE users_old');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.pragma('legacy_alter_table = OFF');
    db.pragma('foreign_keys = ON');
  }

  const broken = db.prepare('PRAGMA foreign_key_check').all();
  if (broken.length) console.error('[ترقية] تحذير: فيه علاقات محتاجة مراجعة:', broken);
}

// عمود «السيلز المسؤول» في جدول الميتنجات
// (اتضاف بعد ما النظام اشتغل، فقواعد البيانات القديمة محتاجاها)
function addSalesRepColumn(db, dbPath) {
  if (!tableExists(db, 'meetings')) return { migrated: false };
  if (columnsOf(db, 'meetings').includes('sales_rep_id')) return { migrated: false };

  const copy = backup(dbPath);
  console.log('[ترقية] بنضيف عمود «السيلز المسؤول» لجدول الميتنجات.');
  if (copy) console.log('[ترقية] نسخة احتياطية: ' + copy);

  // العمود اختياري (NULL)، فالميتنجات القديمة بتفضل زي ما هي من غير سيلز
  db.exec('ALTER TABLE meetings ADD COLUMN sales_rep_id INTEGER REFERENCES users(id)');

  return { migrated: true, backup: copy };
}

/* ---------- إضافة أعمدة ناقصة، عمود عمود ----------
   القاعدة المهمة: بنفحص كل عمود لوحده ونضيف اللي ناقص بس.
   لو فحصنا عمود واحد وسيبنا الباقي، أي قاعدة بيانات نص-مترقية
   (زي اللي على السيرفر) هتفضل ناقصة للأبد والسيرفر بيقع.
   الدالة آمنة تتشغل كل مرة: لو كل الأعمدة موجودة مش بتعمل حاجة. */
function addMissingColumns(db, table, columns, label) {
  if (!tableExists(db, table)) return false;

  const cols = columnsOf(db, table);
  const missing = columns.filter(c => !cols.includes(c.name));
  if (!missing.length) return false;

  missing.forEach(c => {
    db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + c.name + ' ' + c.def);
  });

  console.log('[ترقية] ' + label + ': اتضاف ' + missing.map(c => c.name).join(', '));
  return true;
}

// أعمدة الميتنجات (متابعة العميل + البريفين + الاسم)
const MEETING_COLUMNS = [
  { name: 'followup_status', def: "TEXT NOT NULL DEFAULT 'new'" },
  { name: 'followup_at', def: 'TEXT' },
  { name: 'followup_by', def: 'INTEGER REFERENCES users(id)' },
  { name: 'brief', def: "TEXT NOT NULL DEFAULT ''" },
  { name: 'brief_at', def: 'TEXT' },
  { name: 'brief_by', def: 'INTEGER REFERENCES users(id)' },
  { name: 'tel_brief', def: "TEXT NOT NULL DEFAULT ''" },
  { name: 'tel_brief_at', def: 'TEXT' },
  { name: 'tel_brief_by', def: 'INTEGER REFERENCES users(id)' }
];

// أعمدة المستخدمين (الاسم الإنجليزي + البروفايل + الصورة + الدور القديم)
const USER_COLUMNS = [
  { name: 'first_name', def: 'TEXT' },
  { name: 'last_name', def: 'TEXT' },
  { name: 'profile_done', def: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'photo', def: 'TEXT' },
  { name: 'prev_role', def: 'TEXT' },
  { name: 'theme', def: 'TEXT' }
];

// كل الأعمدة اللي اتضافت في النسخ اللي فاتت — بتتأكد كلها في كل تشغيل
function addAllColumns(db) {
  const addedMeetings = addMissingColumns(db, 'meetings', MEETING_COLUMNS, 'أعمدة الميتنجات');

  const hadProfile = tableExists(db, 'users')
    && columnsOf(db, 'users').includes('profile_done');
  const addedUsers = addMissingColumns(db, 'users', USER_COLUMNS, 'أعمدة المستخدمين');

  // أول مرة عمود «البروفايل مكتمل» بيتضاف: كل الحسابات الموجودة بتتحسب مكتملة
  // عشان محدش قديم يتسأل تاني عن الاسم والدور.
  if (addedUsers && !hadProfile) {
    db.exec('UPDATE users SET profile_done = 1');
    console.log('[ترقية] كل الحسابات الحالية اتعلّمت «البروفايل مكتمل».');
  }

  return addedMeetings || addedUsers;
}

/* ---------- شبكة أمان: تأكيد إن كل عمود في schema.sql موجود في القاعدة ----------
   بتشتغل بعد إنشاء الجداول. أي عمود جديد يتكتب في schema.sql بيتضاف هنا لوحده
   على القواعد القديمة — فمستقبلًا مستحيل ننسى ترقية عمود.
   مابنضيفش الأعمدة اللي عليها CHECK أو NOT NULL من غير DEFAULT،
   لأن SQLite بيرفضها في ALTER TABLE (وبنسيبها للترقية اليدوية). */
function parseSchemaTables(schemaSql) {
  const tables = {};
  const blocks = schemaSql.split(/CREATE TABLE IF NOT EXISTS/i).slice(1);

  blocks.forEach(block => {
    const nameMatch = block.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)/);
    if (!nameMatch) return;
    const name = nameMatch[1];

    const open = block.indexOf('(');
    // نهاية الجدول: أول ");" في أول سطر بعد الأقواس (مش آخرها في الملف كله)
    const close = block.indexOf('\n);', open);
    if (open === -1 || close === -1) return;

    const body = block.slice(open + 1, close);
    const cols = [];

    body.split('\n').forEach(rawLine => {
      const line = rawLine.replace(/--.*$/, '').trim().replace(/,$/, '').trim();
      if (!line) return;
      if (/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)\b/i.test(line)) return;

      const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/);
      if (!m) return;
      cols.push({ name: m[1], def: m[2].trim() });
    });

    tables[name] = cols;
  });

  return tables;
}

// بتضيف أي عمود في schema.sql ناقص من القاعدة الموجودة
function syncSchemaColumns(db, schemaSql) {
  const tables = parseSchemaTables(schemaSql);
  let changed = false;

  Object.keys(tables).forEach(table => {
    if (!tableExists(db, table)) return;

    const existing = columnsOf(db, table);
    tables[table].forEach(col => {
      if (existing.includes(col.name)) return;

      const unsafe = /CHECK/i.test(col.def)
        || /PRIMARY KEY/i.test(col.def)
        || (/NOT NULL/i.test(col.def) && !/DEFAULT/i.test(col.def));
      if (unsafe) {
        console.warn('[ترقية] عمود ' + table + '.' + col.name + ' محتاج ترقية يدوية.');
        return;
      }

      try {
        db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + col.name + ' ' + col.def);
        console.log('[ترقية] شبكة الأمان: اتضاف ' + table + '.' + col.name);
        changed = true;
      } catch (err) {
        console.warn('[ترقية] مش قادرين نضيف ' + table + '.' + col.name + ': ' + err.message);
      }
    });
  });

  return changed;
}

function migrate(db, dbPath) {
  // ٠) عمود السيلز المسؤول (لأي قاعدة بيانات اشتغلت قبل التعديل ده)
  const column = addSalesRepColumn(db, dbPath);

  // ٠-ب) كل الأعمدة اللي اتضافت في النسخ اللي فاتت (بتتأكد عمود عمود)
  addAllColumns(db);

  if (!tableExists(db, 'users')) return { migrated: column.migrated };

  const cols = columnsOf(db, 'users');
  const tableSql = usersTableSql(db);

  /* ---------- ١) نسخة قديمة بكلمة سر ---------- */
  if (cols.includes('password_hash')) {
    const copy = backup(dbPath);
    console.log('[ترقية] قاعدة البيانات من النسخة القديمة (كلمة سر) — بتحويلها للدخول بجوجل.');
    if (copy) console.log('[ترقية] نسخة احتياطية: ' + copy);

    rebuild(db, `
      INSERT INTO users (id, org_id, name, email, mobile, role, status, is_active, created_at, updated_at)
      SELECT id, org_id, name, NULL, mobile, role, 'approved', is_active, created_at, updated_at
      FROM users_old
    `);

    console.log('[ترقية] تم. الحسابات القديمة بقت مقبولة بس من غير إيميل.');
    return { migrated: true, backup: copy };
  }

  /* ---------- ٢) نسخة بجوجل من غير حالة «invited» ---------- */
  if (!tableSql.includes('invited')) {
    const copy = backup(dbPath);
    console.log('[ترقية] بنضيف حالة «لم يسجّل بعد» لقائمة الفريق.');
    if (copy) console.log('[ترقية] نسخة احتياطية: ' + copy);

    rebuild(db, `
      INSERT INTO users (id, org_id, name, email, mobile, role, status, is_active, google_sub,
                         decided_by, decided_at, created_at, updated_at)
      SELECT id, org_id, name, email, mobile, role, status, is_active, google_sub,
             decided_by, decided_at, created_at, updated_at
      FROM users_old
    `);

    return { migrated: true, backup: copy };
  }

  /* ---------- ٣) نسخة من غير عمود is_roster ---------- */
  if (!cols.includes('is_roster')) {
    const copy = backup(dbPath);
    console.log('[ترقية] بنضيف عمود «قائمة الفريق المتوقع».');
    if (copy) console.log('[ترقية] نسخة احتياطية: ' + copy);

    rebuild(db, `
      INSERT INTO users (id, org_id, name, email, mobile, role, status, is_active, google_sub,
                         is_roster, decided_by, decided_at, created_at, updated_at)
      SELECT id, org_id, name, email, mobile, role, status, is_active, google_sub,
             0, decided_by, decided_at, created_at, updated_at
      FROM users_old
    `);

    return { migrated: true, backup: copy };
  }

  return { migrated: column.migrated, backup: column.backup };
}

module.exports = migrate;
module.exports.syncSchemaColumns = syncSchemaColumns;
