# دليل نشر وتشغيل منصة FOR YOU STORE (Supabase + Netlify + APK)

هذا الدليل يوضح خطوات ربط المنصة بقاعدة بيانات **Supabase**، ورفعها على **Netlify** بشكل آمن مع دعم التحديثات التلقائية، وتحويلها إلى تطبيق أندرويد **APK**.

---

## 1) تجهيز قاعدة بيانات Supabase (PostgreSQL)

1. أنشئ مشروعاً جديداً على [Supabase](https://supabase.com).
2. من لوحة المشروع في Supabase افتح **Connect** ثم اختر تبويب **Session pooler** أو **Transaction pooler** (للتشغيل عبر Netlify Serverless يُفضَّل **Transaction pooler** على المنفذ `6543`).
3. انسخ البيانات التالية لاستخدامها في متغيرات البيئة (بدون استخدام `DATABASE_URL`):
   - `SQL_HOST`: مثل `aws-0-eu-central-1.pooler.supabase.com`
   - `SQL_PORT`: `6543` (أو `5432` لـ Session Pooler)
   - `SQL_SSL`: `true`
   - `SQL_DB_NAME`: `postgres`
   - `SQL_USER`: مثل `postgres.YOUR_PROJECT_REF`
   - `SQL_PASSWORD`: كلمة مرور قاعدة البيانات
   - `SQL_ADMIN_USER`: نفس `SQL_USER` (لترحيل الجداول)
   - `SQL_ADMIN_PASSWORD`: نفس `SQL_PASSWORD`
4. **إنشاء الجداول تلقائياً:** بمجرد ربط المنصة على Netlify وفتح الموقع أول مرة، ستقوم المنصة تلقائياً بإنشاء كافة الجداول وبذر التطبيقات (120+ تطبيقاً) والإطارات الملكية الـ 7 والبنرات ووسائل الإيداع داخل Supabase. *(ويمكنك أيضاً إن أردت تشغيل `npx drizzle-kit push --config=src/db/drizzle.config.ts` يدوياً من جهازك).*

---

## 2) تجهيز Firebase Auth للنطاق الجديد (Netlify)

1. ادخل إلى **Firebase Console** الخاص بالمنصة → **Authentication** → **Settings** → **Authorized domains**.
2. أضف رابط موقعك على Netlify (مثل `your-store.netlify.app` أو الدومين المخصص) حتى يعمل تسجيل الدخول بجوجل (Google Sign-In) بدون أي حظر.

---

## 3) الرفع على Netlify وتفعيل التحديثات التلقائية

المنصة مجهزة بملف `netlify.toml` ووظيفة السيرفر `netlify/functions/api.ts`:

1. ارفع الكود على GitHub ثم اربط المستودع في **Netlify** (**Add new site → Import an existing project**).
2. تأكد من إعدادات البناء التلقائية (تُقرأ من `netlify.toml`):
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
   - **Functions directory**: `netlify/functions`
3. من **Site configuration → Environment variables** في Netlify، أضف المتغيرات التالية:
   - `SQL_HOST`
   - `SQL_PORT` (`6543`)
   - `SQL_SSL` (`true`)
   - `SQL_DB_NAME` (`postgres`)
   - `SQL_USER`
   - `SQL_PASSWORD`
   - `ADMIN_EMAIL` (بريد المالك الأساسي)
   - `APP_URL` (رابط موقعك على Netlify مثل `https://your-store.netlify.app`)
4. اضغط **Deploy site**.
5. **استقبال التحديثات تلقائياً**: عند أي دفع لتحديث جديد (`git push`) إلى GitHub، يقوم Netlify بالبناء تلقائياً، وبفضل تفعيل `VitePWA (autoUpdate)` سيستلم كل العملاء ونسخة الـ APK التحديث الجديد تلقائياً دون الحاجة لإعادة تثبيت التطبيق.

---

## 3.5) النشر على Vercel (موصى به لفتح المنصة بسرعة في مصر بدون VPN)

إذا واجه المستخدمون في مصر رسالة `ERR_CONNECTION_TIMED_OUT` على رابط `.netlify.app` بسبب قيود شركات الاتصالات، المنصة مجهزة بالكامل للعمل على **Vercel** بنفس قاعدة بيانات Supabase وبخطوتين:

1. ادخل إلى [Vercel](https://vercel.com) → **Add New Project** → اختر نفس مستودع GitHub.
2. أضف نفس متغيرات البيئة الثمانية (`SQL_HOST`, `SQL_PORT`, `SQL_SSL`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `ADMIN_EMAIL`, و `APP_URL` برابط `.vercel.app` الجديد) ثم اضغط **Deploy**.
3. أضف رابط `.vercel.app` الجديد في **Firebase Console → Authentication → Settings → Authorized domains** ليعمل تسجيل الدخول بجوجل مباشرة.

---

## 4) تحويل المنصة إلى تطبيق أندرويد (APK)

المنصة متوافقة بالكامل مع معايير **PWA / Trusted Web Activity (TWA)** وتحتوي على شاشة بداية فاخرة (`#07070D`) وأيقونات قابلة للتكيّف (`192x192` و `512x512` و `maskable`):

1. بعد رفع المنصة على رابط `https://...` الخاص بـ Netlify، افتح موقع [PWABuilder](https://www.pwabuilder.com).
2. أدخل رابط موقعك واضغط **Start**.
3. اختر **Package for stores → Android** لتوليد حزمة **APK / AAB** مع شاشة البداية والأيقونة الملكية `FY` تلقائياً.
4. *(اختياري لموثوقية TWA)* في حال أردت ربط التطبيق بدون شريط متصفح، ضع بصمة `SHA-256` في ملف `public/.well-known/assetlinks.json`.
5. بالإضافة لذلك، أي عميل يفتح الموقع من الهاتف سيظهر له زر **«تثبيت التطبيق»** مباشرة في المتصفح!

---

## 5) ربط الموزع المعتمد لتوريد الكوينز عبر API

المنصة تحتوي على بوابة موزع متكاملة داخل **لوحة الإدارة ← تبويب «الموزع والـ API»**:

1. بعد دفع الجداول إلى Supabase عبر `drizzle-kit push`، افتح تبويب **«الموزع والـ API»** في لوحة التحكم.
2. أدخل بيانات الموزع المعتمد:
   - اسم الموزع وبروتوكول الاتصال (`REST JSON` أو `SMM / Top-Up Panel v2` أو `Form POST`).
   - رابط API الأساسي (`https://...`) ومفتاح `API Key` (يبقى محفوظاً على السيرفر فقط).
   - مسارات الرصيد وإرسال الطلبات ومتابعة الحالة.
3. اضغط **«اختبار الاتصال والرصيد»** للتأكد من قراءة رصيدك لدى الموزع بنجاح.
4. من جدول **«ربط التطبيقات بأكواد الخدمة لدى الموزع»** بالأسفل، أدخل `Service ID` الخاص بكل تطبيق.
5. *(اختياري للتحديث التلقائي)* انسخ رابط Webhook (`/api/webhooks/supplier`) وضعه في لوحة الموزع مع مفتاح `Webhook Secret` ليتم إكمال الطلبات أو استردادها للمحفظة تلقائياً.

