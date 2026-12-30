/* =========================================================
   أدوات صغيرة بتستخدمها كل المسارات
   ========================================================= */

// خطأ بنبعته للواجهة برسالة عربية + كود حالة مناسب
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || null;
  }
}

// Express 4 مش بيمسك الأخطاء اللي بتحصل جوه دالة async،
// فبنلف الدالة بالغلاف ده عشان أي خطأ يوصل لميدلوير الأخطاء
function wrap(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

module.exports = { HttpError, wrap };
