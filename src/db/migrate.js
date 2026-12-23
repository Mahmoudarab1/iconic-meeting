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

// أعمدة متابعة العميل على جدول الميتنجات — بتتضاف مرة واحدة بس
function addFollowupColumns(db) {
  if (!tableExists(db, 'meetings')) return false;
  const cols = columnsOf(db, 'meetings');
  if (cols.includes('followup_status')) return false;

  db.exec("ALTER TABLE meetings ADD COLUMN followup_status TEXT NOT NULL DEFAULT 'new'");
  db.exec('ALTER TABLE meetings ADD COLUMN followup_at TEXT');
  db.exec('ALTER TABLE meetings ADD COLUMN followup_by INTEGER REFERENCES users(id)');
  console.log('[ترقية] بنضيف أعمدة متابعة العميل على الميتنجات.');
  return true;
}

// بريف العميل (تقرير السيلز بعد الاجتماع)
function addBriefColumn(db) {
  if (!tableExists(db, 'meetings')) return false;
  const cols = columnsOf(db, 'meetings');
  if (cols.includes('brief')) return false;

  db.exec("ALTER TABLE meetings ADD COLUMN tel_brief TEXT NOT NULL DEFAULT ''");
  db.exec('ALTER TABLE meetings ADD COLUMN tel_brief_at TEXT');
  db.exec('ALTER TABLE meetings ADD COLUMN tel_brief_by INTEGER REFERENCES users(id)');
  db.exec("ALTER TABLE meetings ADD COLUMN brief TEXT NOT NULL DEFAULT ''");
  db.exec('ALTER TABLE meetings ADD COLUMN brief_at TEXT');
  db.exec('ALTER TABLE meetings ADD COLUMN brief_by INTEGER REFERENCES users(id)');
  console.log('[ترقية] بنضيف بريف العميل على الميتنجات.');
  return true;
}

// الاسم الإنجليزي + «البروفايل مكتمل»
// كل الحسابات الموجودة بتتحسب مكتملة عشان محدش قديم يتسأل تاني عن الاسم والدور.
function addProfileColumns(db) {
  if (!tableExists(db, 'users')) return false;
  const cols = columnsOf(db, 'users');
  if (cols.includes('profile_done')) return false;

  db.exec('ALTER TABLE users ADD COLUMN first_name TEXT');
  db.exec('ALTER TABLE users ADD COLUMN last_name TEXT');
  db.exec('ALTER TABLE users ADD COLUMN profile_done INTEGER NOT NULL DEFAULT 0');
  db.exec('ALTER TABLE users ADD COLUMN photo TEXT');
  db.exec('ALTER TABLE users ADD COLUMN prev_role TEXT');
  db.exec('UPDATE users SET profile_done = 1');
  console.log('[ترقية] بنضيف بيانات الاسم الإنجليزي — كل الحسابات الحالية اتعلّمت «مكتملة».');
  return true;
}

function migrate(db, dbPath) {
  // ٠) عمود السيلز المسؤول (لأي قاعدة بيانات اشتغلت قبل التعديل ده)
  const column = addSalesRepColumn(db, dbPath);

  // ٠-ب) أعمدة متابعة العميل (جدول الملفات نفسه بيتعمل من schema.sql)
  addFollowupColumns(db);
  // ٠-ج) بريف العميل + بريف التيلي سيلز
  addBriefColumn(db);

  // ٠-د) أعمدة الاسم الإنجليزي + «البروفايل مكتمل» (بعد أي إعادة بناء لجدول users)
  addProfileColumns(db);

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
