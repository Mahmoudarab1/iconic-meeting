# تشغيل النظام على سيرفر شغّال ٢٤ ساعة — خطوة بخطوة

الدليل ده بيوصل النظام من اللابتوب لسيرفر بيفضل شغّال وانت قافل اللابتوب،
بلينك ثابت وداتا محفوظة. الهوست المقترح: **Railway** (٥ دولار في الشهر).

---

## إيه اللي اتغيّر في الكود عشان يشتغل على سيرفر

| التغيير | ليه |
|---|---|
| السيرفر بيسمع على `0.0.0.0` وعلى البورت اللي الهوست بيديه (`PORT`) | عشان الهوست يقدر يوصله من برة |
| `trust proxy` مفعّل | عشان الكوكي الآمنة (Secure) تشتغل ورا HTTPS |
| `DB_PATH=/data/iconic.db` | ملف الداتابيز على القرص الدائم، مش على قرص مؤقت بيتمسح |
| أول تشغيل بيجهّز قائمة الفريق لوحده | مفيش حد هيكتب أوامر على السيرفر |
| إغلاق نظيف عند `SIGTERM` | الهوست بيقفل السيرفر بأدب وقت أي ريستارت |
| سر الجلسة بيتولّد ويتحفظ في الداتابيز لو مش موجود في البيئة | مفيش سر بتنسخه ومفيش سيرفر بيقف |
| Node متثبّت على ٢٢ | النسخة اللي `better-sqlite3` بيشتغل عليها ببايناري جاهز |

---

## الجزء ١ — حط الكود على GitHub (مرة واحدة)

1. افتح github.com واعمل حساب لو مش عندك، وفعّل الإيميل.
2. من فوق على اليمين: علامة **+** ← **New repository**.
3. الاسم: `iconic-meetings` ← اختار **Private** ← متعلمش على «Add a README» ← **Create repository**.
4. في الصفحة اللي هتفتح اضغط على لينك **uploading an existing file**.
5. افتح فولدر المشروع على اللابتوب، وحدد **كل اللي جواه** (`package.json`, `server.js`, `src`, `public`, `deploy`, `render.yaml`, `.env.example`, `.gitignore`, `README.md`) واسحبهم على الصفحة.
6. متسحبش فولدر `node_modules` ولا `data` ولا ملف `.env` (فيهم أسرار ومش محتاجينهم).
7. تحت اضغط **Commit changes** واستنى الرفع يخلص.

---

## الجزء ٢ — Railway (السيرفر)

1. افتح railway.com ← **Login with GitHub** ← وافق.
2. **New Project** ← **Deploy from GitHub repo** ← اختار `iconic-meetings` ← **Deploy Now**.
3. استنى البيلد يخلص لحد ما اللوج يقول السيرفر شغال.
4. اضغط على الخدمة ← **Settings** ← **Volumes** ← **Add Volume** ← في خانة **Mount path** اكتب `/data` ← **Add**.
5. من تاب **Variables** ← **RAW Editor** ← الصق البلوك اللي في ملف `ENV-PRODUCTION.txt` (اللي جنب الزيب) بعد ما تحط فيه `GOOGLE_CLIENT_ID` و `GOOGLE_CLIENT_SECRET` من `.env` اللي على اللابتوب ← **Deploy**.
6. **Settings** ← **Networking** ← **Public Networking** ← **Generate Domain** (لو سألك عن البورت سيبه زي ما هو) ← **Generate**.
7. انسخ اللينك اللي طلع (شكله `https://xxxx.up.railway.app`) وافتحه في المتصفح.
8. ضيف في آخر اللينك `/api/health` — لازم تشوف `{"ok":true,"users":6,...}`.
9. ارجع لـ Google Cloud Console ← **APIs & Services** ← **Credentials** ← الـ OAuth client بتاع ICONIC ← **Authorized redirect URIs** ← **ADD URI** ← الصق `https://اللينك-بتاعك/api/auth/google/callback` ← **Save**.
10. ارجع Railway ← **Variables** ← عدّل `GOOGLE_REDIRECT_URI` بنفس العنوان بالحرف ← **Deploy**.
11. افتح اللينك ← اضغط **تسجيل الدخول بجوجل** بإيميل الأدمن `mahmoudarrrab10@gmail.com`.
12. من شاشة **المستخدمين**: وافق على اللي دخلوا، أو ضيف أسماء الفريق.
13. من **Settings** ← **Deployments/Replicas**: خليها نسخة واحدة (`1`) — SQLite مش بيحب أكتر من نسخة بتكتب في نفس الملف.

---

## الجزء ٣ — تأكد إن الداتا مش بتضيع

1. سجّل ميتنج تجريبي من حساب تيلي سيلز.
2. ارجع Railway ← الخدمة ← **Redeploy** (ريستارت).
3. افتح `/api/health` تاني، وبعدها الموقع — الميتنج لازم يكون لسه موجود.
4. لو رجع عدد المستخدمين صفر أو الميتنج اختفى: القرص مش متركّب على `/data` أو `DB_PATH` غلط.

---

## بديل: Render (لو مش عايز Railway)

1. افتح render.com ← **Get Started** ← سجّل بحساب GitHub.
2. **New** ← **Web Service** ← اختار ريبو `iconic-meetings`.
3. الاسم: `iconic-meetings` ← Region: **Frankfurt** ← Instance Type: **Starter ($7/month)**.
4. Build Command: `npm ci` ← Start Command: `npm start` ← **Create Web Service**.
5. من الخدمة ← **Disks** ← **Add Disk** ← Name: `iconic-data` ← Mount Path: `/data` ← Size: `1 GB`.
6. من **Environment** ← **Add variable** ← ضيف نفس متغيرات `ENV-PRODUCTION.txt`.
7. بعد أول نشر هتلاقي اللينك `https://iconic-meetings.onrender.com` — حطه في `GOOGLE_REDIRECT_URI` وفي Google Cloud.
8. ملاحظة: خطة **Free** في Render مش بتركّب قرص، فالداتا بتتمسح — لازم Starter.

---

## المتغيرات — كلها مرة واحدة

| المتغير | القيمة | مين بيحطها |
|---|---|---|
| `DB_PATH` | `/data/iconic.db` | جاهزة |
| `NODE_ENV` | `production` | جاهزة |
| `COOKIE_SECURE` | `true` | جاهزة |
| `ORG_NAME` | `ICONIC SOLUTION` | جاهزة |
| `TZ` | `Africa/Cairo` | جاهزة |
| `SESSION_DAYS` | `14` | جاهزة |
| `ADMIN_EMAIL` | `mahmoudarrrab10@gmail.com` | جاهزة |
| `SESSION_SECRET` | اختياري — لو سيبته فاضي بيتولّد ويتحفظ في قاعدة البيانات | متحطهاش |
| `GOOGLE_CLIENT_ID` | من Google Cloud | انت |
| `GOOGLE_CLIENT_SECRET` | من Google Cloud | انت |
| `GOOGLE_REDIRECT_URI` | `https://اللينك/api/auth/google/callback` | انت بعد ما اللينك يطلع |
| `PORT` | الهوست بيحطها لوحده | متحطهاش |

---

## مشاكل شائعة وحلّها

| اللي بيحصل | السبب | الحل |
|---|---|---|
| `redirect_uri_mismatch` من جوجل | العنوان في Google Cloud مش مطابق بالحرف | نفس اللينك بالظبط، `https`، ومن غير `/` في الآخر |
| اللوجين بيرجع لصفحة الدخول على طول | الكوكي مش بتتحفظ | `COOKIE_SECURE=true` + اللينك `https` |
| صفحة بيضاء أو 502 | السيرفر مش سامع على بورت الهوست | متحطش `PORT` بنفسك، سيب Railway يحطها |
| الداتا رجعت فاضية بعد نشر | القرص مش متركّب | Volume على `/data` + `DB_PATH=/data/iconic.db` |
| `Application failed to respond` | البيلد فشل | شوف اللوج: غالبًا `better-sqlite3` — تأكد إن Node ٢٢ |
| حساب بيدخل وبيقف «بانتظار الموافقة» | طبيعي | وافق عليه من شاشة المستخدمين |
| «حسابك مش مسموح» من جوجل | التطبيق في وضع Testing | ضيف إيميله في **Test users** أو اعمل **Publish app** |

---

## النسخ الاحتياطي

- Railway: الخدمة ← **Volumes** ← النسخ الاحتياطي (يدوي أو مجدول).
- Render: القرص بياخد نسخة يومية تلقائيًا (Snapshots).
- نسخة يدوية من اللابتوب (لو عندك الوصول للسيرفر): `sqlite3 /data/iconic.db ".backup 'backup.db'"`.

---

## الأسعار (ديسمبر ٢٠٢٦)

| الهوست | التكلفة/شهر | كارت مطلوب | القرص بيفضل؟ | خطوات في الداشبورد |
|---|---|---|---|---|
| **Railway (Hobby)** | ٥$ (شامل الاستخدام) | آه | آه (٥ جيجا) | ~١٠ |
| Render (Starter) | ٧$ + ٠٫٢٥$ للجيجا قرص | آه | آه | ~١٢ |
| Fly.io | ~٣٫٨$ (٥١٢ ميجا + قرص ١ جيجا) | آه | آه | CLI مش داشبورد |
| Northflank Sandbox | ٠$ (بحد موارد ٢٠$) | آه (للتحقق) | آه | ~١٢ وأصعب |
| VPS (Hetzner/Hostinger) | ٥–٦$ | آه | آه | ٢٥+ (SSH وإعداد سيرفر) |
