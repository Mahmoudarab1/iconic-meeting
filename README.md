# ICONIC — نظام ميتنجات فريق المبيعات

نظام ويب لإدارة ميتنجات فريق المبيعات، بالعربي بالكامل وواجهة موبايل أولاً.
الدخول بحساب جوجل، وكل واحد بياخد صلاحية بعد موافقة الأدمن.

- **التيلي سيلز** بيسجّل الميتنج بعد المكالمة (العميل، الموبايل، الشركة، الميعاد، ملاحظة)، وبيشوف ميتنجاته وحالتها، وبيقدر يلغي ميتنجه قبل ما يتقرر.
- **السيلز** بيشوف الميتنجات الواردة ويقبلها أو يرفضها بسبب، وبعد القبول يعلّمها **تم** لما تتنفذ.
- **الأدمن** هو صاحب النظام: بيوافق على اللي بيدخلوا، بيضيف أسماء الفريق بنفسه، بيغيّر الأدوار، وبيقدر يعمل أي حاجة على أي ميتنج (قبول، رفض، تم، إلغاء، حذف).
- **السجل** فيه كل الميتنجات مع فلاتر (الحالة / الشهر / عضو الفريق / بحث) وترقيم صفحات وتصدير CSV يفتح في Excel.
- **الفريق** بيوضح كل واحد سجّل كام ميتنج وقرر كام.
- كل تغيير في حالة أي ميتنج بيتسجل في جدول تاريخ (مين، إمتى، من إيه لإيه، والسبب).

البيانات كلها على السيرفر في قاعدة بيانات SQLite، يعني كل الفريق بيشوف نفس البيانات من أي موبايل.

---

## صور من النظام

كل الصور في فولدر `screenshots/`.

| الدخول بجوجل | حساب في انتظار الموافقة | طلب مرفوض |
|---|---|---|
| <img src="screenshots/01-login-google.png" width="220"> | <img src="screenshots/02-pending.png" width="220"> | <img src="screenshots/03-rejected.png" width="220"> |

| شاشة المستخدمين — قائمة الفريق | طلب انضمام جديد | السجل (زرار حذف للأدمن) |
|---|---|---|
| <img src="screenshots/04-admin-roster.png" width="330"> | <img src="screenshots/05-admin-request.png" width="330"> | <img src="screenshots/06-admin-log.png" width="330"> |

| ميتنجاتي (تيلي سيلز) | الميتنجات الواردة (سيلز) | حسابي |
|---|---|---|
| <img src="screenshots/07-telesales-mobile.png" width="220"> | <img src="screenshots/08-sales-mobile.png" width="220"> | <img src="screenshots/09-settings-mobile.png" width="220"> |

---

## ١) التقنيات المستخدمة — وليه

| التقنية | بتعمل إيه | ليه اخترناها |
|---|---|---|
| **Node.js 18+** | تشغيل الجافاسكريبت على السيرفر | نفس اللغة اللي الواجهة مكتوبة بيها |
| **Express 4** | سيرفر الويب والمسارات | أبسط وأشهر فريموورك لـ Node |
| **SQLite** (`better-sqlite3`) | قاعدة البيانات | ملف واحد، مفيش سيرفر داتابيز تتعمله إعداد، والنسخ الاحتياطي نسخة ملف |
| **OAuth 2.0 مع جوجل** | الدخول بحساب جوجل | مفيش كلمات سر تتحفظ عندنا، وكل واحد بيدخل بحساب جوجل بتاعه |
| **cookie-parser** | قراءة الكوكيز الموقّعة | الجلسة في كوكي `httpOnly` موقّعة بـ HMAC، فمحدش يقدر يزوّرها |
| **dotenv** | قراءة ملف `.env` | الإعدادات برة الكود |
| **HTML + CSS + JavaScript عادي** | الواجهة | مفيش فريموورك ومفيش build step |

**مفيش** React ولا Vue ولا Webpack ولا TypeScript ولا مكتبة جوجل — الدخول بجوجل معمول بـ `fetch` عادي على عناوين جوجل (authorization code flow).

---

## ٢) هيكل المجلدات — ملف ملف

```
iconic-meetings/
├── server.js                  نقطة التشغيل: إعداد Express والميدلوير والمسارات
├── package.json               السكربتات والمكتبات
├── .env.example               نموذج الإعدادات — تنسخه لـ .env وتعدّل فيه
├── .gitignore                 بيستثني node_modules و .env وملفات الداتابيز
├── README.md                  الملف ده
├── screenshots/               صور من النظام
│
├── data/
│   └── iconic.db              ملف قاعدة البيانات (بيتعمل أول تشغيل — مش في الجيت)
│
├── public/                    الواجهة
│   ├── index.html             كل الشاشات في صفحة واحدة
│   ├── css/styles.css         التنسيقات
│   └── js/
│       ├── format.js          أدوات مساعدة: تواريخ عربية، أرقام، حالات
│       ├── api.js             كل طلبات الشبكة في مكان واحد
│       ├── render.js          رسم الشاشات
│       └── app.js             الحالة والأحداث: الدخول، التنقل، الأفعال
│
└── src/                       السيرفر
    ├── config.js              قراءة الإعدادات من .env
    │
    ├── auth/
    │   └── permissions.js     كل الصلاحيات في جدول واحد (أساس أي توسّع بعدين)
    │
    ├── db/
    │   ├── schema.sql         الجداول (كل جدول وعمود مشروح بالعربي)
    │   ├── index.js           فتح الداتابيز + إنشاء الجداول
    │   ├── migrate.js         ترقية قاعدة بيانات قديمة للشكل الحالي
    │   ├── seed.js            قائمة الفريق المتوقع (+ بيانات تجريبية اختيارية)
    │   └── promote.js         سكربت إنقاذ: تفعيل إيميل كأدمن من غير ما يدخل
    │
    ├── routes/
    │   ├── auth.routes.js     الدخول بجوجل، الخروج، مين اللي داخل
    │   ├── meetings.routes.js الميتنجات: عرض، إنشاء، قبول، رفض، تم، إلغاء، حذف
    │   ├── log.routes.js      السجل مع الفلاتر والترقيم + CSV
    │   ├── team.routes.js     إحصائيات الفريق
    │   └── users.routes.js    إدارة المستخدمين وقائمة الفريق (أدمن)
    │
    ├── services/
    │   ├── google.service.js  كلام جوجل: لينك الموافقة، تبديل الكود، بيانات الحساب
    │   ├── meetings.service.js الميتنجات: القواعد، الحالات، سجل التغييرات
    │   └── users.service.js   المستخدمين: الربط، الموافقة، الأدوار
    │
    ├── middleware/
    │   ├── session.js         الجلسات: توكن في الداتابيز + كوكي موقّعة
    │   ├── auth.js            requireAuth / requirePermission
    │   ├── errors.js          التعامل مع الأخطاء في مكان واحد
    │   └── loginRateLimit.js  حماية بسيطة من المحاولات المتكررة
    │
    └── utils/
        ├── http.js            كلاس الخطأ + غلاف للدوال الـ async
        ├── validate.js        التحقق من كل البيانات الجاية من المتصفح
        └── csv.js             تكوين ملف CSV بيفتح في Excel
```

**قاعدة الشغل:** المسار (route) بيستقبل الطلب ويتأكد من الصلاحية، والخدمة (service) فيها القواعد، والداتابيز في `db`، والتحقق في `validate.js`. الصلاحيات كلها في ملف واحد `src/auth/permissions.js`، فأي دور جديد أو صلاحية جديدة بتتضاف بسطر واحد.

---

## ٢-ب) ملفات العملاء (PDF) والمتابعة

كل ميتنج بقى ينفع عليه ملفات PDF، وتبويب **«العملاء»** بيجمع كل عميل عنده ملف واحد على الأقل.

| الحاجة | التفاصيل |
|---|---|
| مين يرفع | اللي سجّل الميتنج، أو السيلز المسؤول عنه، أو الأدمن |
| مين ينزّل | نفس التلاتة بس — أي حد تاني بياخد 403 |
| عدد الملفات | مفتوح، أكتر من ملف على نفس الميتنج |
| النوع | PDF بس (`application/pdf`) |
| الحجم | ١٠ ميجا كحد أقصى (`MAX_UPLOAD_MB` في `.env`) |
| المكان | ملفات على القرص في مجلد `uploads` جنب قاعدة البيانات، وسجلات في جدول `meeting_files` |
| المتابعة | ٣ حالات: «لسه» / «اتكلمت» / «خلص» — بتتحفظ على الميتنج نفسه |

**الملفات الجديدة:**

| الملف | مسؤوليته |
|---|---|
| `src/services/files.service.js` | الرفع والتنزيل والحذف وقائمة العملاء والمتابعة |
| `src/routes/files.routes.js` | `GET /api/files/:id` (تنزيل) و `DELETE /api/files/:id` |
| `src/routes/clients.routes.js` | `GET /api/clients?status=` |

**على الهوست:** لازم مجلد `uploads` يكون على القرص الدائم (نفس فوليوم قاعدة البيانات). على Railway بنحط
`DB_PATH=/data/iconic.db` وساعتها `uploads` بيبقى `/data/uploads` لوحده. لو عايز تحددها بنفسك، حط `UPLOADS_DIR`.

**مهم:** الرفع بيستخدم مكتبة `multer`، فبعد ما تسحب الملفات لازم تشغّل `npm install` تاني.


## ٢-ج) بريف العميل + الرؤية + شاشة التسجيل (تحديث ديسمبر)

**١) بريف العميل:** السيلز المسؤول بيكتب تقرير الاجتماع (بريف) ويارفع الـPDF بتاعه من نفس المكان.
- البريف بيتكتب بعد قبول الميتنج (يعني بعد ما السيلز يدخله)، والأدمن يقدر يعدله.
- التيلي سيلز بيشوف البريف للقراءة بس (هو اللي سجّل الميتنج).
- البريف بيظهر في كارت الميتنج، وفي جدول الديسكتوب تحت صف الميتنج، وفي تبويب «العملاء».
- التخزين: أعمدة `brief` / `brief_at` / `brief_by` في جدول `meetings`.

**٢) الرؤية حسب الشخص:**
| الدور | بيشوف إيه |
|---|---|
| تيلي سيلز | الميتنجات اللي سجّلها هو بس (القائمة، السجل، العملاء، الملفات) |
| سيلز | الميتنجات اللي مرفوعة باسمه + اللي لسه من غير سيلز (عشان يقبلها، وأول ما يقبلها تتحول باسمه) |
| أدمن | كل حاجة |

كل الفحص في مكان واحد: `canSee` و `visibilitySql` في `src/services/meetings.service.js`.

**٣) شكل الديسكتوب:** السايدبار أوسع وفيه اللوجو، شريط علوي فيه اسم الصفحة، المحتوى بعرض الشاشة (٣ كروت في الصف)، وفورم الميتنج الجديد عمودين.

**٤) شاشة التسجيل:** بعد جوجل، أول دخول بس، بيطلب الاسم الأول واسم العائلة **بالإنجليزي** + يختار (تيلي سيلز / سيلز)، وبعدها بيروح لانتظار موافقة الأدمن. أي حساب قديم مش هيتسأل تاني (`profile_done = 1` في الترقية).

**اللوجو:** `public/img/logo.png` — بيتعرض في السايدبار وشاشات الدخول، وهو نفسه الأيقونة (favicon). لو غيّرت الملف، بيتغيّر في كل مكان.

## ٣) التشغيل على جهازك

محتاج **Node.js 18 أو أحدث** (`node -v`).

```bash
npm install
cp .env.example .env
npm run seed        # بيجهّز قائمة الفريق المتوقع
npm start
```

بعدها افتح: **http://localhost:3000**

للتطوير: `npm run dev` (السيرفر بيعمل ريستارت لوحده).

### لازم تظبط جوجل الأول

الدخول بقى بحساب جوجل، فمن غير إعداد Google Cloud مش هتقدر تدخل. الخطوات كاملة في القسم ٤ تحت.
أقل حاجة محتاجها في `.env`:

```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
ADMIN_EMAIL=mahmoudarrrab10@gmail.com
```

> **لو قفلت على نفسك** (مثلاً مسحت حسابك أو الإيميل غلط):
> `npm run promote -- someone@gmail.com` بيفعّل الإيميل ده كأدمن على طول.

---

## ٤) إعداد Google Cloud (خطوة بخطوة)

١) افتح [console.cloud.google.com](https://console.cloud.google.com) واعمل مشروع جديد (مثلاً `iconic-meetings`).

٢) من القائمة: **APIs & Services → OAuth consent screen**
   - اختار **External** → Create.
   - App name: `ICONIC Meetings`، وUser support email: إيميلك.
   - Developer contact: إيميلك. احفظ.
   - في صفحة **Test users** اضغط **Add users** وضيف إيميلات الفريق اللي هيدخلوا (وإيميلك).
     طول ما التطبيق في وضع **Testing**، بس الإيميلات دي اللي تقدر تدخل. لما تخلص، اضغط **Publish app**.

٣) من **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Application type: **Web application**.
   - Name: `ICONIC Web`.
   - **Authorized redirect URIs** → Add URI وحط بالحرف:
     ```
     http://localhost:3000/api/auth/google/callback
     ```
   - (لما تنزل على دومين، ضيف كمان `https://your-domain.com/api/auth/google/callback`.)
   - Create، وبعدها هتلاقي **Client ID** و **Client secret**.

٤) حطهم في `.env`:

```env
GOOGLE_CLIENT_ID=1234567890-xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxx
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
ADMIN_EMAIL=mahmoudarrrab10@gmail.com
```

٥) اعمل ريستارت للسيرفر، وافتح `http://localhost:3000` واضغط **تسجيل الدخول بجوجل**.
أول حساب بيدخل بإيميل `ADMIN_EMAIL` بيتفعّل تلقائيًا كأدمن. أي حد تاني بيستنى موافقتك.

**ملاحظات:**
- لو غيّرت البورت، لازم تغيّر `GOOGLE_REDIRECT_URI` وتضيف نفس العنوان في Google Cloud.
- `redirect_uri_mismatch` معناها إن العنوان مش مطابق بالحرف — راجع الاتنين (http مش https، ومن غير `/` في الآخر).
- في وضع Testing جوجل بتسمح بـ ١٠٠ مستخدم تجريبي بس؛ لو الفريق أكبر، اعمل Publish.

---

## ٥) قائمة الفريق المتوقع (Roster)

عشان الأدمن يعرف مين المفروض يكون موجود، النظام فيه **قائمة أسماء متوقعة**:

- `npm run seed` بيعمل الأسماء اللي في `src/db/seed.js`: تيلي سيلز (محمد، هبه، فتحي) وسيلز (محمود، عمر، أحمد).
- الأدمن يقدر يضيف أي اسم بنفسه من شاشة **المستخدمين** (اسم + دور) أو يمسح اسم لسه مسجّلش.
- الاسم بيفضل **«لم يسجّل بعد»** لحد ما صاحبه يدخل بجوجل.
- أول ما يدخل:
  - لو اسمه في القائمة، حسابه بيتربط بالاسم ده وبيستنى **موافقة الأدمن** (بيظهر في الشاشة بنفس الاسم + الإيميل + زرار موافقة/رفض).
  - لو اسمه مش في القائمة، بيظهر في قسم **«طلبات جديدة»**، والأدمن يقدر يربطه باسم في القائمة أو يوافق عليه كاسم جديد.
- الموافقة بتاخد الاسم والدور من القائمة، والإيميل من حساب جوجل. لو الربط غلط فيه زرار **«مش هو»** بيرجّع الاسم «لم يسجّل بعد».
- **مفيش كلمات سر ولا حسابات بتتعمل قبل الدخول**: الاسم بيتحول لحساب حقيقي بس بعد الدخول والموافقة.

---

## ٦) الصلاحيات

| الصلاحية | تيلي سيلز | سيلز | أدمن |
|---|---|---|---|
| تسجيل ميتنج | ✅ | ❌ | ✅ |
| قبول / رفض | ❌ | ✅ | ✅ (نيابة عن أي سيلز) |
| تعليم «تم» | ❌ | ✅ | ✅ |
| إلغاء ميتنج | ✅ ميتنجاته، قبل القرار | ❌ | ✅ أي ميتنج |
| **حذف ميتنج** | ❌ | ❌ | ✅ بس |
| شوف كل الميتنجات | ❌ (ميتنجاته بس) | ✅ | ✅ |
| السجل | ميتنجاته بس | الكل | الكل |
| الفريق | ✅ | ✅ | ✅ |
| المستخدمين والموافقات | ❌ | ❌ | ✅ |

الصلاحيات معرّفة في `src/auth/permissions.js` — لو حبيت تضيف دور جديد (مثلاً «مدير مبيعات»)، بتضيفه في الجدول ده وفي `ROLES` في `src/utils/validate.js`، ومش هتلمس أي مسار.

### الحالات

```
جديد ──► مقبول ──► تم
  │
  ├──► مرفوض   (لازم سبب)
  └──► ملغي    (قبل القرار، أو الأدمن في أي وقت)
```

---

## ٧) الإعدادات (ملف `.env`)

| المتغير | معناه | الافتراضي |
|---|---|---|
| `PORT` | البورت | `3000` |
| `DB_PATH` | مسار ملف الداتابيز | `./data/iconic.db` |
| `SESSION_SECRET` | سر توقيع كوكي الجلسة — **غيّره** | `change-me-...` |
| `SESSION_DAYS` | مدة الجلسة بالأيام | `14` |
| `COOKIE_SECURE` | `true` لو الموقع على HTTPS | `false` |
| `ORG_NAME` | اسم المؤسسة | `ICONIC SOLUTION` |
| `TZ` | المنطقة الزمنية | `Africa/Cairo` |
| `NODE_ENV` | `development` / `production` | `development` |
| `GOOGLE_CLIENT_ID` | من Google Cloud | — |
| `GOOGLE_CLIENT_SECRET` | من Google Cloud | — |
| `GOOGLE_REDIRECT_URI` | نفس العنوان المسجل في Google Cloud | `http://localhost:3000/api/auth/google/callback` |
| `ADMIN_EMAIL` | إيميل الأدمن — بيتفعّل تلقائيًا | — |
| `GOOGLE_AUTH_URL` / `GOOGLE_TOKEN_URL` / `GOOGLE_USERINFO_URL` | اختياري: للاختبار بعناوين بديلة | عناوين جوجل |

**تغيير البورت:** غيّر `PORT` في `.env` (وكذلك `GOOGLE_REDIRECT_URI` + العنوان في Google Cloud).

---

## ٨) واجهات الـ API

كل الطلبات والردود JSON، والجلسة في كوكي.

| الطريقة | المسار | مين | بيعمل إيه |
|---|---|---|---|
| GET | `/api/auth/google/start` | الكل | بيحوّل لصفحة جوجل |
| GET | `/api/auth/google/callback` | الكل | جوجل بترجع هنا |
| POST | `/api/auth/logout` | داخل | خروج |
| GET | `/api/auth/me` | الكل | المستخدم الحالي وحالته |
| GET | `/api/meetings` | داخل | الميتنجات المسموح بيها |
| GET | `/api/meetings/:id` | داخل | ميتنج + تاريخ تغييراته |
| POST | `/api/meetings` | تيلي سيلز / أدمن | إنشاء |
| POST | `/api/meetings/:id/accept` | سيلز / أدمن | قبول |
| POST | `/api/meetings/:id/reject` | سيلز / أدمن | رفض `{chip, text}` |
| POST | `/api/meetings/:id/done` | سيلز / أدمن | تم |
| POST | `/api/meetings/:id/cancel` | صاحب الميتنج / أدمن | إلغاء |
| DELETE | `/api/meetings/:id` | أدمن بس | حذف نهائي |
| GET | `/api/log` | داخل | السجل `?status=&month=&member=&q=&page=&pageSize=` |
| GET | `/api/log/export.csv` | داخل | نفس الفلاتر CSV |
| GET | `/api/team` | داخل | إحصائيات الفريق |
| GET | `/api/users` | أدمن | المستخدمين + قائمة الفريق |
| POST | `/api/users` | أدمن | إضافة اسم للقائمة `{name, role}` |
| POST | `/api/users/:id/approve` | أدمن | موافقة (اختياري `{rosterId}` للربط) |
| POST | `/api/users/:id/reject` | أدمن | رفض |
| POST | `/api/users/:id/release` | أدمن | فك ربط اسم بحساب |
| PATCH | `/api/users/:id` | أدمن | الاسم / الدور / الإيقاف |
| DELETE | `/api/users/:id` | أدمن | مسح اسم لسه مسجّلش |
| GET | `/api/health` | الكل | حالة السيرفر |

الأخطاء بترجع `{ "message": "رسالة عربية", "code": "pending" }` — الكود بيحدد الشاشة اللي تتعرض (بانتظار الموافقة / مرفوض / موقوف).

---

### ملفات العملاء

| الطريقة | المسار | الوظيفة |
|---|---|---|
| POST | `/api/meetings/:id/files` | رفع PDF (`multipart/form-data` باسم `file`) |
| GET | `/api/files/:id` | تنزيل الملف (بعد فحص الصلاحية) |
| DELETE | `/api/files/:id` | حذف الملف (اللي رفعه أو الأدمن) |
| GET | `/api/clients?status=new\|talked\|done` | كل عميل عنده ملفات + حالة المتابعة |
| PATCH | `/api/meetings/:id/followup` | تغيير المتابعة `{ "status": "talked" }` |

## ٩) النسخ الاحتياطي

كل البيانات في `data/iconic.db`.

```bash
sqlite3 data/iconic.db ".backup 'backup-iconic-2026-12-21.db'"
```

> لو نسخت الملف يدويًا والسيرفر شغال، انسخ معاه `iconic.db-wal` و `iconic.db-shm`.
> **الاسترجاع:** وقّف السيرفر، بدّل الملف، شغّله.

نسخة يومية:

```bash
0 2 * * * cd /var/www/iconic-meetings && sqlite3 data/iconic.db ".backup 'backups/iconic-$(date +\%F).db'"
```

السيرفر بيعمل نسخة أمان تلقائي من الملف قبل أي ترقية لقاعدة البيانات (`iconic.db.before-upgrade-...`).

---

## ١٠) النشر على دومين

١) سيرفر Linux + Node 18+ + nginx + sqlite3.
٢) ارفع المشروع في `/var/www/iconic-meetings`، بعدها:

```bash
npm install --omit=dev
cp .env.example .env
nano .env     # SESSION_SECRET + NODE_ENV=production + COOKIE_SECURE=true
              # + GOOGLE_* + ADMIN_EMAIL + GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback
npm run seed
```

٣) شغّله دايمًا:

```bash
sudo npm i -g pm2
pm2 start server.js --name iconic-meetings
pm2 save && pm2 startup
```

٤) nginx:

```nginx
server {
    listen 80;
    server_name meetings.your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

٥) HTTPS:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d meetings.your-domain.com
```

٦) في Google Cloud: ضيف `https://meetings.your-domain.com/api/auth/google/callback` في Authorized redirect URIs، وحط نفس العنوان في `GOOGLE_REDIRECT_URI`.

بدائل أسرع: Railway أو Render أو Fly.io — مع قرص دائم (Volume) لملف الداتابيز.

---

## ١١) اللي لسه مش موجود

النظام ده **نسخة شغل حقيقية** للفريق الواحد. الحاجات دي متعمّد إنها مش موجودة دلوقتي:

- **توزيع الميتنج على سيلز معيّن** (دلوقتي كل السيلز بيشوفوا كل الميتنجات الواردة).
- **CRM كامل**: إجازات، تكاملات، تقارير، صلاحيات أدق — الهيكل جاهز للتوسّع (ملف صلاحيات واحد + خدمات منفصلة)، بس مفيش أي حاجة منه مبنية.
- **إشعارات** (واتساب / SMS) لما ميتنج جديد يوصل.
- **تعديل ميتنج بعد تسجيله** (بيتلغي ويتسجل من جديد، والسجل بيحتفظ بالاتنين).
- **شركات متعددة** — `org_id` موجود في الجداول من الأول بقيمة ١، فالانتقال مش هيحتاج تعديل جداول.
- **حذف الميتنج نهائي** (بيتشال معاه سجل تغييراته) — مفيش سلة محذوفات.

---

## ١٢) ملاحظات تقنية

- الخط **Tajawal** بيتحمّل من Google Fonts. عايزه من غير إنترنت خارجي؟ نزّله في `public/fonts`.
- الواجهة عربية RTL، والأرقام متلفّة بـ `<bdi>` عشان متتقلبش.
- التواريخ `YYYY-MM-DD` والوقت `HH:MM`، وأوقات التسجيل والقرار ISO كاملة.
- الجلسة: توكن عشوائي في جدول `sessions` + كوكي موقّعة `httpOnly`. الخروج بيمسح الصف.
- الـ OAuth بيستخدم `state` عشوائي في كوكي قصيرة العمر (حماية من CSRF).
- كل الكود مشروح بالعربي سطر بسطر.

---

صُنع لـ **ICONIC SOLUTION** — نظام ميتنجات فريق المبيعات.
