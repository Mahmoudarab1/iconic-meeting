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
/* ---------- واتساب ---------- */
/* رقم واتساب بالصيغة الدولية اللي wa.me بيقبلها (من غير + ومن غير مسافات).
   الأرقام عندنا بتتخزن 9665xxxxxxxx أصلًا (src/utils/validate.js)،
   ولو وصلنا رقم قديم مكتوب 05xxxxxxxx أو 5xxxxxxxx بنحوّله هنا.
   بيرجع null لو الرقم مش سعودي ومش مكتوب دولي — ساعتها منعرضش الزرار
   أحسن ما نفتح محادثة على رقم غلط. */
function waNumber(p) {
  const saudi = saudiMobile(p);                       // 05xxxxxxxx / 5xxxxxxxx / 9665… → 9665xxxxxxxx
  if (saudi) return saudi;

  const d = digitsOnly(p);
  if (!d) return null;
  if (d.startsWith('00')) return d.slice(2);          // 00966… → 966…
  if (d.length >= 11 && d.length <= 15 && d[0] !== '0') return d;   // رقم دولي جاهز زي 2010…
  return null;                                        // رقم محلي مش سعودي — مش عارفين كود البلد
}

/* لينك المحادثة نفسه */
function waLink(p) {
  const n = waNumber(p);
  return n ? 'https://wa.me/' + n : null;
}

/* أيقونة واتساب (SVG inline — مش محتاجين أي ملف أو خط خارجي) */
const WA_ICON = '<svg width="13" height="13" viewBox="0 0 448 512" fill="currentColor" aria-hidden="true">'
  + '<path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/></svg>';

/* زرار واتساب جاهز — لو الرقم مش سليم بيرجع نص فاضي (مفيش زرار) */
function waButtonHTML(phone, cls) {
  const href = waLink(phone);
  if (!href) return '';
  return '<a class="wa-btn' + (cls ? ' ' + cls : '') + '" href="' + href + '"'
    + ' target="_blank" rel="noopener noreferrer" title="افتح محادثة واتساب مع العميل">'
    + WA_ICON + '<span>واتساب</span></a>';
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

/* صندوق الكتابة بيكبر مع اللي المستخدم بيكتبه
   (بدل ما يفضل صغير ويعمل سكرول جواه) */
function autoGrow(el) {
  if (!el) return;
  el.style.height = 'auto';
  const h = Math.min(el.scrollHeight + 2, 620);      // سقف بسيط عشان الصفحة ماتطولش أوي
  el.style.height = h + 'px';
  el.style.overflowY = el.scrollHeight > 620 ? 'auto' : 'hidden';
}
