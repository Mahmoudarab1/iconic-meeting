/* =========================================================
   التعامل مع الأخطاء في مكان واحد
   كل خطأ بيطلع للواجهة بشكل JSON: { message: '...' }
   ========================================================= */
const { HttpError } = require('../utils/http');

// أي مسار مش موجود
function notFound(req, res) {
  res.status(404).json({ message: 'المسار المطلوب مش موجود' });
}

// كل الأخطاء بتوصل هنا في الآخر
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // أخطاء متوقعة (تحقق من بيانات، صلاحيات، مش موجود)
  if (err instanceof HttpError) {
    const body = { message: err.message };
    if (err.details && err.details.code) body.code = err.details.code;
    return res.status(err.status).json(body);
  }

  // جسم الطلب مش JSON صحيح
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'البيانات المرسلة غير صحيحة' });
  }

  // أي خطأ تاني: بنسجله في الكونسول وبنسيب رسالة عامة للواجهة
  console.error('[خطأ غير متوقع]', err);
  res.status(500).json({ message: 'حصل خطأ في السيرفر، جرّب تاني' });
}

module.exports = { notFound, errorHandler };
