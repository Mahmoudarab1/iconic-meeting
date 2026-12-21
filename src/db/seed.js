/* =========================================================
   سكربت البداية: بيعمل المؤسسة والحسابات التجريبية،
   ولو حبيت بيحط كمان بيانات تجريبية عشان تشوف النظام شغال.
   التشغيل:  npm run seed              (قائمة الفريق المتوقع بس)
             npm run seed -- --demo     (ومعاها بيانات تجريبية للعرض)

   ملاحظة: الدخول بحساب جوجل، فمفيش كلمات سر هنا.
   الأسماء دي بتتسجل «لم يسجّل بعد»، وبتتحول لحسابات حقيقية
   أول ما الشخص يدخل بجوجل والأدمن يوافق عليه.
   حساب الأدمن بيتفعّل تلقائيًا لو إيميله في ADMIN_EMAIL.
   ========================================================= */
require('dotenv').config();

const db = require('./index');
const config = require('../config');

const withDemo = process.argv.includes('--demo');

/* ---------- قائمة الفريق المتوقع (أسماء بس، من غير إيميل) ----------
   القائمة نفسها في roster.js عشان السيرفر يستخدمها في أول تشغيل كمان. */
const { ROSTER } = require('./roster');

/* ---------- حسابات تجريبية (للبيانات الوهمية بس، مع --demo) ---------- */
const DEMO_USERS = [
  { name: 'سارة عبد الله', mobile: '01001234567', role: 'telesales' },
  { name: 'كريم يوسف',     mobile: '01111111111', role: 'sales' },
  { name: 'منى إبراهيم',   mobile: '01222222222', role: 'telesales' }
];

const now = () => new Date().toISOString();

function ensureOrg() {
  const existing = db.prepare('SELECT id FROM organisations WHERE id = 1').get();
  if (!existing) {
    db.prepare('INSERT INTO organisations (id, name, created_at) VALUES (1, ?, ?)')
      .run(config.orgName, now());
  }
}

// بيدور على الاسم في القائمة المتوقعة، ويضيفه لو مش موجود
function upsertRoster(u) {
  const row = db.prepare("SELECT * FROM users WHERE name = ? AND role = ? AND is_roster = 1").get(u.name, u.role);
  if (row) return { id: row.id, created: false, ...u };

  const info = db.prepare(`
    INSERT INTO users (org_id, name, email, role, status, is_active, is_roster, created_at, updated_at)
    VALUES (1, ?, NULL, ?, 'invited', 1, 1, ?, ?)
  `).run(u.name, u.role, now(), now());

  return { id: info.lastInsertRowid, created: true, ...u };
}

// بيدور على الحساب التجريبي بالموبايل، ويعمله لو مش موجود
function upsertDemoUser(u) {
  const row = db.prepare('SELECT * FROM users WHERE mobile = ? AND email IS NULL').get(u.mobile);

  if (row) {
    db.prepare(`
      UPDATE users SET name = ?, role = ?, status = 'approved', is_active = 1, updated_at = ? WHERE id = ?
    `).run(u.name, u.role, now(), row.id);
    return { id: row.id, created: false, ...u };
  }

  const info = db.prepare(`
    INSERT INTO users (org_id, name, mobile, role, status, is_active, created_at, updated_at)
    VALUES (1, ?, ?, ?, 'approved', 1, ?, ?)
  `).run(u.name, u.mobile, u.role, now(), now());

  return { id: info.lastInsertRowid, created: true, ...u };
}

/* ---------- بيانات تجريبية (نفس أسماء الموك أب) ---------- */
const pad = n => String(n).padStart(2, '0');

function dayISO(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function atIso(dayOffset, hhmm) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

function demoRows(tel1, tel2, sales) {
  // d = فرق الأيام عن النهاردة، ct = وقت التسجيل، dd = وقت القرار
  return [
    { company: 'شركة النور للتجارة', client: 'م. أحمد سمير', phone: '01002345678', d: 0, time: '14:30', status: 'accepted', by: tel1, ct: '12:04', dd: [0, '12:20'],
      note: 'مهتم بعرض التقسيط، وطلب مكالمة تانية يوم الخميس بعد العصر' },
    { company: 'مؤسسة دلتا', client: 'أ. منى فؤاد', phone: '01119082244', d: 1, time: '11:00', status: 'rejected', by: tel1, ct: '11:40', dd: [0, '11:52'],
      chip: 'تعارض مواعيد', text: 'الموعد متعارض مع زيارة تانية في نفس الوقت، طلبنا مكالمة تانية.' },
    { company: 'تكنو سيرف', client: 'أ. هاني عادل', phone: '01094451187', d: -3, time: '13:15', status: 'done', by: tel1, ct: '10:20', dd: [0, '10:05'] },
    { company: 'المصرية للتكييف', client: 'م. طارق حسن', phone: '01227713390', d: -2, time: '16:00', status: 'cancelled', by: tel1, ct: '09:30', dd: [0, '09:30'],
      text: 'العميل ألغى الميتنج قبل الميعاد.' },
    { company: 'الرواد للأنظمة', client: 'أ. سلمى فؤاد', phone: '01063327714', d: 0, time: '12:00', status: 'new', by: tel1, ct: '10:50',
      note: 'محتاج ميتنج في المقر، وطلب مكالمة تانية قبلها.' },
    { company: 'النيل للتوريدات', client: 'أ. رامي فتحي', phone: '01285569042', d: -3, time: '17:30', status: 'rejected', by: tel1, ct: '13:20', dd: [0, '14:10'],
      chip: 'بيانات ناقصة', text: 'رقم الموبايل مش شغال والشركة مش واضحة.' },
    { company: 'دلتا تك', client: 'أ. باسمين فؤاد', phone: '01142207781', d: -4, time: '15:00', status: 'done', by: tel1, ct: '09:00', dd: [0, '09:12'] },
    { company: 'الأهرام للصناعة', client: 'م. عمرو رجائي', phone: '01279083311', d: -5, time: '11:30', status: 'accepted', by: tel1, ct: '09:55', dd: [0, '10:40'] },
    { company: 'السلام للخدمات', client: 'أ. مصطفى كامل', phone: '01107742205', d: -6, time: '13:00', status: 'rejected', by: tel2, ct: '10:15', dd: [0, '11:05'],
      chip: 'خارج التغطية', text: '' },
    { company: 'بيت الحلول', client: 'م. دينا سامي', phone: '01156638890', d: -7, time: '10:30', status: 'done', by: tel2, ct: '09:10', dd: [0, '09:50'] },
    { company: 'الشرق للأثاث', client: 'أ. ياسمين صبري', phone: '01014457788', d: 0, time: '17:00', status: 'new', by: tel2, ct: '11:15',
      note: 'مهتم بتجهيز فرع جديد، عايز عرض سعر.' },
    { company: 'المصرية للتصدير', client: 'م. كريم شوقي', phone: '01027789900', d: 1, time: '13:30', status: 'new', by: tel1, ct: '12:35',
      note: 'طلب ميتنج في المقر مع مدير المبيعات.' }
  ];
}

function insertDemoMeetings(tel1, tel2, sales) {
  const insertMeeting = db.prepare(`
    INSERT INTO meetings
      (org_id, client_name, client_mobile, company, meeting_date, meeting_time, note, status,
       created_by, created_at, decided_by, decided_at, accepted_by, accepted_at,
       reject_chip, reject_text, updated_at)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertHistory = db.prepare(`
    INSERT INTO meeting_history
      (meeting_id, from_status, to_status, action, reason_chip, reason_text, actor_id, actor_name, actor_role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const run = db.transaction(() => {
    demoRows(tel1, tel2, sales).forEach(r => {
      const createdBy = r.by;
      const createdAt = atIso(0, r.ct);
      const decidedAt = r.dd ? atIso(r.dd[0], r.dd[1]) : null;
      const isAccepted = r.status === 'accepted' || r.status === 'done';

      const info = insertMeeting.run(
        r.client, r.phone, r.company, dayISO(r.d), r.time, r.note || '', r.status,
        createdBy.id, createdAt,
        decidedAt ? sales.id : null, decidedAt,
        isAccepted ? sales.id : null, isAccepted ? decidedAt : null,
        r.chip || '', r.text || '', decidedAt || createdAt
      );

      const meetingId = info.lastInsertRowid;

      // أول سطر: الإنشاء
      insertHistory.run(meetingId, null, 'new', 'create', '', '', createdBy.id, createdBy.name, createdBy.role, createdAt);

      // سطر القرار (لو فيه قرار)
      if (decidedAt) {
        const action = r.status === 'rejected' ? 'reject'
          : r.status === 'done' ? 'done'
            : r.status === 'cancelled' ? 'cancel'
              : 'accept';
        insertHistory.run(meetingId, 'new', r.status, action, r.chip || '', r.text || '', sales.id, sales.name, sales.role, decidedAt);
      }
    });
  });

  run();
}

/* ---------- التشغيل ---------- */
function main() {
  ensureOrg();

  // قائمة الفريق المتوقع
  const roster = ROSTER.map(upsertRoster);

  // بيانات تجريبية اختيارية (عرض بس)
  let demoNote = '';
  if (withDemo) {
    const demo = DEMO_USERS.map(upsertDemoUser);
    const tel1 = demo.find(u => u.role === 'telesales');
    const tel2 = demo.filter(u => u.role === 'telesales')[1] || tel1;
    const sales = demo.find(u => u.role === 'sales');

    const meetingCount = db.prepare('SELECT COUNT(*) AS n FROM meetings').get().n;
    if (meetingCount === 0) {
      insertDemoMeetings(tel1, tel2, sales);
      demoNote = ' + 12 ميتنج تجريبي';
    } else {
      demoNote = ' (فيه ميتنجات موجودة خلاص، مضفتش بيانات تجريبية)';
    }
  }

  console.log('');
  console.log('  تم تجهيز النظام' + demoNote);
  console.log('  ------------------------------------------------');
  console.log('  قائمة الفريق المتوقع (لم يسجّل بعد):');
  roster.forEach(u => {
    console.log('    ' + u.role.padEnd(10) + ' | ' + u.name);
  });
  console.log('  ------------------------------------------------');
  console.log('  الأدمن: ' + (config.google.adminEmail || '⚠ مش محدد — حط ADMIN_EMAIL في .env'));
  console.log('  أول ما يدخل بجوجل بيتفعّل تلقائيًا.');
  console.log('  أي حد تاني بيدخل بجوجل بيستنى موافقتك من شاشة المستخدمين.');
  console.log('');
}

try {
  main();
} catch (err) {
  console.error('حصل خطأ في السكربت:', err);
  process.exitCode = 1;
} finally {
  db.close();
}
