/* =========================================================
   أدوات مساعدة: تواريخ وأرقام ونصوص بالعربي
   كل الدوال دي مش بتلمس الشبكة ولا الصفحة — حساب بس
   ========================================================= */

// أسماء الشهور والأيام بالعربي
const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const AR_DAYS   = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const AR_DAYS_S = ['سبت','أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة'];


// أسماء الأدوار اللي بتظهر في الواجهة
const ROLE_LABELS = { telesales: 'تيلي سيلز', sales: 'سيلز', admin: 'أدمن' };

// اسم الدور بالعربي
function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

const REASONS     = ['تعارض مواعيد', 'بيانات ناقصة', 'خارج التغطية'];

// شكل كل حالة: الاسم اللي بيظهر + الكلاس اللي بيلوّن الشيب
const STATUS = {
  new:       { label: 'جديد',  cls: 'new' },
  accepted:  { label: 'مقبول', cls: 'accepted' },
  rejected:  { label: 'مرفوض', cls: 'rejected' },
  done:      { label: 'تم',    cls: 'done' },
  cancelled: { label: 'ملغي',  cls: 'cancelled' }
};

/* ---------- تواريخ وأرقام ونصوص ---------- */
const pad = n => String(n).padStart(2, '0');

function isoOf(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function parseISO(iso) {
  const p = String(iso).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
}
function todayISO() { return isoOf(new Date()); }
function addDays(iso, n) {
  const d = parseISO(iso); d.setDate(d.getDate() + n); return isoOf(d);
}
// يوم بلغة عربية: اليوم / غدًا / أمس / 18 ديسمبر
function dayLabel(iso) {
  const t = todayISO();
  if (iso === t) return 'اليوم';
  if (iso === addDays(t, 1)) return 'غدًا';
  if (iso === addDays(t, -1)) return 'أمس';
  const d = parseISO(iso);
  return d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
}
// وقت بصيغة 2:30 م (الأرقام في bdi عشان مايتقلبوش في RTL)
function timeHTML(hhmm) {
  if (!hhmm) return '—';
  const p = hhmm.split(':').map(Number);
  const h = p[0], m = p[1] || 0;
  const suffix = h < 12 ? 'ص' : 'م';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return '<bdi>' + h12 + ':' + pad(m) + '</bdi> ' + suffix;
}
// بصمة وقت التسجيل/القرار: 12:20 م / أمس · 11:52 ص / 18 ديسمبر · 10:05 ص
function stampHTML(isoTs) {
  if (!isoTs) return '';
  const d = new Date(isoTs);
  const day = isoOf(d);
  const t = pad(d.getHours()) + ':' + pad(d.getMinutes());
  const tl = timeHTML(t);
  if (day === todayISO()) return tl;
  return '<bdi>' + dayLabel(day) + '</bdi> · ' + tl;
}
// الرقم في الشكل الموحّد اللي بيتخزن في السيرفر: 9665xxxxxxxx
// (نفس القواعد اللي في src/utils/validate.js)
function saudiMobile(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 10 && d.startsWith('05')) return '966' + d.slice(1);   // 05xxxxxxxx
  if (d.length === 9 && d.startsWith('5')) return '966' + d;              // 5xxxxxxxx
  if (d.length === 12 && d.startsWith('9665')) return d;                  // 9665xxxxxxxx
  if (d.length === 14 && d.startsWith('00966')) return d.slice(2);        // 009665xxxxxxxx
  return null;
}

// الشكل المحلي للرقم (05xxxxxxxx) — للبحث والمقارنة
function phoneLocal(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('9665')) return '0' + d.slice(3);
  return d;
}

// رقم الموبايل للعرض: السعودي 9665xxxxxxxx بيظهر 051 234 5678،
// والأرقام القديمة بتظهر زي ما كانت (0100 234 5678)
function fmtPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('9665')) {
    const local = '0' + d.slice(3);
    return local.slice(0, 3) + ' ' + local.slice(3, 6) + ' ' + local.slice(6);
  }
  if (d.length === 10 && d.startsWith('05')) return d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6);
  if (d.length === 11) return d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7);
  return d;
}
function phoneHTML(p) {
  return '<bdi dir="ltr">' + esc(fmtPhone(p)) + '</bdi>';
}
function initials(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '؟';
  return (w[0][0] || '') + (w[1] ? w[1][0] : '');
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function digitsOnly(s) { return String(s || '').replace(/\D/g, ''); }
