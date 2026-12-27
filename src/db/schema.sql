/* =========================================================
   ICONIC — هيكل قاعدة البيانات (SQLite)
   كل جدول مكتوب فوقه شرح بسيط، وكل عمود جنبه معناه
   ========================================================= */

-- المؤسسة: دلوقتي فيه مؤسسة واحدة بس (ICONIC)،
-- بس الجدول موجود من الأول عشان الانتقال لشركات متعددة بعدين يبقى سهل
CREATE TABLE IF NOT EXISTS organisations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  created_at  TEXT    NOT NULL
);

-- المستخدمين: الدخول بقى بحساب جوجل، فمفيش كلمة سر هنا
-- status:
--   invited  = اسم في قائمة الفريق المتوقع، لسه مسجّلش دخول
--   pending  = سجّل دخول بجوجل ومستني موافقة المدير
--   approved = مسموح له يدخل
--   rejected = مرفوض
CREATE TABLE IF NOT EXISTS users (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id       INTEGER NOT NULL DEFAULT 1 REFERENCES organisations(id),
  name         TEXT    NOT NULL,                                  -- الاسم اللي بيظهر في النظام (من جوجل)
  email        TEXT,                                              -- إيميل جوجل (فاضي للحسابات القديمة/التجريبية)
  mobile       TEXT,                                              -- موبايل (اختياري، للحسابات القديمة)
  role         TEXT    NOT NULL DEFAULT 'telesales'
               CHECK (role IN ('telesales','sales','admin')),
  status       TEXT    NOT NULL DEFAULT 'pending'
               CHECK (status IN ('invited','pending','approved','rejected')),
  is_active    INTEGER NOT NULL DEFAULT 1,                        -- 0 = موقوف (مش بيدخل)
  google_sub   TEXT,                                              -- المعرّف الثابت بتاع حساب جوجل
  is_roster    INTEGER NOT NULL DEFAULT 0,                        -- 1 = اسم في قائمة الفريق المتوقع
  first_name   TEXT,                                              -- الاسم الأول (إنجليزي، من شاشة التسجيل)
  last_name    TEXT,                                              -- اسم العائلة (إنجليزي)
  profile_done INTEGER NOT NULL DEFAULT 0,                        -- 1 = خلّص شاشة الاسم والدور
  photo        TEXT,                                              -- اسم ملف الصورة في مجلد uploads
  prev_role    TEXT,                                              -- دوره قبل ما يتعمل أدمن (عشان الرجوع)
  theme        TEXT,                                              -- وضع الشكل: dark أو light (فاضي = غامق)
  decided_by   INTEGER REFERENCES users(id),                      -- مين وافق أو رفض
  decided_at   TEXT,                                              -- وقت القرار
  created_at   TEXT    NOT NULL,
  updated_at   TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_org    ON users(org_id);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
-- الإيميل لازم يكون فريد، بس الحسابات القديمة اللي من غير إيميل مسموح تتكرر (NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email      ON users(email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;

-- الميتنجات
CREATE TABLE IF NOT EXISTS meetings (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id         INTEGER NOT NULL DEFAULT 1 REFERENCES organisations(id),
  client_name    TEXT    NOT NULL,                                  -- اسم العميل
  client_mobile  TEXT    NOT NULL,                                  -- موبايل العميل (أرقام بس)
  company        TEXT    NOT NULL DEFAULT '',                       -- الشركة (اختياري)
  meeting_date   TEXT    NOT NULL,                                  -- التاريخ YYYY-MM-DD
  meeting_time   TEXT    NOT NULL,                                  -- الوقت HH:MM (24 ساعة)
  note           TEXT    NOT NULL DEFAULT '',                       -- ملاحظة قصيرة
  status         TEXT    NOT NULL DEFAULT 'new'
                 CHECK (status IN ('new','accepted','rejected','done','cancelled')),
  created_by     INTEGER NOT NULL REFERENCES users(id),             -- التيلي سيلز اللي سجّله
  sales_rep_id   INTEGER REFERENCES users(id),                      -- السيلز اللي هيدخل الميتنج (اختياري، الأدمن بيصححه بعدين)
  created_at     TEXT    NOT NULL,                                  -- وقت التسجيل (ISO)
  decided_by     INTEGER REFERENCES users(id),                      -- آخر واحد خد قرار
  decided_at     TEXT,                                              -- وقت القرار (ISO)
  accepted_by    INTEGER REFERENCES users(id),                      -- اللي قبله (لو اتقبل)
  accepted_at    TEXT,
  reject_chip    TEXT    NOT NULL DEFAULT '',                       -- سبب الرفض الجاهز
  reject_text    TEXT    NOT NULL DEFAULT '',                       -- تفاصيل الرفض
  tel_brief      TEXT    NOT NULL DEFAULT '',                       -- بريف التيلي سيلز (اللي سجّل الميتنج)
  tel_brief_at   TEXT,                                              -- آخر حفظ لبريف التيلي سيلز
  tel_brief_by   INTEGER REFERENCES users(id),                      -- مين كتبه
  brief          TEXT    NOT NULL DEFAULT '',                       -- بريف السيلز (تقرير الاجتماع)
  brief_at       TEXT,                                              -- آخر حفظ للبريف
  brief_by       INTEGER REFERENCES users(id),                      -- مين كتبه
  followup_status TEXT   NOT NULL DEFAULT 'new',                    -- متابعة العميل: new / talked / done
  followup_at    TEXT,                                              -- آخر مرة اتغيرت المتابعة
  followup_by    INTEGER REFERENCES users(id),                      -- مين غيّرها
  updated_at     TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_meetings_org_status ON meetings(org_id, status);
CREATE INDEX IF NOT EXISTS idx_meetings_date       ON meetings(meeting_date);
CREATE INDEX IF NOT EXISTS idx_meetings_created_by ON meetings(created_by);

-- سجل التغييرات: كل تغيير في حالة أي ميتنج بيتسجل هنا (مفيش حاجة بتضيع)
CREATE TABLE IF NOT EXISTS meeting_history (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id   INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  from_status  TEXT,                                                -- الحالة قبل التغيير (فاضي = أول إنشاء)
  to_status    TEXT    NOT NULL,                                    -- الحالة بعد التغيير
  action       TEXT    NOT NULL,                                    -- create / accept / reject / done / cancel
  reason_chip  TEXT    NOT NULL DEFAULT '',
  reason_text  TEXT    NOT NULL DEFAULT '',
  actor_id     INTEGER REFERENCES users(id),                        -- مين عمل التغيير
  actor_name   TEXT    NOT NULL DEFAULT '',
  actor_role   TEXT    NOT NULL DEFAULT '',
  created_at   TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_meeting ON meeting_history(meeting_id);

-- الجلسات: التوكن اللي في الكوكي مربوط باليوزر هنا
CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,                                     -- توكن عشوائي
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT    NOT NULL,
  expires_at  TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- إعدادات داخلية للسيرفر (مش بيانات الفريق)
-- دلوقتي فيها حاجة واحدة: سر توقيع الجلسة لما ميكونش متحدد في متغيرات البيئة
CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,                                          -- اسم الإعداد
  value  TEXT NOT NULL                                              -- قيمته
);

-- ملفات العملاء (PDF) المرفوعة على الميتنج
-- الملف نفسه بيتحفظ على القرص في مجلد uploads، وهنا بنحفظ بياناته بس
CREATE TABLE IF NOT EXISTS meeting_files (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id    INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  original_name TEXT    NOT NULL,                                   -- اسم الملف اللي المستخدم رفعه
  stored_name   TEXT    NOT NULL,                                   -- الاسم العشوائي على القرص
  mime_type     TEXT    NOT NULL DEFAULT 'application/pdf',
  size_bytes    INTEGER NOT NULL DEFAULT 0,                         -- الحجم بالبايت
  uploaded_by   INTEGER NOT NULL REFERENCES users(id),              -- مين رفعه
  created_at    TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_meeting ON meeting_files(meeting_id);

-- الإشعارات (جرس التنبيهات في التوب بار)
-- كل صف = إشعار لمستخدم واحد على حدث واحد في ميتنج واحد.
-- dedupe_key بيمنع التكرار: نفس الحدث مش بيوصل لنفس المستخدم مرتين.
CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- مين هيشوف الإشعار
  meeting_id  INTEGER REFERENCES meetings(id) ON DELETE CASCADE,         -- الميتنج اللي الإشعار عنه
  kind        TEXT    NOT NULL,                                          -- new_meeting / accepted / rejected / edited / done / cancelled
  title       TEXT    NOT NULL,                                          -- العنوان اللي بيظهر
  body        TEXT    NOT NULL DEFAULT '',                               -- تفاصيل قصيرة (مين عمل إيه)
  client_name TEXT    NOT NULL DEFAULT '',                               -- اسم العميل وقت الحدث
  company     TEXT    NOT NULL DEFAULT '',                               -- الشركة وقت الحدث
  actor_id    INTEGER,                                                   -- مين عمل الحدث
  actor_name  TEXT    NOT NULL DEFAULT '',
  dedupe_key  TEXT    NOT NULL UNIQUE,                                   -- مفتاح منع التكرار
  created_at  TEXT    NOT NULL,
  read_at     TEXT                                                       -- اتقرأ امتى (NULL = لسه جديد)
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_notif_meeting ON notifications(meeting_id);

-- الشيت: العملاء اللي اتقبلوا
-- كل صف بيتكتب أول ما السيلز يقبل الميتنج، وبيحفظ بيانات العميل
-- اللي اتقبلت وقت الموافقة بالظبط (snapshot) + مين قبله وامتى.
CREATE TABLE IF NOT EXISTS approved_clients (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id       INTEGER NOT NULL UNIQUE REFERENCES meetings(id) ON DELETE CASCADE,
  client_name      TEXT    NOT NULL,                                 -- اسم العميل وقت القبول
  client_mobile    TEXT    NOT NULL,                                 -- موبايل العميل
  company          TEXT    NOT NULL DEFAULT '',                      -- الشركة
  meeting_date     TEXT    NOT NULL,                                 -- تاريخ الميتنج
  meeting_time     TEXT    NOT NULL,                                 -- وقت الميتنج
  note             TEXT    NOT NULL DEFAULT '',                      -- ملاحظة التسجيل
  sales_rep_id     INTEGER,                                          -- السيلز المسؤول
  sales_rep_name   TEXT    NOT NULL DEFAULT '',
  created_by       INTEGER,                                          -- التيلي سيلز اللي سجّل
  created_by_name  TEXT    NOT NULL DEFAULT '',
  approved_by      INTEGER,                                          -- مين قبل الميتنج
  approved_by_name TEXT    NOT NULL DEFAULT '',
  approved_at      TEXT    NOT NULL,                                 -- وقت القبول
  created_at       TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sheet_approved ON approved_clients(approved_at);
