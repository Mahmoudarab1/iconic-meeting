/* =========================================================
   التطبيق: الحالة + الدخول بجوجل + الأحداث + التشغيل
   الترتيب: الحالة → أدوات صغيرة → الدخول وشاشة الانتظار
            → تحميل البيانات → الأفعال → منتقي التاريخ والوقت
            → شيت الرفض → الأحداث
   ========================================================= */

/* ---------- الحالة (كل حاجة الواجهة محتاجاها) ---------- */
const state = {
  user: null,          // المستخدم اللي داخل دلوقتي
  meetings: [],        // الاجتماعات اللي هو مسموح له يشوفها
  team: [],            // إحصائيات الفريق
  users: [],           // المستخدمين (للأدمن)
  roster: [],          // قائمة الفريق المتوقع (أسماء لسه مسجّلتش دخول)
  clients: [],         // العملاء اللي عندهم ملفات PDF
  editId: null,        // الميتنج اللي بيتعدل دلوقتي (null = ميتنج جديد)
  salesReps: [],       // السيلز اللي يقدروا ياخدوا الميتنج (فورم ميتنج جديد)
  ui: {                // حالة الواجهة (مش محفوظة)
    view: 'telesales',
    salesFilter: 'all',
    logFilter: 'all',
    logMonth: 'all',
    logMember: 'all',
    logPage: 1,
    clientFilter: 'all',
    sheetMonth: 'all',
    sheetPage: 1,
    panels: {},          // اللوحات المفتوحة دلوقتي (بريف / ملفات) — كل واحدة بمفتاح
    openCards: {},       // كروت الميتنجات المفتوحة (بيبان فيها البريف والملفات)
    cardMenu: null,      // قايمة الأفعال الصغيرة المفتوحة: { id, top, left }
    search: ''
  },
  log: { items: [], total: 0, page: 1, pages: 1, pageSize: 10, counts: {}, months: [], members: [] },
  // الشيت: العملاء اللي اتقبلوا
  sheet: { items: [], total: 0, allTotal: 0, page: 1, pages: 1, pageSize: 20, months: [] },
  form: { client: '', phone: '', company: '', date: '', time: '', note: '', salesRep: '' },
  reject: { id: null, reason: '', text: '' },
  // الإشعارات: القائمة + عدد اللي لسه مقروءش + هل اللوحة مفتوحة
  notif: { items: [], unread: 0, open: false }
};

let calView = null;      // الشهر المعروض في التقويم
let notifTimer = null;   // بيحدّث عدد الإشعارات كل دقيقة
let toastTimer = null;
let searchTimer = null;
let waitTimer = null;    // بيحدّث حالة الحساب اللي مستني الموافقة

/* ---------- أدوات صغيرة ---------- */

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function setErr(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (msg) { el.textContent = msg; el.hidden = false; } else { el.hidden = true; }
}

// أي خطأ من السيرفر: 401 = مفيش جلسة، 403 بكود = الحساب مش مسموح له
function handleError(err) {
  if (err && err.status === 401) {
    showLogin();
    return;
  }
  if (err && err.status === 403 && err.code) {
    refreshSession();
    return;
  }
  toast((err && err.message) || 'حصل خطأ، جرّب تاني');
}

// الشاشة الافتراضية حسب الدور
function defaultView() {
  return state.user && state.user.role === 'telesales' ? 'telesales' : 'sales';
}

/* ---------- وضع الشكل (فاتح / غامق) ---------- */
const ICON_SUN = '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>';
const ICON_MOON = '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>';

// نطبق الوضع على الصفحة + نظبط الزرار (أيقونة + اسم بالعربي)
function applyTheme(theme) {
  const light = theme === 'light';
  document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');

  document.querySelectorAll('[data-action="toggle-theme"]').forEach(btn => {
    const label = light ? 'وضع غامق' : 'وضع فاتح';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    const svg = btn.querySelector('svg');
    if (svg) svg.innerHTML = light ? ICON_MOON : ICON_SUN;
  });
}

// الوضع الحالي من الصفحة
function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

// التبديل: بيتحفظ على الجهاز فورًا، وعلى الحساب لو داخل
async function toggleTheme() {
  const next = currentTheme() === 'light' ? 'dark' : 'light';
  applyTheme(next);

  try { localStorage.setItem('iconic-theme', next); } catch (e) { /* مش مشكلة */ }

  if (state.user) {
    try { await API.setTheme(next); } catch (e) { /* الشكل اتغير محليًا على الأقل */ }
  }
}

// زرار الشكل في هيدر الموبايل بتاع كل شاشة (مرة واحدة لكل شاشة)
function ensureThemeButtons() {
  document.querySelectorAll('.mhead, .login-inner').forEach(head => {
    if (head.querySelector('[data-action="toggle-theme"]')) return;
    const btn = document.createElement('button');
    btn.className = 'theme-btn';
    btn.setAttribute('data-action', 'toggle-theme');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">'
      + (currentTheme() === 'light' ? ICON_MOON : ICON_SUN) + '</svg>';
    head.appendChild(btn);
  });
  applyTheme(currentTheme());
}

/* ---------- الإشعارات (الجرس) ----------
   العدد بيتقرا من السيرفر (مش من الحالة المحلية)، عشان يبقى صح
   على أي جهاز. بنحدّث الشارة بس، من غير إعادة رسم الصفحة. */

async function refreshNotifCount() {
  if (!state.user) return;
  try {
    const res = await API.notifCount();
    state.notif.unread = res.unread || 0;
    updateBellBadges();
    if (state.notif.open) renderNotifPanel();
  } catch (e) {
    // لو الشبكة وقعت مش بنزعّج المستخدم — هنجرّب تاني في الدورة الجاية
  }
}

// بنفتح اللوحة: بنجيب القائمة الكاملة، وبعدها بنرسم
async function openNotif() {
  state.notif.open = true;
  const panel = document.getElementById('notifPanel');
  panel.hidden = false;

  // مكان اللوحة على الديسكتوب: تحت زرار الجرس اللي اتضغط
  // (بنستخدم left/right الفيزيائية مش inset-inline، عشان الاتجاه في RTL بيتعكس)
  const btn = document.querySelector('.topbar [data-action="bell"]');
  if (btn && window.innerWidth >= 1100) {
    const r = btn.getBoundingClientRect();
    const width = panel.offsetWidth || 380;
    const left = Math.min(Math.max(12, Math.round(r.right - width)), window.innerWidth - width - 12);
    panel.style.top = Math.round(r.bottom + 8) + 'px';
    panel.style.left = left + 'px';
    panel.style.right = 'auto';
  } else {
    panel.style.top = '';
    panel.style.left = '';
    panel.style.right = '';
  }

  try {
    const res = await API.notifications(30);
    state.notif.items = res.items || [];
    state.notif.unread = res.unread || 0;
  } catch (err) {
    handleError(err);
  }
  renderNotifPanel();
  updateBellBadges();
}

function closeNotif() {
  state.notif.open = false;
  const panel = document.getElementById('notifPanel');
  if (panel) panel.hidden = true;
}

// فتح الإشعار: بنعلّمه مقروء، وبعدها بنروح للميتنج نفسه
async function openNotifItem(id, meetingId) {
  const item = (state.notif.items || []).find(n => n.id === Number(id));
  closeNotif();

  if (item && !item.read) {
    item.read = true;
    try {
      const res = await API.notifRead([item.id]);
      state.notif.unread = res.unread || 0;
    } catch (e) {
      // لو فشل التعليم، العدد هيتصحّح في التحديث الجاي
    }
    updateBellBadges();
  }

  const m = meetingId ? state.meetings.find(x => x.id === Number(meetingId)) : null;
  if (m) {
    const view = state.user.role === 'telesales' ? 'telesales' : 'sales';
    if (state.ui.view !== view) { go(view); }
    flashMeeting(m.id);
  } else {
    // الميتنج اتحذف أو مش متاح للمستخدم ده — بنفتح القايمة العادية
    go(defaultView());
    toast('الإشعار ده مش مرتبط بميتنج متاح');
  }
}

// بنعلّم الميتنج بلون خفيف وننزل عليه، عشان المستخدم يشوفه على طول
function flashMeeting(meetingId) {
  setTimeout(() => {
    const card = document.querySelector('.mcard[data-id="' + meetingId + '"]');
    if (!card) return;
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    card.classList.add('flash');
    setTimeout(() => card.classList.remove('flash'), 2200);
  }, 60);
}

async function readAllNotif() {
  try {
    await API.notifReadAll();
    (state.notif.items || []).forEach(n => { n.read = true; });
    state.notif.unread = 0;
    renderNotifPanel();
    updateBellBadges();
  } catch (err) { handleError(err); }
}

// التحديث الدوري: كل دقيقة، وبس لو التاب مفتوح
function startNotifPolling() {
  stopNotifPolling();
  notifTimer = setInterval(() => {
    if (document.visibilityState === 'visible') refreshNotifCount();
  }, 60000);
}

function stopNotifPolling() {
  if (notifTimer) { clearInterval(notifTimer); notifTimer = null; }
}

/* ---------- شاشات الدخول ---------- */

function hideScreens() {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-wait').classList.add('hidden');
  document.getElementById('screen-profile').classList.add('hidden');
}

/* ---------- شاشة إكمال البيانات (أول دخول بس) ----------
   الاسم إنجليزي على جزئين + اختيار الشغل، وبعدها الحساب بيروح لانتظار الموافقة. */
let profileRole = '';

function showProfile(user) {
  state.user = null;
  stopWaiting();
  document.getElementById('shell').classList.add('hidden');
  hideScreens();
  document.getElementById('screen-profile').classList.remove('hidden');
  ensureThemeButtons();

  // لو جوجل باعت اسم، بنقسمه كبداية (المستخدم يقدر يعدله)
  const parts = String(user.name || '').trim().split(/\s+/);
  document.getElementById('pFirst').value = user.firstName || parts[0] || '';
  document.getElementById('pLast').value = user.lastName || (parts.length > 1 ? parts.slice(1).join(' ') : '');
  setErr('errFirst', '');
  setErr('errLast', '');
  setErr('errProfile', '');
  selectRole(user.role === 'sales' ? 'sales' : 'telesales');
}

// اختيار الشغل: بيحدد الكارت المختار
function selectRole(role) {
  profileRole = role;
  document.querySelectorAll('#rolePick .role-card').forEach(b => {
    b.classList.toggle('on', b.dataset.role === role);
  });
}

// إرسال البيانات
async function saveProfile(e) {
  if (e) e.preventDefault();
  setErr('errFirst', '');
  setErr('errLast', '');
  setErr('errProfile', '');

  const first = document.getElementById('pFirst').value.trim();
  const last = document.getElementById('pLast').value.trim();

  if (!first) return setErr('errFirst', 'الاسم الأول مطلوب');
  if (!/^[A-Za-z][A-Za-z' -]{1,19}$/.test(first)) return setErr('errFirst', 'حروف إنجليزية بس');
  if (!last) return setErr('errLast', 'اسم العائلة مطلوب');
  if (!/^[A-Za-z][A-Za-z' -]{1,19}$/.test(last)) return setErr('errLast', 'حروف إنجليزية بس');
  if (!profileRole) return setErr('errProfile', 'اختار تيلي سيلز أو سيلز');

  try {
    await API.completeProfile({ firstName: first, lastName: last, role: profileRole });
    await refreshSession(true);       // بيرجع يعرض شاشة الانتظار
  } catch (err) {
    setErr('errProfile', (err && err.message) || 'حصل خطأ، جرّب تاني');
  }
}

function stopWaiting() {
  clearInterval(waitTimer);
  waitTimer = null;
}

function showLogin() {
  state.user = null;
  stopWaiting();
  stopNotifPolling();            // مفيش مستخدم = مفيش تحديث إشعارات
  closeNotif();
  document.getElementById('shell').classList.add('hidden');
  hideScreens();
  document.getElementById('screen-login').classList.remove('hidden');
  ensureThemeButtons();          // زرار الوضع في شاشة الدخول
}

// شاشة الانتظار: مستني موافقة / مرفوض / موقوف
function showWait(user) {
  state.user = null;
  document.getElementById('shell').classList.add('hidden');
  hideScreens();
  document.getElementById('screen-wait').classList.remove('hidden');
  ensureThemeButtons();

  const icon = document.getElementById('waitIcon');
  const title = document.getElementById('waitTitle');
  const text = document.getElementById('waitText');

  if (user.status === 'rejected') {
    icon.classList.add('bad');
    title.textContent = 'طلب حسابك اترفض';
    text.textContent = 'مش مسموح لك بالدخول للنظام دلوقتي. كلم أدمن النظام لو في حاجة اتغيرت.';
  } else if (user.isActive === false) {
    icon.classList.add('bad');
    title.textContent = 'حسابك موقوف';
    text.textContent = 'الحساب موجود بس موقوف حاليًا. كلم أدمن النظام عشان يتشغّل تاني.';
  } else {
    icon.classList.remove('bad');
    title.textContent = 'حسابك في انتظار موافقة المدير';
    text.textContent = 'طلبك وصل، وهتقدر تدخل أول ما المدير يوافق عليه.';
  }

  document.getElementById('waitAvatar').textContent = initials(user.name);
  document.getElementById('waitName').textContent = user.name;
  document.getElementById('waitEmail').textContent = user.email || '';

  // كل ٢٠ ثانية بنسأل السيرفر لو الحساب اتوافق عليه
  stopWaiting();
  waitTimer = setInterval(() => refreshSession(true), 20000);
}

// بنسأل السيرفر: مين داخل وحالته إيه، وبعدين نعرض الشاشة المناسبة
async function refreshSession(silent) {
  try {
    const res = await API.me();
    const user = res.user;

    if (!user) { showLogin(); return; }
    // لسه مكمّلش الاسم والدور؟ بنسأله الأول (مرة واحدة في العمر)
    if (!user.profileDone && user.status !== 'rejected') { showProfile(user); return; }
    if (user.status !== 'approved' || !user.isActive) { showWait(user); return; }

    state.user = user;
    stopWaiting();

    // وضع الشكل: الحساب هو المصدر (عشان يفضل معاه على أي جهاز)
    if (user.theme) {
      applyTheme(user.theme);
      try { localStorage.setItem('iconic-theme', user.theme); } catch (e) { /* مش مشكلة */ }
    }

    await enterApp(silent);
  } catch (err) {
    if (!silent) toast('مش قادر أوصل للسيرفر، جرّب تاني');
  }
}

async function doLogout() {
  try { await API.logout(); } catch (e) { /* حتى لو فشل، بنرجع لشاشة الدخول */ }
  stopNotifPolling();
  closeNotif();
  state.notif = { items: [], unread: 0, open: false };
  updateBellBadges();
  showLogin();
}

async function enterApp(silent) {
  hideScreens();
  document.getElementById('shell').classList.remove('hidden');

  state.ui.view = defaultView();
  state.ui.salesFilter = 'all';
  state.ui.logFilter = 'all';
  state.ui.logMonth = 'all';
  state.ui.logMember = 'all';
  state.ui.logPage = 1;
  state.ui.search = '';
  document.getElementById('globalSearch').value = '';

  await refreshAll();
  startNotifPolling();

  // أول ما الأدمن يدخل وفيه طلبات انضمام، بنفتحله شاشة المستخدمين على طول
  const pending = state.user.role === 'admin'
    ? (state.users || []).filter(u => u.status === 'pending').length
    : 0;

  if (!silent && pending > 0) {
    state.ui.view = 'admin';
    renderAll();
    toast('عندك ' + pending + ' طلب انضمام مستني موافقتك');
    return;
  }

  if (!silent) {
    toast('أهلاً ' + state.user.name + '، ' +
      (state.user.role === 'telesales' ? 'دي اجتماعاتك' : 'دي الاجتماعات الواردة'));
  }
}

/* ---------- تحميل البيانات ---------- */

async function loadLog() {
  state.log = await API.log({
    status: state.ui.logFilter,
    month: state.ui.logMonth,
    member: state.ui.logMember,
    q: state.ui.search,
    page: state.ui.logPage,
    pageSize: 10
  });
  state.ui.logPage = state.log.page;
}

// بنجيب كل حاجة محتاجينها مرة واحدة، وبعدين نرسم
// تحميل الشيت (العملاء اللي اتقبلوا) — بيتنادى بس لما تفتح الشاشة
async function loadSheet() {
  state.sheet = await API.sheet({
    month: state.ui.sheetMonth,
    q: state.ui.search,
    page: state.ui.sheetPage,
    pageSize: 20
  });
  state.ui.sheetPage = state.sheet.page;
}

// تحميل قائمة العملاء (مع الفلتر)
async function loadClients() {
  const res = await API.clients(state.ui.clientFilter);
  state.clients = res.items || [];
  renderAll();
}

// فتح اختيار ملف PDF ورفعه على الميتنج
function pickFile(meetingId) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/pdf,.pdf';

  input.onchange = async function () {
    const file = input.files && input.files[0];
    if (!file) return;

    // فحص سريع قبل الرفع (السيرفر بيفحص كمان)
    if (!/\.pdf$/i.test(file.name)) { toast('الملفات المسموحة PDF بس'); return; }
    if (file.size > 10 * 1024 * 1024) { toast('الملف أكبر من 10 ميجا'); return; }

    try {
      toast('بنرفع الملف...');
      await API.uploadFile(meetingId, file);
      await refreshAll();
      if (state.ui.view === 'clients') await loadClients();
      renderAll();
      toast('اترفع الملف ✓');
    } catch (err) { handleError(err); }
  };

  input.click();
}

// حذف ملف PDF
async function removeFile(fileId) {
  if (!window.confirm('تحذف الملف ده؟')) return;
  try {
    await API.deleteFile(fileId);
    await refreshAll();
    if (state.ui.view === 'clients') await loadClients();
    renderAll();
    toast('اتحذف الملف');
  } catch (err) { handleError(err); }
}

// فتح وقفل تفاصيل الكارت (البريف والملفات)
function toggleCard(meetingId) {
  if (!state.ui.openCards) state.ui.openCards = {};
  state.ui.openCards[meetingId] = !state.ui.openCards[meetingId];
  state.ui.cardMenu = null;
  renderAll();
}

// فتح قايمة الأفعال الصغيرة تحت الزرار بالظبط
function openCardMenu(meetingId, btn) {
  const r = btn.getBoundingClientRect();
  const width = 176;
  // نخليها جوه الشاشة مهما كان مكان الزرار
  const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
  state.ui.cardMenu = { id: meetingId, top: Math.round(r.bottom + 6), left: Math.round(left) };
  renderAll();
}

function closeCardMenu() {
  if (!state.ui.cardMenu) return;
  state.ui.cardMenu = null;
  renderAll();
}

// حفظ بريف العميل (السيلز بعد الاجتماع)
async function saveBrief(meetingId, kind) {
  const box = document.getElementById('brief-' + kind + '-' + meetingId);
  if (!box) return;
  try {
    await API.saveBrief(meetingId, box.value, kind);
    // بعد الحفظ نقفل اللوحة، فيرجع البريف يظهر كنص مقروء
    if (state.ui.panels) delete state.ui.panels['brief-' + kind + '-' + meetingId];
    await refreshAll();
    renderAll();
    toast('اتحفظ البريف ✓');
  } catch (err) { handleError(err); }
}

// رفع صورة المستخدم (أدمن)
function pickUserPhoto(userId) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp';

  input.onchange = async function () {
    const file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast('الصورة أكبر من ٥ ميجا'); return; }

    try {
      toast('بنرفع الصورة...');
      await API.uploadPhoto(userId, file);
      await refreshAll();
      if (state.user && state.user.id === userId) await refreshSession(true);
      renderAll();
      toast('اتحفظت الصورة ✓');
    } catch (err) { handleError(err); }
  };

  input.click();
}

// تبديل صلاحية الأدمن (أكتر من أدمن مسموح)
async function toggleAdmin(userId, currentRole) {
  const makeAdmin = currentRole !== 'admin';
  if (!window.confirm(makeAdmin ? 'تدّيه صلاحية أدمن كاملة؟' : 'تشيل صلاحية الأدمن من الحساب ده؟')) return;

  try {
    await API.updateUser(userId, { role: makeAdmin ? 'admin' : 'sales' });
    await refreshAll();
    renderAll();
    toast(makeAdmin ? 'بقى أدمن ✓' : 'اتشالت صلاحية الأدمن');
  } catch (err) { handleError(err); }
}

// تغيير حالة متابعة العميل
async function changeFollowup(meetingId, status) {
  try {
    await API.setFollowup(meetingId, status);
    await loadClients();
    toast('اتحدثت المتابعة');
  } catch (err) { handleError(err); }
}

async function refreshAll() {
  // قائمة السيلز محتاجها التيلي سيلز (فورم الميتنج) والأدمن (تصحيح السيلز بعدين)
  const wantUsers = state.user.role === 'admin';
  const wantReps = state.user.role === 'telesales' || state.user.role === 'admin';

  const jobs = [API.meetings(), API.log({
    status: state.ui.logFilter,
    month: state.ui.logMonth,
    member: state.ui.logMember,
    q: state.ui.search,
    page: state.ui.logPage,
    pageSize: 10
  }), API.team()];

  if (wantUsers) jobs.push(API.users());
  if (wantReps) jobs.push(API.salesReps());

  const results = await Promise.all(jobs);

  state.meetings = results[0].items;
  state.log = results[1];
  state.ui.logPage = state.log.page;
  state.team = results[2].members;

  let next = 3;
  if (wantUsers) {
    const usersRes = results[next++];
    state.users = usersRes.users;
    state.roster = usersRes.roster || [];
  }
  if (wantReps) state.salesReps = results[next++].reps || [];

  renderAll();

  // عدد الإشعارات بيتحدّث في الخلفية — مش بيستنى قائمة الميتنجات
  refreshNotifCount();
}

/* ---------- التنقل ---------- */

function go(view) {
  if (view === 'home' || view === 'back') view = defaultView();
  if (view === 'admin' && state.user.role !== 'admin') return;

  state.ui.view = view;
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (view === 'log') {
    loadLog().then(renderAll).catch(handleError);
    return;
  }
  if (view === 'clients') {
    loadClients().catch(handleError);
    return;
  }
  if (view === 'sheet') {
    loadSheet().then(renderAll).catch(handleError);
    return;
  }
  renderAll();
}

/* ---------- أفعال السيلز ---------- */

async function acceptMeeting(id) {
  try {
    const res = await API.accept(id);
    toast('تم قبول ميتنج ' + (res.meeting.company || res.meeting.client));
    await refreshAll();
  } catch (err) { handleError(err); }
}

async function markDone(id) {
  try {
    await API.done(id);
    toast('تم تعليم الميتنج كـ «تم»');
    await refreshAll();
  } catch (err) { handleError(err); }
}

async function cancelMeeting(id) {
  const m = state.meetings.find(x => x.id === id);
  if (!m) return;
  if (!confirm('تأكيد إلغاء ميتنج ' + (m.company || m.client) + '؟')) return;
  try {
    await API.cancel(id);
    toast('تم إلغاء الميتنج');
    await refreshAll();
  } catch (err) { handleError(err); }
}

// حذف ميتنج (الأدمن بس)
async function deleteMeeting(id) {
  const m = state.meetings.find(x => x.id === id) || state.log.items.find(x => x.id === id);
  if (!m) return;
  if (!confirm('حذف ميتنج ' + (m.company || m.client) + ' نهائيًا؟ سجل تغييراته هيتمسح معاه.')) return;
  try {
    await API.deleteMeeting(id);
    toast('تم حذف الميتنج');
    await refreshAll();
  } catch (err) { handleError(err); }
}

/* ---------- شيت الرفض ---------- */

function openReject(id) {
  const m = state.meetings.find(x => x.id === id);
  if (!m) return;
  state.reject = { id: id, reason: '', text: '' };
  document.getElementById('sheetSub').innerHTML =
    esc(m.company || m.client) + ' · ' + esc(m.client) + ' · <bdi>' + dayLabel(m.date) + '</bdi> · ' + timeHTML(m.time);
  document.getElementById('rejectText').value = '';
  document.getElementById('rejectErr').classList.add('hidden');
  renderReasonChips();
  document.getElementById('backdrop').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function renderReasonChips() {
  document.getElementById('reasonChips').innerHTML = REASONS.map(r =>
    '<button type="button" class="rchip' + (state.reject.reason === r ? ' on' : '') + '" data-reason="' + r + '">' + r + '</button>'
  ).join('');
}

function closeReject() {
  document.getElementById('backdrop').classList.add('hidden');
  document.body.style.overflow = '';
}

async function confirmReject() {
  const text = document.getElementById('rejectText').value.trim();
  if (!state.reject.reason && !text) {
    document.getElementById('rejectErr').classList.remove('hidden');
    return;
  }
  try {
    await API.reject(state.reject.id, { chip: state.reject.reason, text: text });
    closeReject();
    toast('تم رفض الميتنج');
    await refreshAll();
  } catch (err) { handleError(err); }
}

/* ---------- شاشة ميتنج جديد ---------- */

function openNewForm() {
  state.editId = null;
  state.form = { client: '', phone: '', company: '', date: todayISO(), time: '', note: '', salesRep: '' };
  document.getElementById('fClient').value = '';
  document.getElementById('fPhone').value = '';
  document.getElementById('fCompany').value = '';
  document.getElementById('fNote').value = '';
  document.getElementById('fSalesRep').value = '';
  ['errClient', 'errPhone2', 'errDate', 'errTime'].forEach(id => setErr(id, ''));
  document.getElementById('dateBtn').classList.remove('invalid');
  document.getElementById('timeBtn').classList.remove('invalid');
  syncFormPickers();
  go('new');
}

// تعديل ميتنج سجّله التيلي سيلز (طالما لسه جديد)
function openEdit(id) {
  const m = state.meetings.find(x => x.id === Number(id));
  if (!m) return;

  state.editId = m.id;
  state.form = {
    client: m.client || '',
    phone: m.phone || '',
    company: m.company || '',
    date: m.date || '',
    time: m.time || '',
    note: m.note || '',
    salesRep: m.salesRep ? String(m.salesRep.id) : ''
  };

  document.getElementById('fClient').value = state.form.client;
  document.getElementById('fPhone').value = state.form.phone;
  document.getElementById('fCompany').value = state.form.company;
  document.getElementById('fNote').value = state.form.note;
  ['errClient', 'errPhone2', 'errDate', 'errTime'].forEach(x => setErr(x, ''));
  go('new');
}

function syncFormPickers() {
  const dv = document.getElementById('dateVal');
  if (state.form.date) {
    const d = parseISO(state.form.date);
    dv.textContent = d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
    dv.classList.remove('ph');
  } else {
    dv.textContent = 'اختار التاريخ';
    dv.classList.add('ph');
  }

  const tv = document.getElementById('timeVal');
  if (state.form.time) {
    tv.innerHTML = timeHTML(state.form.time);
    tv.classList.remove('ph');
  } else {
    tv.textContent = 'اختار الوقت';
    tv.classList.add('ph');
  }

  document.getElementById('noteCount').textContent = document.getElementById('fNote').value.length;
}

function renderNewForm() {
  const editing = !!state.editId;
  const t = document.getElementById('formTitle');
  const tm = document.getElementById('formTitleM');
  const sub = document.getElementById('formSub');
  const btn = document.getElementById('formSubmit');
  if (t) t.textContent = editing ? 'تعديل الميتنج' : 'ميتنج جديد';
  if (tm) tm.textContent = editing ? 'تعديل الميتنج' : 'ميتنج جديد';
  if (sub) sub.textContent = editing
    ? 'عدّل بيانات الميتنج، والتعديل بيوصل للسيلز على طول'
    : 'سجّل بيانات العميل والميعاد، وهيظهر للسيلز على طول';
  if (btn) btn.textContent = editing ? 'حفظ التعديل' : 'حفظ الميتنج';

  syncFormPickers();
  renderSalesRepSelect();
}

// قائمة السيلز في فورم الميتنج.
// لو مفيش سيلز في النظام، الحقل بيتقفل ويظهر تنبيه بدل ما الفورم يبوظ.
function renderSalesRepSelect() {
  const el = document.getElementById('fSalesRep');
  if (!el) return;

  const reps = state.salesReps || [];
  el.innerHTML = '<option value="">غير محدد</option>'
    + reps.map(r => '<option value="' + r.id + '"'
      + (String(state.form.salesRep) === String(r.id) ? ' selected' : '') + '>'
      + esc(r.name) + '</option>').join('');
  el.disabled = reps.length === 0;

  const hint = document.getElementById('salesRepHint');
  if (hint) {
    hint.hidden = reps.length > 0;
    hint.textContent = 'مفيش سيلز متاح دلوقتي — الأدمن يضيفه من شاشة المستخدمين.';
  }
}

async function saveMeeting(e) {
  e.preventDefault();

  const client = document.getElementById('fClient').value.trim();
  const phone = saudiMobile(document.getElementById('fPhone').value);   // الشكل الموحّد 9665xxxxxxxx
  const company = document.getElementById('fCompany').value.trim();
  const note = document.getElementById('fNote').value.trim();

  let ok = true;
  const fail = (errId, msg, inputId) => {
    setErr(errId, msg);
    if (inputId) document.getElementById(inputId).classList.add('invalid');
    ok = false;
  };

  if (client.length < 2) fail('errClient', 'اكتب اسم العميل', 'fClient'); else setErr('errClient', '');
  if (!phone) {
    fail('errPhone2', digitsOnly(document.getElementById('fPhone').value)
      ? 'اكتب رقم سعودي صحيح (مثال: 0512345678)'
      : 'اكتب رقم الموبايل', 'fPhone');
  } else setErr('errPhone2', '');
  if (!state.form.date) { setErr('errDate', 'اختار تاريخ الميتنج'); document.getElementById('dateBtn').classList.add('invalid'); ok = false; } else setErr('errDate', '');
  if (!state.form.time) { setErr('errTime', 'اختار وقت الميتنج'); document.getElementById('timeBtn').classList.add('invalid'); ok = false; } else setErr('errTime', '');

  if (!ok) { toast('راجع البيانات الناقصة'); return; }

  try {
    const payload = {
      client: client,
      phone: phone,
      salesRepId: state.form.salesRep ? Number(state.form.salesRep) : null,
      company: company,
      date: state.form.date,
      time: state.form.time,
      note: note
    };

    const wasEdit = !!state.editId;
    const res = wasEdit
      ? await API.updateMeeting(state.editId, payload)
      : await API.createMeeting(payload);

    state.editId = null;
    state.ui.view = 'telesales';
    await refreshAll();

    // بنودي المستخدم على الكارت الجديد عشان يشوفه على طول
    setTimeout(() => {
      const card = document.querySelector('#telList .mcard[data-id="' + res.meeting.id + '"]');
      if (card) {
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
        card.classList.add('flash');
      }
    }, 80);

    toast(wasEdit ? 'تم تعديل الميتنج' : 'تم حفظ الميتنج، هيوصل للسيلز على طول');
  } catch (err) {
    handleError(err);
  }
}

/* ---------- شاشة المستخدمين (أدمن) ---------- */

async function approveUser(id) {
  // لو الأدمن اختار اسم من قائمة الفريق المتوقع، بنربط الحساب بيه
  const link = document.querySelector('[data-role-link][data-id="' + id + '"]');
  const rosterId = link && link.value ? Number(link.value) : null;

  try {
    const res = await API.approveUser(id, rosterId);
    toast('تمت الموافقة على ' + res.user.name);
    await refreshAll();
  } catch (err) { handleError(err); }
}

async function rejectUser(id) {
  const u = state.users.find(x => x.id === id);
  if (!u) return;
  if (!confirm('تأكيد رفض طلب ' + u.name + '؟ مش هيقدر يدخل النظام.')) return;
  try {
    await API.rejectUser(id);
    toast('تم رفض الطلب');
    await refreshAll();
  } catch (err) { handleError(err); }
}

// فك ربط اسم بحساب جوجل غلط
async function releaseClaim(id) {
  const r = state.roster.find(x => x.id === id);
  if (!r) return;
  if (!confirm('فك ربط ' + r.name + ' بحساب ' + (r.email || '') + '؟ هيرجع «لم يسجّل بعد».')) return;
  try {
    await API.releaseClaim(id);
    toast('تم فك الربط');
    await refreshAll();
  } catch (err) { handleError(err); }
}

// إضافة اسم لقائمة الفريق المتوقع
async function addRosterEntry() {
  const nameEl = document.getElementById('rosterName');
  const roleEl = document.getElementById('rosterRole');
  if (!nameEl || !roleEl) return;

  const name = nameEl.value.trim();
  if (name.length < 2) { toast('اكتب اسم الشخص'); return; }

  try {
    await API.addRoster(name, roleEl.value);
    nameEl.value = '';
    toast('تمت إضافة ' + name + ' للقائمة');
    await refreshAll();
  } catch (err) { handleError(err); }
}

// مسح اسم لسه مسجّلش دخول
async function removeRoster(id) {
  const u = state.roster.find(x => x.id === id);
  if (!u) return;
  if (!confirm('مسح اسم ' + u.name + ' من القائمة؟')) return;
  try {
    await API.removeRoster(id);
    toast('تم المسح');
    await refreshAll();
  } catch (err) { handleError(err); }
}

// الأدمن بيصحّح السيلز المسؤول عن ميتنج بعد ما اتسجل
async function changeSalesRep(id, value) {
  try {
    await API.setSalesRep(id, value ? Number(value) : null);
    toast('تم تحديث السيلز المسؤول');
    await refreshAll();
  } catch (err) { handleError(err); }
}

async function changeUserRole(id, role) {
  try {
    await API.updateUser(id, { role: role });
    toast('تم تغيير الدور');
    await refreshAll();
  } catch (err) { handleError(err); }
}

/* ---------- اسم المستخدم: بيغيّره هو بنفسه ---------- */

function editMyName() {
  state.ui.nameEdit = true;
  renderSettings();
}

function cancelMyName() {
  state.ui.nameEdit = false;
  renderSettings();
}

async function saveMyName() {
  const input = document.getElementById('myNameInput');
  const name = ((input && input.value) || '').trim();
  if (name.length < 3) { toast('اكتب اسمك بالكامل'); return; }
  try {
    const res = await API.setName(name);
    state.user = Object.assign({}, state.user, { name: res.user.name });
    state.ui.nameEdit = false;
    await refreshAll();
    toast('تم تغيير اسمك');
  } catch (err) { handleError(err); }
}

/* ---------- تعديل بيانات مستخدم (أدمن) ---------- */

function editUser(id) {
  const u = (state.users || []).find(x => x.id === id);
  if (!u) return;
  state.ui.userEdit = { id: id, name: u.name, mobile: u.mobile || '' };
  renderAdmin();
}

function cancelUserEdit() {
  state.ui.userEdit = null;
  renderAdmin();
}

async function saveUserEdit(id) {
  const name = (((document.getElementById('editName') || {}).value) || '').trim();
  const mobile = (((document.getElementById('editMobile') || {}).value) || '').trim();
  if (name.length < 3) { toast('اكتب اسم المستخدم بالكامل'); return; }
  try {
    await API.updateUser(id, { name: name, mobile: mobile });
    state.ui.userEdit = null;
    toast('تم حفظ بيانات المستخدم');
    await refreshAll();
  } catch (err) { handleError(err); }
}

async function toggleUser(id) {
  const u = state.users.find(x => x.id === id);
  if (!u) return;
  try {
    await API.updateUser(id, { isActive: !u.isActive });
    toast(u.isActive ? 'تم إيقاف الحساب' : 'تم تشغيل الحساب');
    await refreshAll();
  } catch (err) { handleError(err); }
}

/* ---------- منتقي التاريخ ---------- */

function openCal() {
  const base = state.form.date ? parseISO(state.form.date) : new Date();
  calView = new Date(base.getFullYear(), base.getMonth(), 1);
  renderCal();
  const pop = document.getElementById('datePop');
  document.getElementById('timePop').classList.add('hidden');
  pop.classList.remove('hidden');
  placePop(pop);
}

// لو المنتقي هيطلع برة الشاشة من تحت، بنفتحه فوق الحقل
function placePop(pop) {
  pop.classList.remove('up');
  const r = pop.getBoundingClientRect();
  if (r.bottom > window.innerHeight - 10) pop.classList.add('up');
}

function renderCal() {
  const y = calView.getFullYear();
  const mo = calView.getMonth();
  const firstDow = new Date(y, mo, 1).getDay();
  const offset = (firstDow + 1) % 7;              // الأسبوع بيبدأ السبت
  const days = new Date(y, mo + 1, 0).getDate();

  let cells = AR_DAYS_S.map(d => '<span class="dow">' + d + '</span>').join('');
  for (let i = 0; i < offset; i++) cells += '<span></span>';

  for (let d = 1; d <= days; d++) {
    const iso = y + '-' + pad(mo + 1) + '-' + pad(d);
    const cls = ['cal-day'];
    if (iso === state.form.date) cls.push('sel');
    else if (iso === todayISO()) cls.push('today');
    cells += '<button type="button" class="' + cls.join(' ') + '" data-action="pick-day" data-iso="' + iso + '">' + d + '</button>';
  }

  document.getElementById('datePop').innerHTML =
    '<div class="cal-head">'
    + '<button type="button" data-action="cal-prev" aria-label="الشهر السابق">›</button>'
    + '<strong>' + AR_MONTHS[mo] + ' ' + y + '</strong>'
    + '<button type="button" data-action="cal-next" aria-label="الشهر الجاي">‹</button>'
    + '</div><div class="cal-grid">' + cells + '</div>';
}

/* ---------- منتقي الوقت ---------- */

function openTime() {
  const cur = state.form.time || '14:30';
  const p = cur.split(':').map(Number);
  const h = p[0];
  const mi = p[1] || 0;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const per = h < 12 ? 'ص' : 'م';

  let hours = '';
  for (let i = 1; i <= 12; i++) hours += '<option value="' + i + '"' + (i === h12 ? ' selected' : '') + '>' + i + '</option>';

  let mins = '';
  for (let i = 0; i < 60; i += 5) mins += '<option value="' + i + '"' + (i === mi ? ' selected' : '') + '>' + pad(i) + '</option>';

  document.getElementById('timePop').innerHTML =
    '<div class="time-pop">'
    + '<select id="tpH" aria-label="الساعة">' + hours + '</select>'
    + '<select id="tpM" aria-label="الدقيقة">' + mins + '</select>'
    + '<select id="tpP" aria-label="صباحًا أو مساءً"><option value="ص"' + (per === 'ص' ? ' selected' : '') + '>ص</option>'
    + '<option value="م"' + (per === 'م' ? ' selected' : '') + '>م</option></select>'
    + '<button type="button" class="btn btn-primary" data-action="time-ok">تم</button>'
    + '</div>';

  const pop = document.getElementById('timePop');
  document.getElementById('datePop').classList.add('hidden');
  pop.classList.remove('hidden');
  placePop(pop);
}

function readTimePop() {
  const h12 = Number(document.getElementById('tpH').value);
  const mi = Number(document.getElementById('tpM').value);
  const per = document.getElementById('tpP').value;
  let h = h12 % 12;
  if (per === 'م') h += 12;
  state.form.time = pad(h) + ':' + pad(mi);
  syncFormPickers();
}

/* ---------- الأحداث ---------- */

function bindEvents() {
  // شاشة الانتظار
  document.getElementById('waitRefresh').addEventListener('click', () => refreshSession(false));
  document.getElementById('waitLogout').addEventListener('click', doLogout);

  // التنقل والأفعال (تفويض على مستوى الصفحة)
  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      go(nav.dataset.nav);
      return;
    }

    const act = e.target.closest('[data-action]');
    if (!act) return;
    const id = Number(act.dataset.id);

    // أي فعل غير فتح القايمة نفسها بيقفلها
    if (state.ui.cardMenu && act.dataset.action !== 'card-menu') {
      state.ui.cardMenu = null;
      document.getElementById('menuLayer').innerHTML = '';
    }

    switch (act.dataset.action) {
      case 'accept': acceptMeeting(id); break;
      case 'reject': openReject(id); break;
      case 'done': markDone(id); break;
      case 'cancel': cancelMeeting(id); break;
      case 'delete-meeting': deleteMeeting(id); break;
      case 'toggle-theme': toggleTheme(); break;
      case 'save-brief': saveBrief(Number(id), act.dataset.kind); break;
      case 'toggle-brief': togglePanel('brief-' + act.dataset.kind, id); break;
      case 'toggle-files': togglePanel('files', id); break;
      case 'toggle-card': toggleCard(id); break;
      case 'card-menu': openCardMenu(id, act); break;
      case 'card-menu-close': closeCardMenu(); break;
      case 'edit-meeting': openEdit(Number(id)); break;
      case 'user-photo': pickUserPhoto(Number(id)); break;
      case 'toggle-admin': toggleAdmin(Number(id), act.dataset.role); break;
      case 'file-upload': pickFile(Number(id)); break;
      case 'file-delete': removeFile(Number(id)); break;
      case 'followup': changeFollowup(Number(id), act.dataset.status); break;
      case 'sheet-month':
        state.ui.sheetMonth = act.dataset.value;
        state.ui.sheetPage = 1;
        loadSheet().then(renderAll).catch(handleError);
        break;
      case 'sheet-page':
        state.ui.sheetPage = Number(act.dataset.value) || 1;
        loadSheet().then(renderAll).catch(handleError);
        break;
      case 'client-filter':
        state.ui.clientFilter = act.dataset.value;
        loadClients().catch(handleError);
        break;
      case 'logout': doLogout(); break;
      case 'user-approve': approveUser(id); break;
      case 'user-reject': rejectUser(id); break;
      case 'roster-add': addRosterEntry(); break;
      case 'roster-remove': removeRoster(id); break;
      case 'roster-release': releaseClaim(id); break;
      case 'user-toggle': toggleUser(id); break;
      case 'name-edit': editMyName(); break;
      case 'name-cancel': cancelMyName(); break;
      case 'name-save': saveMyName(); break;
      case 'user-edit': editUser(id); break;
      case 'user-edit-cancel': cancelUserEdit(); break;
      case 'user-edit-save': saveUserEdit(id); break;
      case 'bell':
        if (state.notif.open) closeNotif(); else openNotif();
        break;
      case 'notif-open': openNotifItem(Number(act.dataset.id), act.dataset.meeting); break;
      case 'notif-read-all': readAllNotif(); break;
      case 'sales-filter': state.ui.salesFilter = act.dataset.value; renderSales(); break;
      case 'log-filter':
        state.ui.logFilter = act.dataset.value;
        state.ui.logPage = 1;
        loadLog().then(renderAll).catch(handleError);
        break;
      case 'page':
        state.ui.logPage = Number(act.dataset.value);
        loadLog().then(renderAll).catch(handleError);
        break;
      case 'reject-close': closeReject(); break;
      case 'reject-confirm': confirmReject(); break;
      case 'pick-day':
        state.form.date = act.dataset.iso;
        document.getElementById('datePop').classList.add('hidden');
        setErr('errDate', '');
        document.getElementById('dateBtn').classList.remove('invalid');
        syncFormPickers();
        break;
      case 'cal-prev': calView.setMonth(calView.getMonth() - 1); renderCal(); break;
      case 'cal-next': calView.setMonth(calView.getMonth() + 1); renderCal(); break;
      case 'time-ok':
        readTimePop();
        document.getElementById('timePop').classList.add('hidden');
        setErr('errTime', '');
        document.getElementById('timeBtn').classList.remove('invalid');
        break;
    }
  });

  // تغيير الدور من شاشة المستخدمين + تصحيح السيلز من شاشة السجل
  document.addEventListener('change', e => {
    const el = e.target;
    if (!el.dataset) return;
    if (el.dataset.action === 'user-role') {
      changeUserRole(Number(el.dataset.id), el.value);
    } else if (el.dataset.action === 'sales-rep') {
      changeSalesRep(Number(el.dataset.id), el.value);
    } else if (el.id === 'fSalesRep') {
      state.form.salesRep = el.value;
    }
  });

  // اختيار سبب الرفض
  document.getElementById('reasonChips').addEventListener('click', e => {
    const c = e.target.closest('.rchip');
    if (!c) return;
    state.reject.reason = state.reject.reason === c.dataset.reason ? '' : c.dataset.reason;
    renderReasonChips();
    document.getElementById('rejectErr').classList.add('hidden');
  });

  // قفل الشيت لو ضغط برة
  document.getElementById('backdrop').addEventListener('click', e => {
    if (e.target.id === 'backdrop') closeReject();
  });

  // الضغط برة قايمة الأفعال يقفلها
  document.addEventListener('click', e => {
    if (!state.ui.cardMenu) return;
    if (e.target.closest('.menu-pop') || e.target.closest('[data-action="card-menu"]')) return;
    if (e.target.closest('.menu-backdrop')) return;          // ليها فعل خاص بيها
    state.ui.cardMenu = null;
    renderMenuLayer();
  });

  // قفل لوحة الإشعارات لو المستخدم ضغط في أي حتة تانية
  document.addEventListener('click', e => {
    if (!state.notif.open) return;
    if (e.target.closest('#notifPanel') || e.target.closest('[data-action="bell"]')) return;
    closeNotif();
  });

  // أي صندوق كتابة عليه class="autogrow" بيكبر مع اللي بيتكتب فيه
  document.addEventListener('input', e => {
    if (e.target && e.target.classList && e.target.classList.contains('autogrow')) autoGrow(e.target);
  });

  // لو رجع للتاب تاني، بنحدّث العدد على طول
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.user) refreshNotifCount();
  });

  // منتقي الوقت: أي تغيير بيحدّث الوقت على طول
  document.getElementById('timePop').addEventListener('change', () => {
    if (document.getElementById('tpH')) readTimePop();
  });

  // فتح المنتقيات
  document.getElementById('dateBtn').addEventListener('click', e => {
    e.stopPropagation();
    const p = document.getElementById('datePop');
    if (p.classList.contains('hidden')) openCal(); else p.classList.add('hidden');
  });
  document.getElementById('timeBtn').addEventListener('click', e => {
    e.stopPropagation();
    const p = document.getElementById('timePop');
    if (p.classList.contains('hidden')) openTime(); else p.classList.add('hidden');
  });

  // قفل المنتقي لو ضغطنا برة
  document.addEventListener('click', e => {
    if (!e.target.closest('.picker-wrap')) {
      document.getElementById('datePop').classList.add('hidden');
      document.getElementById('timePop').classList.add('hidden');
    }
  });

  // أي كتابة في الحقل بتشيل رسالة الخطأ
  [['fClient', 'errClient'], ['fPhone', 'errPhone2']].forEach(([f, e]) => {
    const el = document.getElementById(f);
    if (el) el.addEventListener('input', ev => {
      ev.target.classList.remove('invalid');
      setErr(e, '');
    });
  });

  // تنسيق رقم الموبايل بعد الكتابة (051 234 5678)
  document.getElementById('fPhone').addEventListener('blur', e => {
    const d = digitsOnly(e.target.value);
    if (d.length >= 9) e.target.value = fmtPhone(d);
  });

  // عدّاد الملاحظة + الصندوق بيكبر مع الكتابة
  document.getElementById('fNote').addEventListener('input', e => {
    document.getElementById('noteCount').textContent = e.target.value.length;
    autoGrow(e.target);
  });

  // حفظ الميتنج
  document.getElementById('meetingForm').addEventListener('submit', saveMeeting);

  // شاشة إكمال البيانات
  document.getElementById('profileForm').addEventListener('submit', saveProfile);
  document.getElementById('rolePick').addEventListener('click', e => {
    const card = e.target.closest('.role-card');
    if (card) selectRole(card.dataset.role);
  });
  document.getElementById('profileLogout').addEventListener('click', doLogout);

  // البحث (بيأثر على القوايم والسجل)
  document.getElementById('globalSearch').addEventListener('input', e => {
    state.ui.search = e.target.value;
    state.ui.logPage = 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (state.ui.view === 'log') loadLog().then(renderAll).catch(handleError);
      else renderCurrentView();
    }, 250);
  });

  // فلاتر السجل
  [['logStatusSel', 'logFilter'], ['logMonthSel', 'logMonth'], ['logMemberSel', 'logMember'],
    ['logMonthSelM', 'logMonth'], ['logMemberSelM', 'logMember']].forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', ev => {
      state.ui[key] = ev.target.value;
      state.ui.logPage = 1;
      loadLog().then(renderAll).catch(handleError);
    });
  });

  // تصدير الشيت
  ['sheetExportBtn', 'sheetExportBtnM'].forEach(id => {
    const b = document.getElementById(id);
    if (!b) return;
    b.addEventListener('click', () => {
      window.location.href = API.sheetExportUrl({ month: state.ui.sheetMonth, q: state.ui.search });
      toast('بيتم تصدير الشيت...');
    });
  });

  // تصدير CSV
  document.getElementById('exportBtn').addEventListener('click', () => {
    window.location.href = API.exportUrl({
      status: state.ui.logFilter,
      month: state.ui.logMonth,
      member: state.ui.logMember,
      q: state.ui.search
    });
    toast('بيتم تصدير السجل...');
  });
}

/* ---------- التشغيل ---------- */
async function init() {
  bindEvents();

  // رسائل رجوع من جوجل (?auth=...)
  const params = new URLSearchParams(window.location.search);
  const auth = params.get('auth');
  if (auth) {
    window.history.replaceState({}, '', '/');
    const messages = {
      denied: 'لغيت الموافقة على حساب جوجل، تقدر تجرب تاني في أي وقت',
      invalid: 'الدخول مش مكتمل، جرّب تاني',
      failed: 'حصلت مشكلة مع جوجل، جرّب تاني'
    };
    if (messages[auth]) setTimeout(() => toast(messages[auth]), 400);
  }

  await refreshSession(true);
}

init();
