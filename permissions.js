/* =========================================================
   الصلاحيات في مكان واحد
   كل صلاحية ليها قائمة الأدوار المسموح لها.
   لما النظام يكبر (CRM)، بتضيف سطر هنا ودور جديد،
   ومش محتاج تلمس المسارات ولا الواجهة.
   ========================================================= */

const PERMISSIONS = {
  // الميتنجات
  'meeting:create':  ['telesales', 'admin'],   // تسجيل ميتنج جديد
  'meeting:cancel':  ['telesales', 'admin'],   // إلغاء ميتنج (التيلي سيلز للي سجّله، الأدمن لأي واحد)
  'meeting:decide':  ['sales', 'admin'],       // قبول أو رفض
  'meeting:done':    ['sales', 'admin'],       // تعليمه «تم»
  'meeting:delete':  ['admin'],                // حذف ميتنج (الأدمن بس، ومفيش حد تاني خالص)
  'meeting:assign':  ['admin'],                // تصحيح «السيلز اللي هيدخل الميتنج» بعد التسجيل
  'meeting:brief':   ['telesales', 'sales', 'admin'],  // البريفين: التيلي سيلز بريفه والسيلز بريفه

  // ملفات العملاء (PDF) والمتابعة
  'file:upload':     ['telesales', 'sales', 'admin'],  // رفع PDF على ميتنج (بعد فحص إنه ميتنجه)
  'file:download':   ['telesales', 'sales', 'admin'],  // تنزيل الملفات (بعد نفس الفحص)
  'client:followup': ['telesales', 'sales', 'admin'],  // تغيير حالة متابعة العميل

  // المستخدمين
  'user:viewAll':    ['admin'],
  'user:manage':     ['admin'],                // إضافة أسماء، تغيير دور، إيقاف
  'user:approve':    ['admin'],                // الموافقة على طلبات الانضمام
  'user:reject':     ['admin'],

  // الشيت (كشف العملاء اللي اتقبلوا)
  'sheet:view':      ['telesales', 'sales', 'admin'],  // كل واحد بيشوف اللي يخصه (والأدمن الكل)

  // الإشعارات
  'notif:view':      ['telesales', 'sales', 'admin'],  // جرس التنبيهات: كل واحد بيشوف إشعاراته هو

  // السجل والفريق
  'log:viewAll':     ['sales', 'admin'],       // التيلي سيلز بيشوف ميتنجاته هو بس
  'team:view':       ['telesales', 'sales', 'admin']
};

// هل المستخدم عنده الصلاحية دي؟
function can(user, permission) {
  if (!user) return false;
  const allowed = PERMISSIONS[permission];
  if (!allowed) return false;                  // صلاحية مش معروفة = ممنوعة
  return allowed.includes(user.role);
}

// قائمة الصلاحيات بتاعة دور معيّن (مفيدة للواجهة بعدين)
function permissionsOf(role) {
  return Object.keys(PERMISSIONS).filter(p => PERMISSIONS[p].includes(role));
}

module.exports = { PERMISSIONS, can, permissionsOf };
