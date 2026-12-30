/* =========================================================
   التحقق من البيانات على السيرفر
   كل دالة بترجع البيانات بعد التنضيف، أو بترمي HttpError برسالة عربية
   (التحقق في المتصفح موجود كمان، بس ده الضمان الحقيقي)
   ========================================================= */
const { HttpError } = require('./http');

const ROLES = ['telesales', 'sales', 'admin'];
const REASONS = ['تعارض مواعيد', 'بيانات ناقصة', 'خارج التغطية'];

// أرقام بس من أي نص
function digits(value) {
  return String(value == null ? '' : value).replace(/\D/g, '');
}

// نص منظف وبدون مسافات زيادة
function cleanText(value, max) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  return max ? text.slice(0, max) : text;
}

/* نص طويل (بريف / ملاحظة) — بيسيب السطور الجديدة زي ما المستخدم كتبها،
   وبينضف المسافات الزيادة بس. من غير حد أقصى إلا لو إحنا طالبينه. */
function cleanMultiText(value, max) {
  const text = String(value == null ? '' : value)
    .replace(/\r\n?/g, '\n')      // توحيد نهاية السطر
    .replace(/[ \t]+/g, ' ')        // مسافات زيادة في نفس السطر
    .replace(/\n{3,}/g, '\n\n')    // سطور فاضية كتير ورا بعض
    .trim();
  return max ? text.slice(0, max) : text;
}

function bad(message, details) {
  throw new HttpError(422, message, details);
}

/* ---------- موبايل سعودي ----------
   بنقبل الأشكال اللي الناس بتكتبها:
     05xxxxxxxx                (١٠ أرقام تبدأ بـ 05)
     5xxxxxxxx                 (من غير الصفر اللي قدام)
     +9665xxxxxxxx / 9665xxxxxxxx / 009665xxxxxxxx
   وبنحفظهم كلهم في شكل واحد: 9665xxxxxxxx
   الأرقام القديمة اللي متخزنة بشكل تاني مش بتتلمس ولا بتترفض — بتتعرض زي ما هي. */
function saudiMobile(value) {
  const d = digits(value);
  if (d.length === 10 && d.startsWith('05')) return '966' + d.slice(1);
  if (d.length === 9 && d.startsWith('5')) return '966' + d;
  if (d.length === 12 && d.startsWith('9665')) return d;
  if (d.length === 14 && d.startsWith('00966')) return d.slice(2);
  return null;
}

// موبايل العميل: لازم يكون سعودي، ويرجع الشكل الموحّد
function checkMobile(value, label) {
  if (!digits(value)) bad(label + ' مطلوب');
  const mobile = saudiMobile(value);
  if (!mobile) bad(label + ' لازم يكون رقم سعودي (مثال: 0512345678)');
  return mobile;
}

// السيلز المسؤول: رقم المستخدم، أو فاضي (اختياري)
function checkSalesRepId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) bad('اختار السيلز من القائمة');
  return id;
}

/* ---------- اسم إنجليزي (حروف إنجليزية بس) ----------
   بنقبل المسافة والشرطة عشان أسماء زي «Abd Al-Rahman». */
function englishName(value, label) {
  const name = cleanText(value, 24);
  if (!name) bad(label + ' مطلوب');
  if (!/^[A-Za-z][A-Za-z' -]{1,19}$/.test(name)) bad(label + ' لازم يكون حروف إنجليزية بس');
  // أول حرف كابيتال عشان الشكل يبقى مرتب
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// شاشة التسجيل: اسم أول + عائلة + الدور (تيلي سيلز أو سيلز)
function profile(body) {
  const role = cleanText(body.role, 20);
  if (role !== 'telesales' && role !== 'sales') bad('اختار تيلي سيلز أو سيلز');

  return {
    firstName: englishName(body.firstName, 'الاسم الأول'),
    lastName: englishName(body.lastName, 'اسم العائلة'),
    role
  };
}

// تاريخ YYYY-MM-DD حقيقي
function checkDate(value) {
  const date = String(value || '').trim();
  if (!date) bad('تاريخ الميتنج مطلوب');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) bad('تاريخ الميتنج غير صحيح');
  const [y, m, d] = date.split('-').map(Number);
  const test = new Date(y, m - 1, d);
  if (test.getFullYear() !== y || test.getMonth() !== m - 1 || test.getDate() !== d) {
    bad('تاريخ الميتنج غير صحيح');
  }
  return date;
}

// وقت HH:MM
function checkTime(value) {
  const time = String(value || '').trim();
  if (!time) bad('وقت الميتنج مطلوب');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) bad('وقت الميتنج غير صحيح (مثال: 14:30)');
  return time;
}

// ميتنج جديد
function newMeeting(body) {
  const client = cleanText(body.client, 80);
  if (client.length < 2) bad('اكتب اسم العميل');
  const company = cleanText(body.company, 80);
  const note = cleanMultiText(body.note);          // بريف العميل اللي التيلي سيلز بيكتبه — من غير حد أقصى
  return {
    client,
    phone: checkMobile(body.phone, 'موبايل العميل'),
    company,
    date: checkDate(body.date),
    time: checkTime(body.time),
    note,
    salesRepId: checkSalesRepId(body.salesRepId)
  };
}

// رفض ميتنج: لازم سبب جاهز أو تفاصيل مكتوبة
function rejection(body) {
  const chip = cleanText(body.chip, 40);
  const text = cleanText(body.text, 160);
  if (chip && !REASONS.includes(chip)) bad('سبب الرفض لازم يكون واحد من: ' + REASONS.join(' / '));
  if (!chip && !text) bad('اختار سبب الرفض أو اكتب تفاصيل قبل التأكيد');
  return { chip, text };
}

// اسم جديد في قائمة الفريق المتوقع
function rosterEntry(body) {
  const name = cleanText(body.name, 60);
  if (name.length < 2) bad('اكتب اسم الشخص');
  const role = cleanText(body.role, 20);
  if (!ROLES.includes(role)) bad('الدور غير صحيح');
  // الأدمن يقدر يضيف أدمن تاني من الفورم (الأدمن الأساسي لسه من ADMIN_EMAIL)
  return { name, role };
}

// تعديل مستخدم (اسم / دور / تشغيل أو إيقاف)
function userUpdate(body) {
  const out = {};
  if (body.name !== undefined) {
    const name = cleanText(body.name, 60);
    if (name.length < 3) bad('اكتب اسم المستخدم بالكامل');
    out.name = name;
  }
  // الموبايل: أرقام بس (اختياري — فاضي معناه مسحه)
  if (body.mobile !== undefined) {
    const d = digits(body.mobile);
    if (!d) out.mobile = null;
    else if (d.length < 8 || d.length > 15) bad('رقم الموبايل مش صحيح');
    else out.mobile = d;
  }
  if (body.role !== undefined) {
    const role = cleanText(body.role, 20);
    if (!ROLES.includes(role)) bad('الدور غير صحيح');
    out.role = role;
  }
  if (body.isActive !== undefined) out.isActive = Boolean(body.isActive);
  if (!Object.keys(out).length) bad('مفيش أي تغيير في الطلب');
  return out;
}

/* ---------- اسم المستخدم اللي بيظهر في النظام ----------
   اللي بيسجّل بيقدر يغيّر الاسم اللي جاي من جوجل لاسمه الحقيقي.
   عربي أو إنجليزي، ٣ حروف على الأقل و٦٠ كحد أقصى. */
function displayName(value) {
  const name = cleanText(value, 60);
  if (name.length < 3) bad('اكتب اسمك بالكامل (٣ حروف على الأقل)');
  if (!/[\u0600-\u06FFA-Za-z]/.test(name)) bad('الاسم لازم يكون فيه حروف');
  return name;
}

module.exports = {
  ROLES,
  REASONS,
  digits,
  cleanText,
  cleanMultiText,
  saudiMobile,
  checkSalesRepId,
  newMeeting,
  profile,
  rejection,
  rosterEntry,
  userUpdate,
  displayName
};
