/* =========================================================
   الدخول بجوجل (OAuth 2.0 — authorization code flow)
   مفيش أي مكتبة خارجية: طلبات fetch عادية على عناوين جوجل
   ========================================================= */
const config = require('../config');
const { HttpError } = require('../utils/http');

// ١) لينك صفحة جوجل اللي بيوافق منها المستخدم على حساباته
function authUrl(state) {
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: 'code',
    scope: config.google.scope,
    state: state,
    prompt: 'select_account',      // يخليه يختار الحساب كل مرة
    access_type: 'online'
  });
  return config.google.authUrl + '?' + params.toString();
}

// ٢) بنبدّل الكود اللي رجع من جوجل بـ access token
async function exchangeCode(code) {
  const body = new URLSearchParams({
    code: code,
    client_id: config.google.clientId,
    client_secret: config.google.clientSecret,
    redirect_uri: config.google.redirectUri,
    grant_type: 'authorization_code'
  });

  const res = await fetch(config.google.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body
  });

  if (!res.ok) {
    const detail = await res.text();
    console.error('[جوجل] فشل تبديل الكود:', res.status, detail.slice(0, 300));
    throw new HttpError(502, 'تعذر إكمال تسجيل الدخول مع جوجل');
  }

  const data = await res.json();
  if (!data.access_token) throw new HttpError(502, 'جوجل مكتبش access token');
  return data.access_token;
}

// ٣) بنجيب بيانات الحساب (الإيميل والاسم)
async function fetchProfile(accessToken) {
  const res = await fetch(config.google.userinfoUrl, {
    headers: { Authorization: 'Bearer ' + accessToken }
  });

  if (!res.ok) {
    console.error('[جوجل] فشل قراءة بيانات الحساب:', res.status);
    throw new HttpError(502, 'تعذر قراءة بيانات حساب جوجل');
  }

  const profile = await res.json();
  const email = String(profile.email || '').toLowerCase();

  if (!email) throw new HttpError(403, 'حساب جوجل مفيش فيه إيميل');
  // جوجل بيرجع email_verified=false لو الإيميل مش متأكد منه
  if (profile.email_verified === false) {
    throw new HttpError(403, 'إيميل حساب جوجل غير موثّق');
  }

  return {
    email: email,
    name: profile.name || email.split('@')[0],
    sub: profile.sub || null
  };
}

module.exports = { authUrl, exchangeCode, fetchProfile };
