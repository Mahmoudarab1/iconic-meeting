/* =========================================================
   أول تشغيل على قاعدة بيانات فاضية
   على السيرفر (Railway / Render / أي هوست) مفيش حد هيقعد يكتب أوامر،
   فالسيرفر نفسه بيجهّز المؤسسة وقائمة الفريق المتوقع أول مرة بس.
   لو فيه أي مستخدم في الداتابيز (حتى واحد) الملف ده مش بيعمل حاجة خالص،
   فمش بيلمس بيانات شغّالة ولا بيرجّع أسماء اتشالت.
   ========================================================= */
const db = require('./index');
const config = require('../config');
const { ROSTER } = require('./roster');

function firstRunSeed() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return false;                       // فيه بيانات — منلمسش حاجة

  const now = new Date().toISOString();

  const run = db.transaction(() => {
    const org = db.prepare('SELECT id FROM organisations WHERE id = 1').get();
    if (!org) {
      db.prepare('INSERT INTO organisations (id, name, created_at) VALUES (1, ?, ?)')
        .run(config.orgName, now);
    }

    const insert = db.prepare(`
      INSERT INTO users (org_id, name, email, role, status, is_active, is_roster, created_at, updated_at)
      VALUES (1, ?, NULL, ?, 'invited', 1, 1, ?, ?)
    `);
    ROSTER.forEach(u => insert.run(u.name, u.role, now, now));
  });

  run();

  console.log('[أول تشغيل] قاعدة بيانات جديدة — اتضافت قائمة الفريق المتوقع (' + ROSTER.length + ' أسماء).');
  return true;
}

module.exports = firstRunSeed;
