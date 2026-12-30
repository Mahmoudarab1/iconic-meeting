/* =========================================================
   حماية المسارات: لازم تكون داخل، ولازم يكون دورك مسموح
   ========================================================= */
const { HttpError } = require('../utils/http');
const permissions = require('../auth/permissions');

// لازم يكون فيه جلسة سارية + حساب مقبول وموقوفش
function requireAuth(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'لازم تسجل دخول الأول'));

  if (req.user.status === 'rejected') {
    return next(new HttpError(403, 'طلب حسابك اترفض، كلم مدير النظام', { code: 'rejected' }));
  }
  if (req.user.status !== 'approved') {
    return next(new HttpError(403, 'حسابك في انتظار موافقة المدير', { code: 'pending' }));
  }
  if (!req.user.isActive) {
    return next(new HttpError(403, 'حسابك موقوف، كلم مدير النظام', { code: 'inactive' }));
  }

  next();
}

// لازم يكون دوره من الأدوار المسموحة
function requireRole(...roles) {
  return function checkRole(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'لازم تسجل دخول الأول'));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, 'الدور بتاعك مش مسموح له بالإجراء ده'));
    }
    next();
  };
}

// لازم يكون معاه صلاحية معيّنة (الصلاحيات كلها في src/auth/permissions.js)
function requirePermission(permission) {
  return function checkPermission(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'لازم تسجل دخول الأول'));
    if (!permissions.can(req.user, permission)) {
      return next(new HttpError(403, 'الدور بتاعك مش مسموح له بالإجراء ده'));
    }
    next();
  };
}

module.exports = { requireAuth, requireRole, requirePermission };
