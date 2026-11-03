# حالة المشروع (Project State) — sana-report

- **الرابط:** `https://kamalyaser31.github.io/sana-report/`، والمستودع `https://github.com/kamalyaser31/sana-report`.
- **كاش PWA:** `sana-report-v29` في `sw.js` (Network-First)؛ يُرفع رقمه مع كل تغيير في ملف يخدمه العامل، ومنه `guide.html`.
- **تاريخ التحديث:** `2026-11-03`، والتاريخ في [CHANGELOG.md](./CHANGELOG.md).

## البنية

- `index.html`: الواجهة، وقائمة المسودات `#draftSelect`. و`guide.html` دليل المعلمين المنسق للطباعة، و`USER_GUIDE.md` نسخته المكتوبة؛ ويُحدَّثان معاً.
- `css/styles.css`: التصميم والوضع الليلي.
- `js/`:
  - `constants.js`: `TEACHERS`، و`FORM_CONFIG` (رابط الاستمارة ومعرّفات حقولها)، وترتيب حقول الطالب.
  - `state.js`: الحالة والتخزين المحلي. و`drafts.js`: المسودات المتعددة (`sana_drafts`)، ومنها `lastFormHala` ({num, day}) يكتبه `recordFormSent` حين يُفتح رابط الاستمارة، ويعرضه `updateLastHalaHint` في `#lastHalaHint` تذكيراً لا يملأ الخانة. و`settings.js`: المظهر وإظهار الحقول.
  - `validation.js`: `validateReport` و`validateStudent` قبل النسخ والإرسال وPDF، يعلنان الخطأ في `#validationLive` وينقلان التركيز إليه. و`durationProblem`: المدة من دقيقة إلى `MAX_DURATION_MINUTES` (300).
  - `render.js` و`students.js` (ومنه زر «تدوير الواجبات») و`ui.js`.
  - `report.js`: نص التقرير، والنسخ، وPDF (`html2pdf.bundle.min.js` محلي)، وفتح الاستمارة. و`studentReportText` نص الطالب الواحد، يستعمله «نسخ» و`sendToParent` («أرسل لوليّ الأمر»، يُخفى بـ `send_parent` في إظهار الحقول): `wa.me/?text=` بلا رقم، وما جاوز `WHATSAPP_LINK_LIMIT` (1937) يُنسخ ويُفتح WhatsApp فارغاً.
  - `quran.js` و`quran-data.js`: منتقي المصحف (السور والصفحات 1-604 والأجزاء)، وبياناته في `data/`.
  - `app.js`: نقطة الانطلاق.

## القرارات

- **الإرسال إلى الاستمارة:** ينسخ التطبيق التقرير إلى الحافظة، ويفتح الاستمارة معبأة بأربعة حقول (المعلم، والفئة، والساعات، والدقائق)، ويلصق المعلم التقرير. فنص التقرير لا يمر في الرابط، لأنه كان يُسقط الطلب بخطأ 400.
- **الإرسال المباشر من التطبيق إلى السكربت مرفوض (كمال، 2026-10-27)،** فلا يُقترح بديل عن الطريق السابق.
- **نص التقرير لا يتغير شكله،** لأن `sana-reports-automation` يحلّله.
- **ما يُشترط قبل النسخ:** الاسم ثنائي حروفاً فقط بلا تكرار، والجنس والتقييم بلا افتراض، ورقم الحلقة إلزامي. والأسماء المعروفة في `sana_known_names` تُقترح بـ `datalist`.
- **التاريخ** من `input type="date"`، يُحفظ في `sana_settings.dateIso`، ويُطبع بـ `formatReportDate`.
- **PDF (2026-11-03):** صندوقه بخط الصفحة (`Readex Pro`) و`scale: 2`، و`drawArabicRtl` يرسم النص العربي من اليمين أثناء التصدير وحده؛ ورُفض `foreignObjectRendering` لأنه أخرج صفحة بيضاء.
- **منتقي المصحف:** يمنع ما فوق آيات السورة و604 صفحة وهو يُكتب، ويصلح ترتيب «من» و«إلى» في النص وحده؛ ويعيد التركيز إلى الحقل بعد «إدراج».
- **رقم الحلقة** لا يتغير وحده (2026-10-27)؛ وحقلا `lastSentHalaNum` و`lastSentOn` في المسودات القديمة لا يُقرآن.

## العمل المعلّق

لا شيء.
