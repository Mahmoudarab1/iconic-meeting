/* =========================================================
   رسم الشاشات
   كل دالة بتاخد البيانات من state وبتكتب HTML في الصفحة
   (مفيش أي طلبات شبكة هنا — الطلبات في app.js)
   ========================================================= */

const VIEWS = ['telesales', 'sales', 'new', 'log', 'clients', 'sheet', 'team', 'admin', 'settings'];

/* ---------- قطع مشتركة ---------- */

// شيبس الحالة الملوّن
function statusChip(status) {
  const s = STATUS[status] || STATUS.new;
  return '<span class="chip chip--' + s.cls + '">' + s.label + '</span>';
}

// نص القرار: مين قرر وإمتى
function decisionText(m) {
  if (!m.decidedBy) return '';
  const verb = m.status === 'rejected' ? 'رفضه'
    : m.status === 'cancelled' ? 'ألغاه'
      : m.status === 'done' ? 'خلّصه' : 'قبله';
  let s = verb + ' ' + esc(m.decidedBy.name) + ' · ' + stampHTML(m.decidedAt);
  if (m.status === 'rejected' && m.rejectReason && m.rejectReason.chip) {
    s += ' · ' + esc(m.rejectReason.chip);
  }
  return s;
}

// هل المستخدم الحالي يقدر ياخد قرار على ميتنج؟ (السيلز، والأدمن نيابة عنه)
function canDecide() {
  return state.user && (state.user.role === 'sales' || state.user.role === 'admin');
}

// هل المستخدم أدمن؟
function isAdmin() {
  return state.user && state.user.role === 'admin';
}

/* ---------- السيلز المسؤول عن الميتنج ---------- */

// خيارات قائمة السيلز (لشاشة السجل — للأدمن)
function salesRepOptions(selectedId, currentName) {
  const reps = state.salesReps || [];
  let out = '<option value="">غير محدد</option>';

  // لو السيلز المسجّل مش في القائمة (اتوقف مثلًا) بنعرضه عشان مايتغيرش بالغلط
  if (selectedId && !reps.some(r => String(r.id) === String(selectedId)) && currentName) {
    out += '<option value="' + selectedId + '" selected>' + esc(currentName) + '</option>';
  }

  return out + reps.map(r =>
    '<option value="' + r.id + '"' + (String(selectedId) === String(r.id) ? ' selected' : '') + '>'
    + esc(r.name) + '</option>'
  ).join('');
}

// قائمة اختيار السيلز جوه صف السجل (أدمن بس)
function salesRepSelectHTML(m) {
  return '<select class="sel" data-action="sales-rep" data-id="' + m.id + '"'
    + ' style="width:auto;min-width:104px;height:30px;font-size:12px;padding:0 8px">'
    + salesRepOptions(m.salesRep ? m.salesRep.id : '', m.salesRep ? m.salesRep.name : '')
    + '</select>';
}

// خانة السيلز في الجداول: اسم، أو قائمة اختيار للأدمن
function salesRepCellHTML(m) {
  if (isAdmin()) return salesRepSelectHTML(m);
  return m.salesRep ? esc(m.salesRep.name) : '—';
}

/* ---------- كارت الميتنج (مضغوط) ----------
   اللي بيبان من غير ما تفتح: اسم العميل/الشركة (كبير)، الموبايل، الموعد، الحالة،
   وفعل واحد أساسي. البريف والملفات وسطر التعديل بيتفتحوا لما تدوس على الكارت.
   الأفعال التانية (تعديل/إلغاء/حذف/رفض) جوه قايمة ⋯ صغيرة. */
const ICON_CHEV_DOWN = '<svg class="mc-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>';

// الكارت مفتوح ولا مقفول؟
function cardOpen(id) { return !!(state.ui.openCards && state.ui.openCards[id]); }

// الفعل الأساسي: واحد بس في كل صف/كارت
function primaryActionHTML(m, mode) {
  if (mode === 'sales' && canDecide() && m.status === 'new') {
    return '<button class="mc-primary" data-action="accept" data-id="' + m.id + '">قبول</button>';
  }
  if (mode === 'sales' && canDecide() && m.status === 'accepted') {
    return '<button class="mc-primary" data-action="done" data-id="' + m.id + '">تم التنفيذ</button>';
  }
  if (mode === 'telesales' && (isAdmin() || m.createdBy.id === state.user.id)) {
    return '<button class="mc-primary mc-primary--quiet" data-action="edit-meeting" data-id="' + m.id + '">تعديل</button>';
  }
  return '';
}

// عناصر القايمة الصغيرة: [action, label, class]
function cardMenuItems(m, mode) {
  const u = state.user;
  const mine = m.createdBy && m.createdBy.id === u.id;
  const items = [];
  const primaryIsEdit = mode === 'telesales' && (isAdmin() || mine);

  if (!primaryIsEdit && (isAdmin() || mine)) items.push(['edit-meeting', 'تعديل الميتنج', '']);
  if (mode === 'sales' && canDecide() && m.status === 'new') items.push(['reject', 'رفض الميتنج', 'danger']);
  if (m.status === 'new' && mine) items.push(['cancel', 'إلغاء الميتنج', '']);
  if (isAdmin()) items.push(['delete-meeting', 'حذف الميتنج', 'danger']);
  return items;
}

// زرار ⋯ (القايمة نفسها بتترسم في طبقة فوق الصفحة عشان ما تتقصش)
function cardMenuButtonHTML(m, mode) {
  if (!cardMenuItems(m, mode).length) return '';
  return '<button class="icon-btn" data-action="card-menu" data-id="' + m.id + '" aria-label="أفعال تانية">⋯</button>';
}

// جسم التفاصيل: البريف والملفات وسطر التعديل (نفس الحاجة في الكارت والجدول)
function meetingDetailsHTML(m) {
  return (m.note ? '<div class="note">' + esc(m.note) + '</div>' : '')
    + editedNoteHTML(m)
    + briefHTML(m)
    + filesBlockHTML(m);
}

function cardHTML(m, mode) {
  const open = cardOpen(m.id);
  const name = esc(m.company || m.client);
  const sub = (m.company ? esc(m.client) + '<span class="sep">·</span>' : '') + phoneHTML(m.phone);
  const meta = '<bdi>' + dayLabel(m.date) + '</bdi><span class="sep">·</span>' + timeHTML(m.time)
    + (m.salesRep ? '<span class="sep">·</span>السيلز: ' + esc(m.salesRep.name) : '');
  const who = m.decidedBy
    ? decisionText(m)
    : 'سجّله ' + esc(m.createdBy.name) + ' · ' + stampHTML(m.createdAt);
  const primary = primaryActionHTML(m, mode);

  return '<article class="mcard mc' + (open ? ' is-open' : '') + '" data-status="' + m.status + '" data-id="' + m.id + '">'
    + '<div class="mc-head" data-action="toggle-card" data-id="' + m.id + '">'
    + '<div class="mc-main">'
    + '<h3 class="mc-name">' + name + '</h3>'
    + '<div class="mc-sub">' + sub + '</div>'
    + '<div class="mc-meta">' + meta + '</div>'
    + '</div>'
    + '<div class="mc-side">' + statusChip(m.status) + ICON_CHEV_DOWN + '</div>'
    + '</div>'
    + '<div class="mc-foot">'
    + '<span class="mc-who">' + who + '</span>'
    + '<div class="mc-act">' + primary + cardMenuButtonHTML(m, mode) + '</div>'
    + '</div>'
    + (open
      ? '<div class="mc-details">'
        + (m.note ? '<div class="note">' + esc(m.note) + '</div>' : '')
        + editedNoteHTML(m)
        + briefHTML(m)
        + filesBlockHTML(m)
        + '</div>'
      : '')
    + '</article>';
}

/* ---------- الأفاتار ----------
   لو المستخدم عنده صورة بنعرضها، وإلا بنعرض أول حرفين من اسمه. */
function avatarHTML(name, photo, cls) {
  const style = photo
    ? ' style="background-image:url(' + esc(photo) + ');background-size:cover;background-position:center;color:transparent"'
    : '';
  return '<div class="avatar ' + (cls || 'sm') + '"' + style + '>' + initials(name) + '</div>';
}

/* ---------- ملفات العميل (PDF) ---------- */

// مين مسموح له يشوف ملفات الميتنج: الأدمن، اللي سجّله، والسيلز المسؤول عنه
function canSeeFiles(m) {
  const u = state.user;
  if (!u || !m) return false;
  if (u.role === 'admin') return true;
  if (m.createdBy && m.createdBy.id === u.id) return true;
  if (m.salesRep && m.salesRep.id === u.id) return true;
  return false;
}

// حجم الملف بشكل مقروء (كيلو / ميجا)
function fmtSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return n + ' بايت';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' كيلو';
  return (n / (1024 * 1024)).toFixed(1) + ' ميجا';
}

// سطر ملف واحد: الاسم + الحجم + مين رفعه + إمتى + لينك التنزيل
function fileRowHTML(f) {
  const mine = f.uploadedBy && f.uploadedBy.id === state.user.id;
  return '<div class="file-row">'
    + '<a class="file-link" href="' + esc(f.url) + '" target="_blank" rel="noopener">'
    + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5"/></svg>'
    + '<span class="file-name">' + esc(f.name) + '</span></a>'
    + '<span class="file-meta">' + fmtSize(f.size) + ' · ' + esc(f.uploadedBy.name) + ' · ' + stampHTML(f.createdAt) + '</span>'
    + (state.user.role === 'admin' || mine
      ? '<button class="file-x" data-action="file-delete" data-id="' + f.id + '" aria-label="حذف الملف">×</button>'
      : '')
    + '</div>';
}

/* ---------- البريفين ----------
   بريف السيلز (بعد الاجتماع) + بريف التيلي سيلز (اللي سجّل الميتنج).
   كل واحد بيعدّل بتاعه، والتاني بيشوفه للقراءة بس، والأدمن بيعدّل الاتنين. */
function briefOwner(kind, m) {
  const u = state.user;
  if (!u) return false;
  if (u.role === 'admin') return true;
  if (kind === 'sales') return u.role === 'sales' && m.salesRep && m.salesRep.id === u.id;
  return u.id === m.createdBy.id;                    // التيلي سيلز اللي سجّله
}

/* ---------- اللوحات اللي بتتفتح وتتقفل ----------
   البريف والملفات مش مفتوحين على الشاشة على طول: كل واحد بيتفتح بزرار،
   وبيرجع يتقفل. الحالة متخزنة في state.ui.panels (مش محفوظة على السيرفر). */
function panelKey(kind, m) { return kind + '-' + m.id; }
function panelOpen(kind, m) {
  return !!(state.ui.panels && state.ui.panels[panelKey(kind, m)]);
}
function togglePanel(kind, id) {
  if (!state.ui.panels) state.ui.panels = {};
  const key = kind + '-' + id;
  state.ui.panels[key] = !state.ui.panels[key];
  renderAll();
}

// أيقونات صغيرة مستخدمة في اللوحات
const ICON_PENCIL = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4l10-10-4-4L4 16z"/></svg>';
const ICON_PLUS = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_CHEV = '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>';
const ICON_PDF = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5"/></svg>';

/* سطر التعديل: «اتعدّل · مين · إمتى» — سطر واحد هادي، وآخر تعديل هو اللي بيظهر */
function editedNoteHTML(m) {
  if (!m.edited || !m.edited.at) return '';
  const n = Number(m.edited.count || 1);
  return '<div class="edited-note">'
    + ICON_PENCIL
    + '<span>اتعدّل · ' + esc(m.edited.by || '') + ' · ' + stampHTML(m.edited.at)
    + (n === 2 ? ' · مرتين' : (n > 2 ? ' · <bdi>' + n + '</bdi> مرات' : ''))
    + '</span></div>';
}

/* بريف واحد (سيلز أو تيلي سيلز):
   - مفيش نص: زرار «اكتب البريف» بس.
   - فيه نص: النص ظاهر (عشان يبان إن البريف موجود) + زرار «تعديل».
   - مفتوح للكتابة: صندوق بيكبر مع الكتابة + حفظ / إلغاء. */
function oneBriefHTML(m, kind) {
  const data = (m.briefs && m.briefs[kind]) || { text: '', at: null, by: null };
  const text = data.text || '';
  const owner = briefOwner(kind, m);
  // البريف بيتكتب بعد ما الميتنج يتقبل (يعني بعد ما السيلز دخل الاجتماع)
  const open = m.status === 'accepted' || m.status === 'done';
  const editable = owner && open;

  if (!text && !editable) return '';

  const title = kind === 'sales' ? 'بريف السيلز' : 'بريف التيلي سيلز';
  const meta = text && data.at
    ? '<span class="file-meta">' + esc((data.by && data.by.name) || '') + ' · ' + stampHTML(data.at) + '</span>'
    : '';
  const isOpen = panelOpen('brief-' + kind, m);

  // مقفول ومفيش نص → زرار واحد بيفتح الكتابة
  if (!text && !isOpen) {
    return '<div class="brief brief--' + kind + ' brief--idle">'
      + '<button class="panel-open" data-action="toggle-brief" data-kind="' + kind + '" data-id="' + m.id + '">'
      + ICON_PENCIL + 'اكتب ' + title
      + '</button>'
      + '</div>';
  }

  let body = '';
  let headBtn = '';

  if (isOpen) {
    body = '<textarea class="input brief-input autogrow" id="brief-' + kind + '-' + m.id + '" rows="4"'
      + ' placeholder="اكتب اللي حصل في الاجتماع، طلب العميل، والخطوة الجاية">'
      + esc(text) + '</textarea>'
      + '<div class="brief-actions">'
      + '<button class="btn btn-primary btn-xs" data-action="save-brief" data-kind="' + kind + '" data-id="' + m.id + '">حفظ</button>'
      + '<button class="btn btn-ghost btn-xs" data-action="toggle-brief" data-kind="' + kind + '" data-id="' + m.id + '">إلغاء</button>'
      + '</div>';
  } else {
    body = '<div class="brief-text">' + esc(text) + '</div>';
    if (editable) {
      headBtn = '<button class="panel-btn" data-action="toggle-brief" data-kind="' + kind + '" data-id="' + m.id + '">'
        + ICON_PENCIL + 'تعديل</button>';
    }
  }

  return '<div class="brief brief--' + kind + (isOpen ? ' brief--open' : '') + '">'
    + '<div class="brief-head"><span class="brief-title">' + title + '</span>'
    + '<span class="brief-side">' + meta + headBtn + '</span></div>'
    + body
    + '</div>';
}

function briefHTML(m) {
  return oneBriefHTML(m, 'sales') + oneBriefHTML(m, 'telesales');
}

/* بلوك الملفات:
   - مفيش ملفات: سطر واحد فيه «إرفاق PDF» (ضغطة واحدة تفتح اختيار الملف).
   - فيه ملفات: سطر مقفول مكتوب عليه العدد، بيفتح بقفلة واحدة على القايمة + زرار الإرفاق. */
function filesBlockHTML(m) {
  if (!canSeeFiles(m)) return '';
  const list = m.files || [];
  const isOpen = panelOpen('files', m);
  const uploadBtn = '<button class="btn btn-ghost btn-xs pdf-add" data-action="file-upload" data-id="' + m.id + '">'
    + ICON_PLUS + 'إرفاق PDF</button>';

  // مفيش ملفات → إرفاق على طول
  if (!list.length) {
    return '<div class="pdf-box pdf-box--idle">'
      + '<div class="pdf-head">'
      + '<span class="pdf-title">' + ICON_PDF + 'ملفات الـPDF</span>'
      + uploadBtn
      + '</div></div>';
  }

  const head = '<div class="pdf-head">'
    + '<button class="panel-toggle" data-action="toggle-files" data-id="' + m.id + '" aria-expanded="' + isOpen + '">'
    + ICON_PDF
    + '<span class="pdf-title">ملفات الـPDF</span>'
    + '<span class="pdf-count">' + list.length + '</span>'
    + ICON_CHEV
    + '</button>'
    + (isOpen ? uploadBtn : '')
    + '</div>';

  return '<div class="pdf-box' + (isOpen ? ' pdf-box--open' : '') + '">'
    + head
    + (isOpen ? '<div class="pdf-list">' + list.map(fileRowHTML).join('') + '</div>' : '')
    + '</div>';
}

// صف في جدول السيلز (ديسكتوب): صف واحد نضيف، والتفاصيل تتحت لما يتفتح
function salesRowHTML(m) {
  const open = cardOpen(m.id);
  const name = esc(m.company || m.client);
  const sub = (m.company ? esc(m.client) + ' · ' : '') + phoneHTML(m.phone);
  const primary = primaryActionHTML(m, 'sales');

  return '<tr class="mrow' + (open ? ' is-open' : '') + '">'
    + '<td class="c-client"><div class="t-name">' + name + '</div><div class="t-sub">' + sub + '</div></td>'
    + '<td class="c-when"><bdi>' + dayLabel(m.date) + '</bdi><div class="t-sub">' + timeHTML(m.time) + '</div></td>'
    + '<td class="c-who">' + esc(m.createdBy.name) + '</td>'
    + '<td class="c-rep">' + (m.salesRep ? esc(m.salesRep.name) : '—') + '</td>'
    + '<td class="c-status">' + statusChip(m.status) + '</td>'
    + '<td class="c-act"><div class="row-actions">' + primary + cardMenuButtonHTML(m, 'sales')
    + '<button class="icon-btn chev-btn" data-action="toggle-card" data-id="' + m.id + '" aria-label="التفاصيل">'
    + ICON_CHEV_DOWN + '</button></div></td>'
    + '</tr>'
    + (open
      ? '<tr class="mrow-details"><td colspan="6"><div class="row-details-in">' + meetingDetailsHTML(m) + '</div></td></tr>'
      : '');
}

// صف في جدول السجل (ديسكتوب)
function logRowHTML(m) {
  let note = '—';
  const rr = m.rejectReason;
  if (rr && (rr.chip || rr.text)) {
    note = (rr.chip ? '<b>' + esc(rr.chip) + '</b>' : '') + (rr.text ? (rr.chip ? ' · ' : '') + esc(rr.text) : '');
  } else if (m.note) {
    note = esc(m.note);
  }
  const decider = m.decidedBy
    ? '<div class="who-cell"><div class="avatar sm">' + initials(m.decidedBy.name) + '</div>'
      + '<div><div class="who-txt">' + esc(m.decidedBy.name) + '</div><div class="who-sub">' + stampHTML(m.decidedAt) + '</div></div></div>'
    : '<span style="color:var(--pending-text);font-size:12px">بانتظار قرار السيلز</span>';

  return '<tr>'
    + '<td><div class="t-company">' + esc(m.company || m.client) + '</div><div class="t-client">' + esc(m.client) + '</div></td>'
    + '<td class="t-num">' + phoneHTML(m.phone) + '</td>'
    + '<td><div>' + dayLabel(m.date) + '</div><div class="t-sub">' + timeHTML(m.time) + '</div></td>'
    + '<td><div class="who-cell">' + avatarHTML(m.createdBy.name, m.createdBy.photo) + '</div>'
    + '<div><div class="who-txt">' + esc(m.createdBy.name) + '</div><div class="who-sub">' + stampHTML(m.createdAt) + '</div></div></div></td>'
    + '<td>' + decider + '</td>'
    + '<td>' + statusChip(m.status) + '</td>'
    + '<td>' + salesRepCellHTML(m) + '</td>'
    + '<td style="max-width:260px;font-size:12px;color:var(--note-cell);line-height:1.6">' + note + '</td>'
    + (isAdmin()
      ? '<td><button class="btn btn-ghost btn-xs" data-action="delete-meeting" data-id="' + m.id + '" style="color:var(--ghost-del)">حذف</button></td>'
      : '')
    + '</tr>';
}

// أرقام الصفحات
function pagerHTML(page, pages) {
  let out = '<button data-action="page" data-value="' + (page - 1) + '"' + (page === 1 ? ' disabled' : '') + '>›</button>';
  for (let i = 1; i <= pages; i++) {
    if (pages > 6 && i !== 1 && i !== pages && Math.abs(i - page) > 1) {
      if (i === 2 || i === pages - 1) out += '<button disabled>…</button>';
      continue;
    }
    out += '<button data-action="page" data-value="' + i + '"' + (i === page ? ' class="on"' : '') + '>' + i + '</button>';
  }
  out += '<button data-action="page" data-value="' + (page + 1) + '"' + (page === pages ? ' disabled' : '') + '>‹</button>';
  return out;
}

// فلترة البحث في القوائم (اسم العميل / الشركة / الموبايل)
function searchFilter(list) {
  const q = state.ui.search.trim().toLowerCase();
  if (!q) return list;
  const qDigits = digitsOnly(q);
  return list.filter(m =>
    (m.company || '').toLowerCase().includes(q) ||
    (m.client || '').toLowerCase().includes(q) ||
    (qDigits
      ? phoneLocal(m.phone).includes(qDigits) || digitsOnly(m.phone).includes(qDigits)
      : false)
  );
}

// تعبئة قائمة اختيار (select) مع الحفاظ على الاختيار الحالي
function fillSelect(id, options, value) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = options.map(([val, label]) =>
    '<option value="' + val + '"' + (String(value) === String(val) ? ' selected' : '') + '>' + label + '</option>'
  ).join('');
}

/* ---------- الهيدر والسايدبار ---------- */

function renderChrome() {
  const u = state.user;
  const role = roleLabel(u.role);
  const ini = initials(u.name);

  document.getElementById('sbName').textContent = u.name;
  document.getElementById('sbRole').textContent = role;
  ['sbAvatar', 'tbAvatar', 'telAvatar', 'setAvatar'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = ini;
    // لو المستخدم عنده صورة، بنعرضها بدل الحروف
    if (u.photo) {
      el.style.backgroundImage = 'url(' + u.photo + ')';
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.color = 'transparent';
    } else {
      el.style.backgroundImage = '';
      el.style.color = '';
    }
  });
  document.getElementById('telHelloName').textContent = u.name;
  document.getElementById('salesMSub').textContent = u.name + ' • ' + role;
  document.getElementById('setName').textContent = u.name;
  document.getElementById('setMeta').innerHTML = role + ' · ' + phoneHTML(u.mobile);

  // النافيجيشن حسب الدور
  document.querySelectorAll('[data-nav="sales"]').forEach(el => {
    el.style.display = (u.role === 'sales' || u.role === 'admin') ? '' : 'none';
  });
  document.querySelectorAll('[data-nav="telesales"]').forEach(el => {
    el.style.display = (u.role === 'telesales' || u.role === 'admin') ? '' : 'none';
  });
  document.querySelectorAll('[data-nav="admin"]').forEach(el => {
    el.style.display = u.role === 'admin' ? '' : 'none';
  });
  document.getElementById('bnHomeLabel').textContent =
    u.role === 'telesales' ? 'اجتماعات' : 'الواردة';

  // صف «إدارة المستخدمين» في الإعدادات
  const adminRow = document.getElementById('adminUsersRow');
  if (adminRow) adminRow.hidden = u.role !== 'admin';

  // شارة عدد طلبات الانضمام على عنصر «المستخدمين» (للأدمن بس)
  const pendingCount = u.role === 'admin' ? pendingRequests().length : 0;
  const adminNav = document.querySelector('.nav-item[data-nav="admin"]');
  if (adminNav) {
    let badge = adminNav.querySelector('.nav-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'nav-badge';
      adminNav.appendChild(badge);
    }
    badge.textContent = pendingCount;
    badge.hidden = pendingCount === 0;
  }

  // العنصر النشط في النافيجيشن
  const active = state.ui.view === 'new'
    ? (u.role === 'telesales' ? 'telesales' : 'sales')
    : state.ui.view;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('on', b.dataset.nav === active));
  document.querySelectorAll('.bn-item').forEach(b => {
    const target = b.dataset.nav === 'home' ? (u.role === 'telesales' ? 'telesales' : 'sales') : b.dataset.nav;
    b.classList.toggle('on', target === active);
  });

  // شارة الجرس = عدد الإشعارات اللي لسه مقروءتش (بتتحسب من السيرفر)
  updateBellBadges();

  // عنوان الصفحة في التوب بار (ديسكتوب)
  const TITLES = {
    sales: 'الاجتماعات الواردة', telesales: 'اجتماعاتي', new: 'ميتنج جديد',
    log: 'السجل', clients: 'العملاء', sheet: 'الشيت', team: 'الفريق',
    admin: 'المستخدمين', settings: 'الإعدادات'
  };
  const tbTitle = document.getElementById('tbTitle');
  if (tbTitle) tbTitle.textContent = TITLES[state.ui.view] || 'ICONIC';

  // عناوين الصفحات
  const now = new Date();
  const monthName = AR_MONTHS[now.getMonth()] + ' ' + now.getFullYear();
  document.getElementById('logPageSub').textContent = 'كل اجتماعات الفريق · ' + monthName;
  document.getElementById('logMSub').textContent = state.log.total + ' ميتنج · ' + monthName;
  document.getElementById('salesPageSub').textContent =
    AR_DAYS[now.getDay()] + ' ' + now.getDate() + ' ' + monthName + ' · فريق المبيعات';
  document.getElementById('telPageSub').textContent = 'الاجتماعات اللي سجلتها · ' + monthName;
}

/* ---------- الشاشة الحالية ---------- */

function renderCurrentView() {
  VIEWS.forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.classList.toggle('hidden', v !== state.ui.view);
  });

  // في شاشة «ميتنج جديد» بنخفي النافيجيشن السفلي عشان التركيز على الفورم
  const bn = document.querySelector('.bottomnav');
  if (bn) bn.style.display = state.ui.view === 'new' ? 'none' : '';

  if (state.ui.view === 'telesales') renderTelesales();
  if (state.ui.view === 'sales') renderSales();
  if (state.ui.view === 'new') renderNewForm();
  if (state.ui.view === 'log') renderLog();
  if (state.ui.view === 'clients') renderClients();
  if (state.ui.view === 'sheet') renderSheet();
  if (state.ui.view === 'team') renderTeam();
  if (state.ui.view === 'admin') renderAdmin();
  if (state.ui.view === 'settings') renderSettings();
}

/* ---------- قايمة الأفعال الصغيرة (⋯) ----------
   بتترسم في طبقة فوق الصفحة كلها، فمش بتتقص جوه الجدول أو الكارت. */
function renderMenuLayer() {
  const layer = document.getElementById('menuLayer');
  if (!layer) return;
  const menu = state.ui.cardMenu;
  if (!menu || !menu.id) { layer.innerHTML = ''; return; }

  const m = state.meetings.find(x => x.id === menu.id);
  if (!m) { layer.innerHTML = ''; return; }
  const mode = state.ui.view === 'sales' ? 'sales' : (state.ui.view === 'telesales' ? 'telesales' : 'log');
  const items = cardMenuItems(m, mode);
  if (!items.length) { layer.innerHTML = ''; return; }

  layer.innerHTML = '<div class="menu-backdrop" data-action="card-menu-close"></div>'
    + '<div class="menu-pop" style="top:' + menu.top + 'px;left:' + menu.left + 'px">'
    + items.map(it => '<button class="menu-item' + (it[2] ? ' ' + it[2] : '') + '"'
      + ' data-action="' + it[0] + '" data-id="' + m.id + '">' + it[1] + '</button>').join('')
    + '</div>';
}

function renderAll() {
  renderChrome();
  renderCurrentView();
  renderMenuLayer();
  // صناديق الكتابة اللي بتكبر لوحدها تتظبط بعد الرسم
  document.querySelectorAll('textarea.autogrow').forEach(el => autoGrow(el));
  ensureThemeButtons();      // زرار الوضع (فاتح/غامق) في هيدر الموبايل
  ensureBellButtons();       // جرس الإشعارات في هيدر الموبايل
  renderNotifPanel();        // لو اللوحة مفتوحة، بنحدّث محتواها
}

/* ---------- الإشعارات (الجرس) ---------- */

// أيقونة الجرس (نفس شكل اللي في التوب بار)
const ICON_BELL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">'
  + '<path d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5"/>'
  + '<path d="M10.3 19a2 2 0 0 0 3.4 0"/></svg>';

// بنحط جرس في كل هيدر موبايل (التوب بار مش بيظهر على الموبايل)
function ensureBellButtons() {
  if (!state.user) return;
  document.querySelectorAll('.mhead').forEach(head => {
    if (head.querySelector('[data-action="bell"]')) return;
    const btn = document.createElement('button');
    btn.className = 'icon-btn bell-btn';
    btn.setAttribute('data-action', 'bell');
    btn.setAttribute('aria-label', 'الإشعارات');
    btn.title = 'الإشعارات';
    btn.innerHTML = ICON_BELL + '<span class="badge bell-badge" hidden>0</span>';
    head.appendChild(btn);
  });
  updateBellBadges();
}

// تحديث كل شارات الجرس (الديسكتوب + الموبايل) من غير إعادة رسم الصفحة
function updateBellBadges() {
  const n = state.notif.unread || 0;
  document.querySelectorAll('.bell-badge, #bellBadge').forEach(b => {
    b.textContent = n > 99 ? '99+' : String(n);
    b.hidden = n === 0;
  });
}

// أيقونة صغيرة حسب نوع الإشعار
function notifIcon(kind) {
  const paths = {
    new_meeting: '<path d="M12 5v14M5 12h14"/>',
    accepted: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    rejected: '<path d="M6 6l12 12M18 6 6 18"/>',
    edited: '<path d="M4 20h4l10-10-4-4L4 16z"/>',
    done: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    cancelled: '<path d="M6 6l12 12M18 6 6 18"/>'
  };
  return '<span class="notif-ic n-' + kind + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" '
    + 'stroke="currentColor" stroke-width="2">' + (paths[kind] || paths.new_meeting) + '</svg></span>';
}

// رسم قائمة الإشعارات جوه اللوحة
function renderNotifPanel() {
  const panel = document.getElementById('notifPanel');
  if (!panel || panel.hidden) return;

  const list = document.getElementById('notifList');
  const empty = document.getElementById('notifEmpty');
  const items = state.notif.items || [];

  list.innerHTML = items.map(n => {
    const where = [n.company, n.client].filter(Boolean).join(' · ');
    return '<button class="notif-item' + (n.read ? '' : ' unread') + '" data-action="notif-open" '
      + 'data-id="' + n.id + '" data-meeting="' + (n.meetingId || '') + '">'
      + notifIcon(n.kind)
      + '<span class="notif-body">'
      + '<span class="notif-title">' + esc(n.title) + '</span>'
      + (where ? '<span class="notif-where">' + esc(where) + '</span>' : '')
      + '<span class="notif-meta">' + (n.actor ? esc(n.actor) + ' · ' : '') + stampHTML(n.createdAt) + '</span>'
      + '</span>'
      + (n.read ? '' : '<span class="notif-dot" aria-label="جديد"></span>')
      + '</button>';
  }).join('');

  empty.hidden = items.length > 0;
  const btn = document.getElementById('notifReadAll');
  if (btn) btn.hidden = (state.notif.unread || 0) === 0;
}

/* ---------- شاشة التيلي سيلز ---------- */

function myMeetings() {
  return state.meetings
    .filter(m => m.createdBy.id === state.user.id)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}

function renderTelesales() {
  const list = searchFilter(myMeetings());
  document.getElementById('telCount').textContent = list.length;

  // العدد بيبان في هيدر الموبايل كمان (مش في الديسكتوب بس)
  const hello = document.getElementById('telHelloCount');
  if (hello) hello.textContent = list.length + ' ميتنج مسجّل';

  document.getElementById('telList').innerHTML = list.length
    ? list.map(m => cardHTML(m, 'telesales')).join('')
    : '<div class="empty"><strong>لسه مفيش اجتماعات باسمك</strong>اضغط «ميتنج جديد» وسجّل أول مكالمة.</div>';

  const c = st => list.filter(m => m.status === st).length;
  document.getElementById('telKpis').innerHTML = [
    ['إجمالي اجتماعات', list.length, 'من أول الشهر', 'v'],
    ['بانتظار القرار', c('new'), 'مستنية السيلز', 'a'],
    ['مقبولة', c('accepted'), 'جاهزة للتنفيذ', 'g'],
    ['تمت', c('done'), 'خلصت', 'i'],
    ['ملغية', c('cancelled') + c('rejected'), 'مرفوضة أو ملغية', 'r']
  ].map(([label, num, sub, cls]) =>
    '<div class="kpi ' + cls + '"><div class="k-label"><i></i>' + label + '</div>'
    + '<div class="k-num">' + num + '</div><div class="k-sub">' + sub + '</div></div>'
  ).join('');
}

/* ---------- شاشة السيلز ---------- */

function renderSales() {
  const pending = searchFilter(state.meetings.filter(m => m.status === 'new')
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
  const accepted = searchFilter(state.meetings.filter(m => m.status === 'accepted')
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));

  document.getElementById('salesPending').textContent = pending.length + ' بانتظار قرار';
  document.getElementById('salesPendingList').innerHTML = pending.length
    ? pending.map(m => cardHTML(m, 'sales')).join('')
    : '<div class="empty"><strong>مفيش اجتماعات جديدة</strong>كل اللي جالك اتراجع.</div>';
  document.getElementById('salesAcceptedList').innerHTML = accepted.length
    ? accepted.map(m => cardHTML(m, 'sales')).join('')
    : '<div class="empty"><strong>مفيش اجتماعات مقبولة</strong>لما تقبل ميتنج هيظهر هنا لحد ما تنفذه.</div>';

  // مؤشرات الديسكتوب
  const today = todayISO();
  const month = new Date().getMonth();
  const inMonth = m => parseISO(m.date).getMonth() === month;

  document.getElementById('salesKpis').innerHTML = [
    ['بانتظار القرار', pending.length, 'محتاجة قبول أو رفض', 'a'],
    ['مقبولة اليوم', state.meetings.filter(m => m.status === 'accepted' && m.date === today).length, 'ميعادها النهاردة', 'g'],
    ['مرفوضة', state.meetings.filter(m => m.status === 'rejected').length, 'اترفضت', 'r'],
    ['تمت', state.meetings.filter(m => m.status === 'done').length, 'خلصت فعلاً', 'i'],
    ['إجمالي الشهر', state.meetings.filter(inMonth).length, AR_MONTHS[month] + ' ' + new Date().getFullYear(), 'v']
  ].map(([label, num, sub, cls]) =>
    '<div class="kpi ' + cls + '"><div class="k-label"><i></i>' + label + '</div>'
    + '<div class="k-num">' + num + '</div><div class="k-sub">' + sub + '</div></div>'
  ).join('');

  // فلاتر الديسكتوب
  const counts = {
    all: state.meetings.length,
    new: state.meetings.filter(m => m.status === 'new').length,
    accepted: state.meetings.filter(m => m.status === 'accepted').length,
    rejected: state.meetings.filter(m => m.status === 'rejected').length,
    done: state.meetings.filter(m => m.status === 'done').length
  };
  const labels = { all: 'الكل', new: 'جديد', accepted: 'مقبول', rejected: 'مرفوض', done: 'تم' };
  document.getElementById('salesFilters').innerHTML = Object.keys(counts).map(key =>
    '<button class="fchip' + (state.ui.salesFilter === key ? ' on' : '') + '" data-action="sales-filter" data-value="' + key + '">'
    + labels[key] + ' <span class="n">' + counts[key] + '</span></button>'
  ).join('') + '<span class="list-label">قائمة الاجتماعات · ' + counts.all + ' ميتنج</span>';

  // جدول الديسكتوب
  let rows = state.meetings.slice();
  if (state.ui.salesFilter !== 'all') rows = rows.filter(m => m.status === state.ui.salesFilter);
  rows = rows.sort((a, b) => {
    const rank = { new: 0, accepted: 1, rejected: 2, done: 3, cancelled: 4 };
    return (rank[a.status] - rank[b.status]) || (a.date + a.time).localeCompare(b.date + b.time);
  });
  rows = searchFilter(rows);

  document.getElementById('salesTableWrap').innerHTML = rows.length
    ? '<table class="table"><thead><tr>'
    + '<th>العميل / الشركة</th><th>الموعد</th><th>سجّله</th><th>السيلز</th><th>الحالة</th><th>الإجراء</th>'
    + '</tr></thead><tbody>' + rows.map(salesRowHTML).join('') + '</tbody></table>'
    : '<div class="empty" style="border:0"><strong>مفيش نتايج</strong>جرّب فلتر تاني أو امسح البحث.</div>';
}

/* ---------- شاشة السجل (بيانات السيرفر) ---------- */

function renderLog() {
  const log = state.log;
  const keys = ['all', 'new', 'accepted', 'rejected', 'done', 'cancelled'];
  const labels = { all: 'الكل', new: 'جديد', accepted: 'مقبول', rejected: 'مرفوض', done: 'تم', cancelled: 'ملغي' };

  // شيبس الحالة (موبايل)
  document.getElementById('logFiltersM').innerHTML = keys.map(k =>
    '<button class="fchip' + (state.ui.logFilter === k ? ' on' : '') + '" data-action="log-filter" data-value="' + k + '">'
    + labels[k] + '</button>'
  ).join('');

  // قوائم الفلاتر (ديسكتوب + موبايل)
  const statusOpts = keys.map(k => [k, labels[k] + ' (' + (log.counts[k] || 0) + ')']);
  const monthOpts = [['all', 'كل الشهور']].concat((log.months || []).map(mo =>
    [mo, AR_MONTHS[Number(mo.slice(5, 7)) - 1] + ' ' + mo.slice(0, 4)]));
  const memberOpts = [['all', 'كل الفريق']].concat((log.members || []).map(u => [u.id, u.name]));

  ['logStatusSel', 'logStatusSelM'].forEach(id => fillSelect(id, statusOpts, state.ui.logFilter));
  ['logMonthSel', 'logMonthSelM'].forEach(id => fillSelect(id, monthOpts, state.ui.logMonth));
  ['logMemberSel', 'logMemberSelM'].forEach(id => fillSelect(id, memberOpts, state.ui.logMember));

  // تجميع الموبايل حسب اليوم
  const groups = {};
  log.items.forEach(m => { (groups[m.date] = groups[m.date] || []).push(m); });
  document.getElementById('logListM').innerHTML = log.items.length
    ? Object.keys(groups).sort().reverse().map(day =>
      '<div class="day-label">' + dayLabel(day) + '</div>'
      + '<div class="cards">' + groups[day].map(m => cardHTML(m, 'log')).join('') + '</div>'
    ).join('')
    : '<div class="empty" style="margin-top:16px"><strong>مفيش اجتماعات في الفلتر ده</strong>جرّب فلتر تاني.</div>';

  const pagerM = document.getElementById('logPagerM');
  if (pagerM) {
    pagerM.innerHTML = log.pages > 1
      ? '<div class="pager"><span>صفحة ' + log.page + ' من ' + log.pages + '</span>'
        + '<span class="pages">' + pagerHTML(log.page, log.pages) + '</span></div>'
      : '';
  }

  // جدول الديسكتوب + الترقيم
  document.getElementById('logTableWrap').innerHTML = log.items.length
    ? '<table class="table"><thead><tr>'
    + '<th>العميل / الشركة</th><th>الموبايل</th><th>الموعد</th><th>سجّله</th>'
    + '<th>قرار السيلز</th><th>الحالة</th><th>السيلز</th><th>ملاحظة / سبب الرفض</th>'
    + (isAdmin() ? '<th></th>' : '')
    + '</tr></thead><tbody>' + log.items.map(logRowHTML).join('') + '</tbody></table>'
    + '<div class="pager">'
    + '<span>عرض ' + ((log.page - 1) * log.pageSize + 1) + '-' + Math.min(log.page * log.pageSize, log.total)
    + ' من ' + log.total + ' ميتنج</span>'
    + '<span class="pages">' + pagerHTML(log.page, log.pages) + '</span>'
    + '</div>'
    : '<div class="empty" style="border:0"><strong>مفيش اجتماعات في الفلتر ده</strong>جرّب فلتر تاني أو امسح البحث.</div>';
}

/* ---------- الشيت: العملاء اللي اتقبلوا ----------
   الصفوف دي بتتكتب لوحدها أول ما السيلز يقبل الميتنج،
   وبنعرض هنا البيانات اللي اتقبلت + البريف اللي اتكتب بعدها. */

// '2026-12' → «ديسمبر 2026»
function monthLabel(ym) {
  const parts = String(ym || '').split('-');
  const idx = Number(parts[1]) - 1;
  return (AR_MONTHS[idx] || ym) + ' ' + (parts[0] || '');
}

// ترقيم صفحات الشيت (مختلف عن ترقيم السجل)
function sheetPagerHTML(page, pages) {
  let out = '<button data-action="sheet-page" data-value="' + (page - 1) + '"' + (page === 1 ? ' disabled' : '') + '>›</button>';
  for (let i = 1; i <= pages; i++) {
    if (pages > 6 && i !== 1 && i !== pages && Math.abs(i - page) > 1) {
      if (i === 2 || i === pages - 1) out += '<button disabled>…</button>';
      continue;
    }
    out += '<button data-action="sheet-page" data-value="' + i + '"' + (i === page ? ' class="on"' : '') + '>' + i + '</button>';
  }
  out += '<button data-action="sheet-page" data-value="' + (page + 1) + '"' + (page === pages ? ' disabled' : '') + '>‹</button>';
  return out;
}

// كارت العميل على الموبايل
function sheetCardHTML(r) {
  return '<article class="mcard sheet-card">'
    + '<div class="mcard-head">'
    + '<div>'
    + '<h3>' + esc(r.company || r.client) + '</h3>'
    + '<div class="meta">' + esc(r.client) + '<span class="sep">·</span>' + phoneHTML(r.phone) + '</div>'
    + '<div class="meta"><bdi>' + dayLabel(r.date) + '</bdi><span class="sep">·</span>' + timeHTML(r.time) + '</div>'
    + '<div class="meta">السيلز: ' + esc(r.salesRep || '—') + '</div>'
    + '</div>'
    + statusChip(r.status)
    + '</div>'
    + '<div class="sheet-meta">اتقبل ' + stampHTML(r.approvedAt)
    + (r.approvedBy ? ' · ' + esc(r.approvedBy) : '')
    + (r.loggedBy ? ' · سجّله ' + esc(r.loggedBy) : '')
    + '</div>'
    + (r.brief.sales
      ? '<div class="sheet-brief-box"><b>بريف السيلز</b><p>' + esc(r.brief.sales) + '</p></div>'
      : '')
    + (r.brief.telesales
      ? '<div class="sheet-brief-box tel"><b>بريف التيلي سيلز</b><p>' + esc(r.brief.telesales) + '</p></div>'
      : '')
    + (waButtonHTML(r.phone) ? '<div class="sheet-wa">' + waButtonHTML(r.phone) + '</div>' : '')
    + '<div class="mfoot"><span>ملفات: ' + (r.files || 0) + '</span>'
    + '<span>' + (FOLLOWUP_LABELS[r.followup] || '') + '</span></div>'
    + '</article>';
}

// صف الجدول على الديسكتوب
function sheetRowHTML(r) {
  return '<tr>'
    + '<td style="white-space:nowrap">' + stampHTML(r.approvedAt) + '</td>'
    + '<td><b>' + esc(r.client) + '</b><div class="who-sub">' + phoneHTML(r.phone) + '</div></td>'
    + '<td>' + esc(r.company || '—') + '</td>'
    + '<td style="white-space:nowrap"><bdi>' + dayLabel(r.date) + '</bdi><div class="who-sub">' + timeHTML(r.time) + '</div></td>'
    + '<td>' + esc(r.salesRep || '—') + '</td>'
    + '<td>' + esc(r.loggedBy || '—') + '</td>'
    + '<td class="sheet-brief">' + (r.brief.sales ? esc(r.brief.sales) : '<span style="color:var(--dim)">—</span>') + '</td>'
    + '<td>' + statusChip(r.status) + '</td>'
    + '<td class="sheet-wa-cell">' + waButtonHTML(r.phone) + '</td>'
    + '</tr>';
}

function renderSheet() {
  const d = state.sheet || { items: [], total: 0, allTotal: 0, page: 1, pages: 1, months: [] };
  const sub = d.allTotal
    ? d.allTotal + ' عميل متقبول · بيتسجلوا لوحدهم أول ما السيلز يقبل'
    : 'لسه مفيش عملاء متقبلين';

  const mSub = document.getElementById('sheetMSub');
  if (mSub) mSub.textContent = sub;
  const pSub = document.getElementById('sheetPageSub');
  if (pSub) pSub.textContent = sub;

  // فلتر الشهور
  const box = document.getElementById('sheetMonths');
  if (box) {
    const cur = state.ui.sheetMonth || 'all';
    const months = (d.months || []).map(m => [m.month, monthLabel(m.month) + ' (' + m.count + ')']);
    box.innerHTML = [['all', 'الكل']].concat(months)
      .map(pair => '<button class="fchip' + (cur === pair[0] ? ' on' : '') + '"'
        + ' data-action="sheet-month" data-value="' + pair[0] + '">' + pair[1] + '</button>')
      .join('');
  }

  const emptyMsg = '<div class="empty"><strong>مفيش عملاء في الشيت لسه</strong>'
    + 'أول ما السيلز يقبل ميتنج، بيانات العميل بتنزل هنا لوحدها.</div>';

  // موبايل
  const listM = document.getElementById('sheetListM');
  if (listM) {
    listM.innerHTML = d.items.length
      ? '<div class="cards">' + d.items.map(sheetCardHTML).join('') + '</div>'
      : emptyMsg;
  }

  // ديسكتوب
  const wrap = document.getElementById('sheetTableWrap');
  if (wrap) {
    wrap.innerHTML = d.items.length
      ? '<table class="table"><thead><tr>'
      + '<th>اتقبل</th><th>العميل</th><th>الشركة</th><th>الميتنج</th>'
      + '<th>السيلز</th><th>سجّله</th><th>بريف السيلز</th><th>الحالة</th>'
      + '<th class="sheet-wa-th">واتساب</th>'
      + '</tr></thead><tbody>' + d.items.map(sheetRowHTML).join('') + '</tbody></table>'
      + '<div class="pager">'
      + '<span>عرض ' + ((d.page - 1) * d.pageSize + 1) + '-' + Math.min(d.page * d.pageSize, d.total)
      + ' من ' + d.total + ' عميل</span>'
      + '<span class="pages">' + sheetPagerHTML(d.page, d.pages) + '</span>'
      + '</div>'
      : '<div class="empty" style="border:0"><strong>مفيش عملاء في الشيت لسه</strong>'
      + 'أول ما السيلز يقبل ميتنج، بيانات العميل بتنزل هنا لوحدها.</div>';
  }

  const pager = document.getElementById('sheetPager');
  if (pager) {
    pager.innerHTML = d.pages > 1
      ? '<div class="pager m-only"><span>صفحة ' + d.page + ' من ' + d.pages + '</span>'
      + '<span class="pages">' + sheetPagerHTML(d.page, d.pages) + '</span></div>'
      : '';
  }
}

/* ---------- شاشة الفريق ---------- */

// أرقام كل واحد في سطر: التيلي دخل كام، والسيلز أخد كام
function userCountsText(p) {
  if (p.role === 'sales') return 'أخد ' + (p.taken || 0) + ' ميتنج · نفّذ ' + (p.done || 0);
  if (p.role === 'telesales') return 'دخل ' + (p.logged || 0) + ' ميتنج';
  return 'قرر ' + (p.decided || 0) + ' ميتنج';
}

// الرقم الكبير اللي بيبان في آخر سطر كل واحد
function userCountNumber(p) {
  if (p.role === 'sales') return p.taken || 0;
  if (p.role === 'telesales') return p.logged || 0;
  return p.decided || 0;
}

function renderTeam() {
  const people = state.team || [];
  document.getElementById('teamList').innerHTML = '<div class="panel">'
    + (people.length ? people.map(p => '<div class="team-row">'
      + avatarHTML(p.name, p.photo)
      + '<div style="flex:1"><div class="s-t">' + esc(p.name) + (p.isActive ? '' : ' · موقوف') + '</div>'
      + '<div class="s-d">' + roleLabel(p.role) + ' · ' + userCountsText(p) + '</div></div>'
      + '<span class="cnt cnt--big">' + userCountNumber(p) + '</span>'
      + '</div>').join('') : '<div class="s-d">مفيش بيانات لسه.</div>')
    + '</div>';
}

/* ---------- شاشة المستخدمين (أدمن) ---------- */

// شيبس حالة الحساب
function userStatusChip(status) {
  const map = {
    pending: { label: 'بانتظار الموافقة', cls: 'new' },
    approved: { label: 'مقبول', cls: 'accepted' },
    rejected: { label: 'مرفوض', cls: 'rejected' }
  };
  const s = map[status] || map.pending;
  return '<span class="chip chip--' + s.cls + '">' + s.label + '</span>';
}

// كل الطلبات المستنية قرار (سواء مربوطة باسم في القائمة أو طلب جديد)
function pendingRequests() {
  const fromUsers = (state.users || []).filter(u => u.status === 'pending');
  const fromRoster = (state.roster || []).filter(u => u.status === 'pending');
  return fromUsers.concat(fromRoster);
}

// الشيبس اللي بيبان جنب كل مستخدم: التيلي دخل كام، والسيلز أخد كام
function userCountLabel(u) {
  if (u.role === 'sales') return 'أخد ' + (u.taken || 0);
  if (u.role === 'telesales') return 'دخل ' + (u.logged || 0);
  return 'قرر ' + (u.decided || 0);
}

// محرّر بيانات المستخدم (أدمن): الاسم والموبايل
function userEditorHTML(u) {
  const e = state.ui.userEdit;
  return '<div class="user-edit">'
    + '<div class="edit-row">'
    + '<input class="input" id="editName" type="text" maxlength="60" value="' + esc(e.name || '') + '" placeholder="اسم المستخدم">'
    + '<input class="input" id="editMobile" type="tel" maxlength="15" value="' + esc(e.mobile || '') + '" placeholder="الموبايل (اختياري)">'
    + '</div>'
    + '<div class="edit-row">'
    + '<button class="btn btn-primary btn-xs" data-action="user-edit-save" data-id="' + u.id + '">حفظ</button>'
    + '<button class="btn btn-ghost btn-xs" data-action="user-edit-cancel">إلغاء</button>'
    + '</div></div>';
}

function renderAdmin() {
  const newcomers = state.users || [];                 // طلبات جديدة + ناس دخلوا
  const roster = state.roster || [];                   // قائمة الفريق المتوقع
  const newRequests = newcomers.filter(u => u.status === 'pending');

  /* ---------- ١) طلبات جديدة (مش على قائمة الفريق) ---------- */
  const pendingBox = document.getElementById('adminPending');
  if (pendingBox) {
    pendingBox.hidden = newRequests.length === 0;
    pendingBox.innerHTML =
      '<div class="pending-head"><h3>طلبات جديدة</h3>'
      + '<span class="count">' + newRequests.length + '</span></div>'
      + (newRequests.length ? newRequests.map(u => {
        // لو اسم جوجل فيه اسم من القائمة، بنختاره تلقائيًا (تسهيل على الأدمن)
        const invited = roster.filter(r => r.status === 'invited');
        const guess = invited.find(r => nameLooksSame(r.name, u.name));
        const options = '<option value="">من غير ربط (اسم جديد)</option>'
          + invited.map(r =>
            '<option value="' + r.id + '"' + (guess && guess.id === r.id ? ' selected' : '') + '>'
            + esc(r.name) + ' — ' + roleLabel(r.role) + '</option>'
          ).join('');

        return '<div class="team-row" style="flex-wrap:wrap;gap:8px">'
          + avatarHTML(u.name, u.photo)
          + '<div style="flex:1;min-width:130px">'
          + '<div class="s-t">' + esc(u.name) + '</div>'
          + '<div class="s-d"><bdi dir="ltr">' + esc(u.email || '—') + '</bdi> · طلب انضمام</div>'
          + '</div>'
          + '<select class="sel" data-role-link data-id="' + u.id + '" style="width:auto;min-width:150px;height:34px;font-size:12px;padding:0 8px">'
          + options + '</select>'
          + '<button class="btn btn-accept btn-xs" data-action="user-approve" data-id="' + u.id + '">موافقة</button>'
          + '<button class="btn btn-reject btn-xs" data-action="user-reject" data-id="' + u.id + '">رفض</button>'
          + '</div>';
      }).join('') : '<div class="s-d">مفيش طلبات جديدة.</div>');
  }

  /* ---------- ٢) قائمة الفريق المتوقع، مقسومة حسب الدور ---------- */
  const rosterBox = document.getElementById('adminRoster');
  if (rosterBox) {
    const groups = ['telesales', 'sales', 'admin'].map(role => {
      const people = roster.filter(r => r.role === role);
      if (!people.length) return '';

      const rows = people.map(r => {
        const invited = r.status === 'invited';
        const pending = r.status === 'pending';

        const roleOpts = ['telesales', 'sales', 'admin'].map(x =>
          '<option value="' + x + '"' + (r.role === x ? ' selected' : '') + '>' + roleLabel(x) + '</option>'
        ).join('');

        return '<div class="team-row" style="flex-wrap:wrap;gap:8px">'
          + avatarHTML(r.name, r.photo)
          + '<div style="flex:1;min-width:120px">'
          + '<div class="s-t">' + esc(r.name) + '</div>'
          + '<div class="s-d">' + (r.email ? '<bdi dir="ltr">' + esc(r.email) + '</bdi>' : 'لم يسجّل بعد') + '</div>'
          + '</div>'
          + (invited
            ? '<span class="chip chip--new">لم يسجّل بعد</span>'
              + '<button class="btn btn-ghost btn-xs" data-action="roster-remove" data-id="' + r.id + '">مسح</button>'
            : userStatusChip(r.status))
          + (pending
            ? '<button class="btn btn-accept btn-xs" data-action="user-approve" data-id="' + r.id + '">موافقة</button>'
              + '<button class="btn btn-reject btn-xs" data-action="user-reject" data-id="' + r.id + '">رفض</button>'
              + '<button class="btn btn-ghost btn-xs" data-action="roster-release" data-id="' + r.id + '">مش هو</button>'
            : '')
          + (!invited && !pending
            ? '<select class="sel" data-action="user-role" data-id="' + r.id + '" style="width:auto;min-width:96px;height:32px;font-size:12px;padding:0 8px">' + roleOpts + '</select>'
              + '<button class="btn btn-ghost btn-xs" data-action="user-toggle" data-id="' + r.id + '">'
              + (r.isActive ? 'إيقاف' : 'تشغيل') + '</button>'
              + '<button class="btn btn-ghost btn-xs" data-action="user-photo" data-id="' + r.id + '">'
              + (r.photo ? 'تغيير الصورة' : 'إضافة صورة') + '</button>'
            : '')
          + '</div>';
      }).join('');

      return '<div class="section-label" style="margin-top:14px">' + roleLabel(role) + '</div>' + rows;
    }).join('');

    rosterBox.innerHTML = '<h3>قائمة الفريق المتوقع</h3>'
      + '<div class="s-d" style="margin-bottom:4px">أسماء الفريق المتوقع: تقدر تضيف حد بنفسك بالاسم والدور. أول ما يدخل بجوجل، اسمه هنا بياخد إيميله بعد موافقتك.</div>'
      + (groups || '<div class="s-d">مفيش أسماء في القائمة.</div>')
      + '<div class="team-row" style="gap:8px;flex-wrap:wrap;margin-top:12px">'
      + '<input class="input" id="rosterName" type="text" placeholder="اسم الشخص" style="flex:1;min-width:120px;height:38px;min-height:38px;font-size:13px">'
      + '<select class="sel" id="rosterRole" style="width:auto;height:38px;font-size:12px">'
      + '<option value="telesales">تيلي سيلز</option><option value="sales">سيلز</option><option value="admin">أدمن</option></select>'
      + '<button class="btn btn-ghost btn-xs" data-action="roster-add" style="height:38px">إضافة مستخدم</button>'
      + '</div>';
  }

  /* ---------- ٣) ناس دخلوا من غير ما يكونوا على القائمة ---------- */
  const box = document.getElementById('adminUsers');
  if (!box) return;

  const others = newcomers.filter(u => u.status !== 'pending');
  const rows = others.map(u => {
    const me = u.id === state.user.id;
    const roleOpts = ['telesales', 'sales', 'admin'].map(r =>
      '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + roleLabel(r) + '</option>'
    ).join('');

    return '<div class="team-row" style="flex-wrap:wrap;gap:8px">'
      + avatarHTML(u.name, u.photo)
      + '<div style="flex:1;min-width:130px">'
      + '<div class="s-t">' + esc(u.name) + (me ? ' <span class="who-sub">(انت)</span>' : '') + '</div>'
      + '<div class="s-d"><bdi dir="ltr">' + esc(u.email || u.mobile || '—') + '</bdi> · '
      + (u.isActive ? 'نشط' : 'موقوف') + '</div>'
      + '</div>'
      + '<span class="cnt">' + userCountLabel(u) + '</span>'
      + userStatusChip(u.status)
      + '<button class="btn btn-ghost btn-xs" data-action="user-edit" data-id="' + u.id + '">تعديل</button>'
      + '<select class="sel" data-action="user-role" data-id="' + u.id + '" style="width:auto;min-width:104px;height:34px;font-size:12px;padding:0 8px"' + (me ? ' disabled' : '') + '>' + roleOpts + '</select>'
      + '<button class="btn btn-xs ' + (u.role === 'admin' ? 'btn-accept' : 'btn-ghost') + '" data-action="toggle-admin" data-id="' + u.id + '" data-role="' + u.role + '"' + (me ? ' disabled' : '') + '>'
      + (u.role === 'admin' ? 'شيل صلاحية الأدمن' : 'خلّيه أدمن') + '</button>'
      + '<button class="btn btn-ghost btn-xs" data-action="user-photo" data-id="' + u.id + '">'
      + (u.photo ? 'تغيير الصورة' : 'إضافة صورة') + '</button>'
      + '<button class="btn btn-ghost btn-xs" data-action="user-toggle" data-id="' + u.id + '"' + (me ? ' disabled' : '') + '>'
      + (u.isActive ? 'إيقاف' : 'تشغيل') + '</button>'
      + '</div>'
      + (state.ui.userEdit && state.ui.userEdit.id === u.id ? userEditorHTML(u) : '');
  }).join('');

  box.hidden = others.length === 0;
  box.innerHTML = '<h3>حسابات خارج القائمة</h3>'
    + (rows || '<div class="s-d">مفيش.</div>');
}

// مقارنة بسيطة بين اسم جوجل واسم القائمة (عشان نختار الربط تلقائيًا)
function nameLooksSame(rosterName, googleName) {
  const clean = t => String(t || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
  const a = clean(rosterName);
  const b = clean(googleName);
  if (!a || !b) return false;
  return b === a || b.split(/\s+/).includes(a) || b.startsWith(a + ' ') || a.startsWith(b + ' ');
}

/* ---------- شاشة الإعدادات ---------- */
/* ---------- شاشة العملاء ----------
   كل عميل عنده ملف PDF، مع حالة متابعة يقدر يغيّرها (لسه / اتكلمت / خلص) */
const FOLLOWUP_LABELS = { new: 'لسه', talked: 'اتكلمت', done: 'خلص' };

function followupHTML(c) {
  const st = (c.followup && c.followup.status) || 'new';
  const keys = ['new', 'talked', 'done'];
  return '<div class="followup">'
    + '<span class="followup-label">المتابعة</span>'
    + keys.map(k => '<button class="chip chip--fu' + (st === k ? ' on' : '') + '"'
        + ' data-action="followup" data-id="' + c.meetingId + '" data-status="' + k + '">'
        + FOLLOWUP_LABELS[k] + '</button>').join('')
    + (c.followup && c.followup.at
      ? '<span class="file-meta">آخر تحديث ' + stampHTML(c.followup.at)
        + (c.followup.by && c.followup.by.name ? ' · ' + esc(c.followup.by.name) : '') + '</span>'
      : '')
    + '</div>';
}

// بريفين العميل في تبويب «العملاء» (قراءة بس)
function clientBriefsHTML(c) {
  const b = c.briefs || {};
  return [['sales', 'بريف السيلز'], ['telesales', 'بريف التيلي سيلز']]
    .filter(pair => b[pair[0]] && b[pair[0]].text)
    .map(pair => '<div class="brief brief--' + pair[0] + '">'
      + '<div class="brief-head"><span class="brief-title">' + pair[1] + '</span>'
      + (b[pair[0]].at ? '<span class="file-meta">' + stampHTML(b[pair[0]].at) + '</span>' : '')
      + '</div><div class="brief-text">' + esc(b[pair[0]].text) + '</div></div>')
    .join('');
}

function renderClients() {
  const list = state.clients || [];
  const sub = list.length ? list.length + ' عميل عنده ملفات' : 'مفيش عملاء عندهم ملفات لسه';
  const mSub = document.getElementById('clientsMSub');
  if (mSub) mSub.textContent = sub;
  const pSub = document.getElementById('clientsPageSub');
  if (pSub) pSub.textContent = sub;

  // فلتر الحالة
  const filters = document.getElementById('clientsFilters');
  if (filters) {
    const cur = state.ui.clientFilter || 'all';
    filters.innerHTML = [['all', 'الكل'], ['new', 'لسه'], ['talked', 'اتكلمت'], ['done', 'خلص']]
      .map(pair => '<button class="fchip' + (cur === pair[0] ? ' on' : '') + '"'
        + ' data-action="client-filter" data-value="' + pair[0] + '">' + pair[1] + '</button>')
      .join('');
  }

  const box = document.getElementById('clientsList');
  if (!box) return;

  if (!list.length) {
    box.innerHTML = '<div class="empty">مفيش عملاء عندهم ملفات لسه.<br>'
      + 'ارفع PDF على أي ميتنج من صفحة الاجتماعات، والعميل هيظهر هنا لوحده.</div>';
    return;
  }

  // كارت عميل واحد
  function clientCard(c) {
    // أسماء اللي عملوا الـ PDF (من غير تكرار)
    const names = [];
    (c.files || []).forEach(f => {
      if (names.indexOf(f.uploadedBy.name) === -1) names.push(f.uploadedBy.name);
    });

    return '<article class="mcard client-card">'
      + '<div class="mcard-head">'
      + '<div>'
      + '<h3>' + esc(c.company || c.client) + '</h3>'
      + '<div class="meta">' + esc(c.client) + '<span class="sep">·</span>' + phoneHTML(c.phone) + '</div>'
      + '<div class="meta"><bdi>' + dayLabel(c.meetingDate) + '</bdi><span class="sep">·</span>' + timeHTML(c.meetingTime) + '</div>'
      + '</div>'
      + statusChip(c.status)
      + '</div>'
      + clientBriefsHTML(c)
      + '<div class="files">' + (c.files || []).map(fileRowHTML).join('') + '</div>'
      + '<div class="file-meta" style="margin-top:6px">عمل الـ PDF: ' + esc(names.join('، ') || '—')
      + ' · ' + c.filesCount + ' ملف</div>'
      + followupHTML(c)
      + '</article>';
  }

  // لو بنعرض الكل: فاصل مسمّى بين كل حالة متابعة والتانية
  const filter = state.ui.clientFilter || 'all';
  if (filter === 'all') {
    const groups = [['new', 'لسه'], ['talked', 'اتكلمت'], ['done', 'خلص']];
    box.innerHTML = groups.map(pair => {
      const items = list.filter(c => ((c.followup && c.followup.status) || 'new') === pair[0]);
      if (!items.length) return '';
      return '<div class="group-divider"><span>' + pair[1] + '</span>'
        + '<span class="gd-count">' + items.length + '</span></div>'
        + items.map(clientCard).join('');
    }).join('');
  } else {
    box.innerHTML = list.map(clientCard).join('');
  }
}

function renderSettings() {
  // بيانات المستخدم بتتملا في renderChrome
  const box = document.getElementById('nameRow');
  if (!box || !state.user) return;

  if (state.ui.nameEdit) {
    box.innerHTML = '<div class="name-edit">'
      + '<div class="s-t">اسمك في النظام</div>'
      + '<div class="s-d">ده الاسم اللي الفريق بيشوفه في الميتنجات والسجل. غيّره لاسمك الحقيقي بدل اسم حساب جوجل.</div>'
      + '<div class="edit-row">'
      + '<input class="input" id="myNameInput" type="text" maxlength="60" placeholder="اكتب اسمك" value="' + esc(state.user.name || '') + '">'
      + '<button class="btn btn-primary btn-xs" data-action="name-save">حفظ</button>'
      + '<button class="btn btn-ghost btn-xs" data-action="name-cancel">إلغاء</button>'
      + '</div></div>';
  } else {
    box.innerHTML = '<div class="name-view">'
      + '<div><div class="s-t">اسمك في النظام</div>'
      + '<div class="s-d">' + esc(state.user.name || '—') + ' · ده اللي بيظهر للفريق</div></div>'
      + '<button class="btn btn-ghost btn-xs" data-action="name-edit">تغيير الاسم</button>'
      + '</div>';
  }
}
