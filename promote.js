/* =========================================================
   سكربت إنقاذ: بيفعّل إيميل معيّن كأدمن (أو بدور تاني) من غير ما يدخل بجوجل.
   مفيد لو قفلت على نفسك، أو عايز تجهّز الأدمن قبل أول دخول.
   التشغيل:  npm run promote -- someone@gmail.com
             npm run promote -- someone@gmail.com sales
   ========================================================= */
require('dotenv').config();

const db = require('./index');
const users = require('../services/users.service');

const email = (process.argv[2] || '').trim().toLowerCase();
const role = (process.argv[3] || 'admin').trim();

if (!email || !email.includes('@')) {
  console.error('اكتب الإيميل:  npm run promote -- someone@gmail.com');
  process.exit(1);
}
if (!['admin', 'sales', 'telesales'].includes(role)) {
  console.error('الدور لازم يكون: admin أو sales أو telesales');
  process.exit(1);
}

const user = users.promoteEmail(email, role);

console.log('');
console.log('  تم تفعيل الحساب:');
console.log('  ' + user.name + ' · ' + user.email + ' · ' + user.role + ' · ' + user.status);
console.log('  دلوقتي يقدر يدخل بجوجل بنفس الإيميل ده.');
console.log('');

db.close();
