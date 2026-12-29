# تدقيق Open Graph وفيديوهات صفحات المشاهدة

- تاريخ الجرد: 2026-12-29
- الفرع المرجعي: `main`
- النطاق: `pages/video/*.html`
- نوع التغيير في هذا PR: توثيق فقط؛ لا تعديل لصفحات الإنتاج أو بياناتها.

## 1. الملخص التنفيذي

تم جرد **19 ملف HTML** داخل `pages/video/`، منها صفحة فهرس واحدة و**18 صفحة مشاهدة**.

| التصنيف | العدد | السياسة المعتمدة للمرحلة التالية |
|---|---:|---|
| Facebook Reel / Facebook video | 15 | مراجعة صلاحية رابط المشغل في OG مع الإبقاء على صورة المعاينة |
| YouTube | 2 | صورة OG فقط؛ إزالة جميع وسوم `og:video*` لاحقًا، مع الحفاظ على `VideoObject` و`embedUrl` في JSON-LD |
| MP4 مباشر | 1 | تضمين رابط الفيديو المباشر في OG مع صورة معاينة |
| فهرس | 1 | `og:type=website` وصورة معاينة عامة؛ لا فيديو مفرد |

**ملاحظة منهجية:** التصنيف مبني على روابط التضمين/المصادر الظاهرة في HTML وبيانات JSON-LD. لا يعني وجود رابط Facebook plugin أو YouTube embed أن كل منصة اجتماعية ستشغّل الفيديو داخل المعاينة؛ يجب اختبار ذلك بعد النشر عبر أدوات المنصات.

## 2. الجرد التفصيلي

| الصفحة | المصدر | og:type الحالي | og:video الحالي | VideoObject |
|---|---|---|---|---|
| `activation-paiement.html` | Facebook Reel | video.other | موجود | موجود |
| `anem-registration.html` | Facebook Reel | video.other | موجود | موجود |
| `anpdp-ota-protection.html` | Facebook Reel | website | موجود | موجود |
| `apostille-registration.html` | Facebook Reel | video.other | موجود | موجود |
| `arpce-777.html` | YouTube | video.other | موجود | موجود |
| `awlyaa-registration.html` | Facebook Reel | video.other | موجود | موجود |
| `demande-cheques.html` | Facebook Reel | video.other | موجود | **غير موجود** |
| `dronet.mdn.html` | Facebook Reel | website | موجود | موجود |
| `dzds-guide-registration.html` | Facebook Reel | video.other | موجود | موجود |
| `dzds-guide.html` | Facebook Reel | video.other | موجود | موجود |
| `e-declaration-registration.html` | Facebook Reel | website | موجود | موجود |
| `eccp-code.html` | Facebook Reel | video.other | موجود | موجود |
| `markabatidz-registration.html` | YouTube | website | موجود | موجود |
| `mtpib-presentation.html` | MP4 مباشر | website | موجود | موجود |
| `naftal-tyres.html` | Facebook Reel | video.other | موجود | موجود |
| `qassimatouka-presentation.html` | Facebook Reel | video.other | موجود | موجود |
| `takwin-registration.html` | Facebook Reel | website | موجود | موجود |
| `wassit-registration.html` | Facebook Reel | video.other | موجود | موجود |
| `index.html` | فهرس | website | غير موجود | غير موجود |

## 3. الملاحظات المكتشفة

### أ. صفحات YouTube لا تطابق السياسة المعتمدة

- `arpce-777.html`: يحتوي على YouTube embed، لكن `og:type=video.other` ووسوم `og:video*` موجودة.
- `markabatidz-registration.html`: يحتوي على YouTube embed ووسوم `og:video*` رغم أن `og:type=website`.

**المعالجة المقترحة في PR لاحق:** إزالة `og:video` و`og:video:url` و`og:video:secure_url` وخصائص الفيديو التابعة لها من صفحات YouTube، والاكتفاء بـ `og:image` وبيانات Open Graph الأساسية. لا تُحذف بيانات `VideoObject` أو `embedUrl` من JSON-LD؛ فهي منفصلة عن سياسة معاينة المشاركة.

### ب. عدم اتساق og:type في صفحات Facebook

الصفحات التالية تستخدم Facebook Reel/Video، لكن `og:type=website`:
- `anpdp-ota-protection.html`
- `dronet.mdn.html`
- `e-declaration-registration.html`
- `takwin-registration.html`

يجب مراجعة هذه الحالات قبل توحيد النوع؛ لا يتم تغيير `og:type` آليًا لمجرد وجود Facebook embed.

### ج. جودة أبعاد صور المعاينة

- `activation-paiement.html` يعلن أبعاد صورة OG على أنها **100×100**؛ وهي غير مناسبة كصورة مشاركة رئيسية.
- `wassit-registration.html` يعلن **450×377**؛ أقل من المقاس الأفقي المستهدف.
- `awlyaa-registration.html` و`dzds-guide-registration.html` يعلنان **1200×630**.
- `anem-registration.html` يعلن **1344×756**.
- بقية الصفحات لا تعلن أبعاد `og:image` صراحةً في الوسوم التي جرى فحصها؛ يلزم التحقق من الأبعاد الفعلية للملفات قبل تقرير الاستبدال.

المقاس المستهدف المقترح للصور الجديدة أو البديلة: **1200×630**، مع إبقاء الصورة مرتبطة بمحتوى الفيديو الفعلي وعدم استخدام صورة عامة غير ممثلة.

### د. بيانات VideoObject

- 17 من أصل 18 صفحة مشاهدة تحتوي على `VideoObject`.
- `demande-cheques.html` لا تحتوي على `VideoObject` في JSON-LD الذي جرى فحصه.
- الحقول `embedUrl` و`thumbnailUrl` و`uploadDate` موجودة في صفحات VideoObject المكتشفة.
- `contentUrl` موجود في بعض الصفحات فقط؛ وهذا ليس خطأ تلقائيًا، خصوصًا عندما يكون المصدر منصة تضمين ولا يتوفر ملف فيديو مباشر موثوق.

ينبغي عدم اختراع `contentUrl` أو تحويل رابط مشغل Facebook/YouTube إلى رابط MP4. كما يجب مراجعة صحة `uploadDate` ومطابقتها لتاريخ النشر الأصلي قبل أي تعديل.

## 4. أولويات المعالجة المقترحة

1. **P0 — YouTube:** تطبيق سياسة الصورة فقط على صفحتي YouTube في وسوم OG، مع الحفاظ على JSON-LD.
2. **P1 — الصور:** إصلاح صورة `activation-paiement.html`، ثم التحقق من الصورة في `wassit-registration.html`، وفحص الأبعاد الفعلية لبقية الصور.
3. **P1 — Facebook:** مراجعة صفحات Facebook الأربع ذات `og:type=website` وتوحيدها فقط إذا كان ذلك صحيحًا وفق محتوى الصفحة وطريقة المشاركة.
4. **P1 — JSON-LD:** معالجة غياب `VideoObject` في `demande-cheques.html` بعد التحقق من بيانات المصدر وتاريخ النشر.
5. **P2 — الاختبارات:** إضافة تحقق آلي يضمن عدم وجود `og:video*` في صفحات YouTube، ووجود `og:image` صالحة، وعدم تسرّب وسوم الفيديو إلى صفحات `pages/process/`.

## 5. حدود هذا الجرد

- هذا فحص ساكن لمحتوى HTML في الفرع `main` بتاريخ الجرد.
- لم يتم تنزيل كل صورة للتحقق من أبعادها الفعلية أو سلامة استجابتها.
- لم يتم اختبار Facebook Sharing Debugger أو LinkedIn Post Inspector أو WhatsApp فعليًا.
- لم يتم تعديل أي صفحة مشاهدة، أو صفحة إجراء، أو Sitemap، أو سكربت بناء/تحقق.
- لا يثبت هذا التقرير أن المنصات ستعرض مشغل الفيديو؛ بل يحدد ما تعلنه الصفحات حاليًا وما يجب اختباره.

## 6. الملفات التي شملها الجرد

جميع ملفات HTML المباشرة في `pages/video/` وقت الفحص:
- `pages/video/activation-paiement.html`
- `pages/video/anem-registration.html`
- `pages/video/anpdp-ota-protection.html`
- `pages/video/apostille-registration.html`
- `pages/video/arpce-777.html`
- `pages/video/awlyaa-registration.html`
- `pages/video/demande-cheques.html`
- `pages/video/dronet.mdn.html`
- `pages/video/dzds-guide-registration.html`
- `pages/video/dzds-guide.html`
- `pages/video/e-declaration-registration.html`
- `pages/video/eccp-code.html`
- `pages/video/index.html`
- `pages/video/markabatidz-registration.html`
- `pages/video/mtpib-presentation.html`
- `pages/video/naftal-tyres.html`
- `pages/video/qassimatouka-presentation.html`
- `pages/video/takwin-registration.html`
- `pages/video/wassit-registration.html`
