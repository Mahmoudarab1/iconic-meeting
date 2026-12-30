/* =========================================================
   الاتصال بالسيرفر
   كل الطلبات بترجع JSON، ولو حصل خطأ بنرمي Error فيه رسالة عربية
   (الكوكي بتتبعت لوحدها لأنها نفس الموقع)
   ========================================================= */

// طلب واحد لأي مسار
async function apiFetch(path, options) {
  const opts = options || {};
  const config = {
    method: opts.method || 'GET',
    credentials: 'same-origin',
    headers: {}
  };
  if (opts.body !== undefined) {
    config.headers['Content-Type'] = 'application/json';
    config.body = JSON.stringify(opts.body);
  }

  const res = await fetch(path, config);
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (e) { data = null; }
  }

  if (!res.ok) {
    const err = new Error((data && data.message) || 'حصل خطأ، جرّب تاني');
    err.status = res.status;
    err.code = data && data.code;   // pending / rejected / inactive
    throw err;
  }
  return data;
}

// رفع ملف: بيتبعت FormData مش JSON، فمش بنستخدم apiFetch
async function apiUpload(path, formData) {
  const res = await fetch(path, { method: 'POST', credentials: 'same-origin', body: formData });
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  if (!res.ok) {
    const err = new Error((data && data.message) || 'مش قادرين نرفع الملف');
    err.status = res.status;
    throw err;
  }
  return data;
}

// تحويل كائن الفلاتر لـ query string
function qs(params) {
  return Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k]))
    .join('&');
}

const API = {
  /* --- الدخول --- */
  // الدخول نفسه بيحصل بتحويل الصفحة لـ /api/auth/google/start (مش طلب fetch)
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  me: () => apiFetch('/api/auth/me'),
  completeProfile: data => apiFetch('/api/auth/profile', { method: 'POST', body: data }),
  setTheme: theme => apiFetch('/api/auth/theme', { method: 'POST', body: { theme } }),
  setName: name => apiFetch('/api/auth/name', { method: 'PATCH', body: { name } }),

  /* --- الاجتماعات --- */
  meetings: () => apiFetch('/api/meetings'),
  createMeeting: data => apiFetch('/api/meetings', { method: 'POST', body: data }),
  salesReps: () => apiFetch('/api/meetings/sales-reps'),
  setSalesRep: (id, salesRepId) => apiFetch('/api/meetings/' + id + '/sales-rep', { method: 'PATCH', body: { salesRepId } }),
  accept: id => apiFetch('/api/meetings/' + id + '/accept', { method: 'POST' }),
  reject: (id, reason) => apiFetch('/api/meetings/' + id + '/reject', { method: 'POST', body: reason }),
  done: id => apiFetch('/api/meetings/' + id + '/done', { method: 'POST' }),
  cancel: id => apiFetch('/api/meetings/' + id + '/cancel', { method: 'POST' }),
  deleteMeeting: id => apiFetch('/api/meetings/' + id, { method: 'DELETE' }),
  saveBrief: (id, text, kind) => apiFetch('/api/meetings/' + id + '/brief', { method: 'PATCH', body: { text, kind } }),
  updateMeeting: (id, data) => apiFetch('/api/meetings/' + id, { method: 'PATCH', body: data }),
  uploadPhoto: (id, file) => {
    const fd = new FormData();
    fd.append('photo', file);
    return apiUpload('/api/users/' + id + '/photo', fd);
  },

  /* --- ملفات العملاء (PDF) + المتابعة --- */
  clients: status => apiFetch('/api/clients' + (status && status !== 'all' ? '?status=' + encodeURIComponent(status) : '')),
  uploadFile: (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiUpload('/api/meetings/' + id + '/files', fd);
  },
  deleteFile: id => apiFetch('/api/files/' + id, { method: 'DELETE' }),
  setFollowup: (id, status) => apiFetch('/api/meetings/' + id + '/followup', { method: 'PATCH', body: { status } }),

  /* --- الشيت (العملاء اللي اتقبلوا) --- */
  sheet: filters => apiFetch('/api/sheet?' + qs(filters || {})),
  sheetExportUrl: filters => '/api/sheet/export.csv?' + qs(filters || {}),

  /* --- الإشعارات (الجرس) --- */
  notifications: limit => apiFetch('/api/notifications' + (limit ? '?limit=' + limit : '')),
  notifCount: () => apiFetch('/api/notifications/count'),
  notifRead: ids => apiFetch('/api/notifications/read', { method: 'POST', body: { ids: ids } }),
  notifReadAll: () => apiFetch('/api/notifications/read-all', { method: 'POST' }),

  /* --- السجل والفريق --- */
  log: filters => apiFetch('/api/log?' + qs(filters)),
  exportUrl: filters => '/api/log/export.csv?' + qs(filters),
  team: () => apiFetch('/api/team'),

  /* --- المستخدمين (أدمن) --- */
  users: () => apiFetch('/api/users'),
  addRoster: (name, role) => apiFetch('/api/users', { method: 'POST', body: { name, role } }),
  removeRoster: id => apiFetch('/api/users/' + id, { method: 'DELETE' }),
  approveUser: (id, rosterId) => apiFetch('/api/users/' + id + '/approve', { method: 'POST', body: rosterId ? { rosterId } : {} }),
  rejectUser: id => apiFetch('/api/users/' + id + '/reject', { method: 'POST' }),
  releaseClaim: id => apiFetch('/api/users/' + id + '/release', { method: 'POST' }),
  updateUser: (id, changes) => apiFetch('/api/users/' + id, { method: 'PATCH', body: changes })
};
