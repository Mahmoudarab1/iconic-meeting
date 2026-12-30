/* =========================================================
   حماية بسيطة من محاولات الدخول المتكررة
   (في الذاكرة — بتتصفر مع ريستارت السيرفر، وده كافي لحجم فريق صغير)
   ========================================================= */
const { HttpError } = require('../utils/http');

const MAX_TRIES = 8;              // أقصى عدد محاولات
const WINDOW_MS = 10 * 60 * 1000; // خلال 10 دقايق
const tries = new Map();

function key(req, mobile) {
  return (req.ip || '') + '|' + mobile;
}

// بنناديها قبل التحقق من كلمة السر
function check(req, mobile) {
  const k = key(req, mobile);
  const now = Date.now();
  const entry = tries.get(k);

  if (!entry || entry.resetAt <= now) {
    tries.set(k, { count: 0, resetAt: now + WINDOW_MS });
    return;
  }
  if (entry.count >= MAX_TRIES) {
    throw new HttpError(429, 'محاولات دخول كتير، استنى 10 دقايق وجرّب تاني');
  }
}

// بنناديها لما المحاولة تفشل
function fail(req, mobile) {
  const k = key(req, mobile);
  const entry = tries.get(k) || { count: 0, resetAt: Date.now() + WINDOW_MS };
  entry.count += 1;
  tries.set(k, entry);
}

// بنناديها لما الدخول ينجح
function reset(req, mobile) {
  tries.delete(key(req, mobile));
}

module.exports = { check, fail, reset };
