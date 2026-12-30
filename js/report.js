/**
 * صياغة وتصدير التقارير النصية و PDF ونموذج الاستمارة (Reporting & Exporting)
 */
function formatDurationText(hours, minutes) {
    const h = parseInt(hours || '0', 10);
    const m = parseInt(minutes || '0', 10);
    if (h > 0 && m > 0) return `${h} ${h === 1 ? 'ساعة' : (h === 2 ? 'ساعتان' : (h <= 10 ? 'ساعات' : 'ساعة'))} و${m} دقيقة`;
    if (h > 0) return `${h} ${h === 1 ? 'ساعة' : (h === 2 ? 'ساعتان' : (h <= 10 ? 'ساعات' : 'ساعة'))}`;
    if (m > 0) return `${m} دقيقة`;
    return '0 دقيقة';
}

function ratingLine(rating) {
    return rating ? `\nالتقييم: ${rating}` : '';
}

function pdfRating(rating) {
    return rating ? ` (تقييم: ${rating})` : '';
}

// «عبد الله محمد» يُنادى «عبد الله»، و«أم محمد» كنيتها كاملة، و«نور الدين علي» «نور الدين».
const NAME_PREFIXES = ['عبد', 'أم', 'ام', 'أبو', 'ابو', 'أمة', 'امة'];
const NAME_SUFFIXES = ['الله', 'الرحمن', 'الدين', 'الإسلام', 'الاسلام', 'الزهراء', 'الحق'];

function firstNameOf(fullName) {
    const [first = '', second = ''] = normalizeName(fullName).split(' ');
    const isCompound = NAME_PREFIXES.includes(first) || NAME_SUFFIXES.includes(second);
    return isCompound ? `${first} ${second}`.trim() : first;
}

/** نص الوسام بحسب الفئة والجنس؛ والعبارة المحفوظة في مسودة قديمة تُطبع كما هي. */
function awardText(s) {
    const award = AWARDS.find(a => a.id === s.وسام);
    if (!award) return s.وسام.trim();
    if (document.getElementById('studentCategory')?.value === 'كبار') return award.adult;
    return award[s.gender === 'male' ? 'male' : 'female'].replace('{name}', () => firstNameOf(s.name));
}

function alertText(s) {
    return ALERTS.find(a => a.id === s.تنبيه)?.title || s.تنبيه;
}

function formatStudent(s) {
    const isMale = s.gender === 'male';
    const vis = k => fieldVisibility[k] !== false;
    let res = `${isMale ? 'الطالب' : 'الطالبة'}: ${s.name.trim() || 'بدون اسم'}\n\n`;
    if (vis('تسميع') && s.تسميع?.trim()) res += `التسميع:\n${s.تسميع.trim()}${ratingLine(s.تقييم_تسميع)}\n━━━━━━━━━━━━━━━\n`;
    if (vis('مراجعة_قديمة') && s.مراجعة_قديمة?.trim()) res += `الماضي:\n${s.مراجعة_قديمة.trim()}${ratingLine(s.تقييم_مراجعة)}\n━━━━━━━━━━━━━━━\n`;
    if (vis('ماضي_قريب') && s.ماضي_قريب?.trim()) res += `الماضي القريب:\n${s.ماضي_قريب.trim()}${ratingLine(s.تقييم_ماضي_قريب)}\n━━━━━━━━━━━━━━━\n`;
    if (vis('حفظ') && s.حفظ?.trim()) res += `الحفظ الجديد:\n${s.حفظ.trim()}\n━━━━━━━━━━━━━━━\n`;
    if (vis('مراجعة') && s.مراجعة?.trim()) res += `الماضي المطلوب:\n${s.مراجعة.trim()}\n━━━━━━━━━━━━━━━\n`;
    if (vis('ماضي_قريب_جديد') && s.ماضي_قريب_جديد?.trim()) res += `الماضي القريب المطلوب:\n${s.ماضي_قريب_جديد.trim()}\n━━━━━━━━━━━━━━━\n`;
    if (vis('ملاحظات') && s.ملاحظات?.trim()) res += `ملاحظات:\n${s.ملاحظات.trim().replace(/يسمع/g, isMale ? 'يسمع' : 'تسمع').replace(/يستمر/g, isMale ? 'يستمر' : 'تستمر')}\n━━━━━━━━━━━━━━━\n`;
    // التنبيه قبل الوسام وبعده فاصل، فلا يحسبه محلل الشيتات وساماً.
    if (vis('تنبيه') && s.تنبيه) res += `التنبيه:\n${alertText(s)}\n━━━━━━━━━━━━━━━\n`;
    if (vis('وسام') && s.وسام?.trim()) res += `الوسام:\n${awardText(s)}\n`;
    return res.replace(/\n━━━━━━━━━━━━━━━\n$/, '');
}

function getFullReportText() {
    const getFieldValue = id => document.getElementById(id)?.value || '';
    const durationText = formatDurationText(getFieldValue('durationHours'), getFieldValue('durationMinutes'));

    let rep = `${BASMALA}\n${HEADER}\n`;
    rep += `التاريخ: ${getReportDateText()}\n`;
    rep += `الفترة: ${getFieldValue('halaType')}\n`;
    if (getFieldValue('halaNum')) rep += `رقم الحلقة: ${getFieldValue('halaNum')}\n`;
    rep += `المدة: ${durationText}\n`;
    if (getFieldValue('teacherName')) rep += `المعلم: ${getFieldValue('teacherName')}\n`;
    rep += `عدد الطلاب: ${students.length}\n━━━━━━━━━━━━━━━\n`;

    // ترتيب عكسي لمطابقة أسلوب النشر المعتمد للحلقات
    [...students].reverse().forEach(s => rep += formatStudent(s) + "\n\n━━━━━━━━━━━━━━━\n");
    rep += `\n*نسأل الله لهم التوفيق والسداد.*`;
    return rep;
}

function copyAll(e) {
    if (!students.length) return showToast('لا يوجد طلاب مسجلون لنسخ التقرير');
    if (!validateReport().ok) return;
    addKnownNames(students);
    const rep = getFullReportText();
    copyText(rep, e?.target || document.querySelector('button[onclick*="copyAll"]'));
}

/** نص الطالب الواحد بعد التحقق من بياناته، أو null إن لم تكتمل. */
function studentReportText(id) {
    const s = students.find(x => x.id === id);
    if (!s) return null;
    if (!validateStudent(s).ok) return null;
    addKnownNames([s]);
    const getFieldValue = fieldId => document.getElementById(fieldId)?.value || '';
    return `${BASMALA}\n${HEADER}\nالتاريخ: ${getReportDateText()}\nالمعلم: ${getFieldValue('teacherName')}\n━━━━━━━━━━━━━━━\n${formatStudent(s)}\n\n*نسأل الله ${s.gender === 'male' ? 'له' : 'لها'} التوفيق.*`;
}

function copySingle(id, e) {
    const rep = studentReportText(id);
    if (rep) copyText(rep, e?.target);
}

// بلا رقم: يختار المعلم وليّ الأمر من جهات اتصاله، فلا هواتف في التطبيق.
function sendToParent(id) {
    const rep = studentReportText(id);
    if (!rep) return;
    const link = `https://wa.me/?text=${encodeURIComponent(rep)}`;
    if (link.length <= WHATSAPP_LINK_LIMIT) {
        window.open(link, '_blank');
        return;
    }
    // أطول من أن يحمله الرابط: يُنسخ النص ويُفتح WhatsApp ليلصقه المعلم.
    navigator.clipboard?.writeText(rep).then(() => {
        showToast('التقرير طويل، فنُسخ.. الصقه في محادثة وليّ الأمر');
    }).catch(() => {
        prompt('انسخ التقرير والصقه في محادثة وليّ الأمر:', rep);
    });
    window.open('https://wa.me/?text=', '_blank');
}

function copyText(text, btn) {
    navigator.clipboard?.writeText(text).then(() => {
        showToast('تم النسخ في الحافظة ✓');
        if (btn && btn.tagName === 'BUTTON') {
            const orig = btn.textContent;
            btn.textContent = 'تم النسخ ✓';
            btn.disabled = true;
            setTimeout(() => {
                btn.textContent = orig;
                btn.disabled = false;
            }, 1400);
        }
    }).catch(() => {
        // Clipboard denied — intentional fallback via native prompt
        prompt('انسخ التقرير:', text);
    });
}

function submitToGoogleForm() {
    if (!students.length) {
        return showToast('يرجى إضافة الطلاب قبل الإرسال للاستمارة');
    }
    if (!validateReport().ok) return;
    addKnownNames(students);

    const getFieldValue = id => document.getElementById(id)?.value || '';
    const reportText = getFullReportText();

    // نسخ التقرير في الحافظة ليلصقه المعلم يدوياً في الاستمارة
    navigator.clipboard?.writeText(reportText).then(() => {
        showToast('تم نسخ التقرير.. الصقه في خانة التقرير بالاستمارة ✓');
    }).catch(() => {
        prompt('انسخ التقرير للصقه في الاستمارة:', reportText);
    });

    // تجهيز معلمات الرابط المعبأ مسبقاً (بيانات الجلسة فقط دون نص التقرير منعاً لتجاوز طول الرابط)
    const params = new URLSearchParams();
    params.append('usp', 'pp_url');
    params.append(FORM_CONFIG.ENTRIES.TEACHER, getFieldValue('teacherName'));
    params.append(FORM_CONFIG.ENTRIES.STUDENT_CATEGORY, getFieldValue('studentCategory'));
    params.append(FORM_CONFIG.ENTRIES.HOURS, getFieldValue('durationHours') || '0');
    params.append(FORM_CONFIG.ENTRIES.MINUTES, getFieldValue('durationMinutes') || '0');

    window.open(`${FORM_CONFIG.URL}?${params.toString()}`, '_blank');
    recordFormSent(toWesternDigits(getFieldValue('halaNum')).trim());
}

function buildPdfHtml(sessionFields, studentsList) {
    const { date, halaType, halaNum, studentCategory, teacherName, durationText } = sessionFields;
    const halaTypeDisplay = halaNum ? `${halaType} (حلقة ${halaNum})` : halaType;

    const studentRows = studentsList.map((s, i) => `
        <div style="border:1px solid #006655;border-radius:5px;padding:10px;margin-bottom:10px;page-break-inside:avoid;font-size:13px;line-height:1.5;">
            <div style="display:flex;justify-content:space-between;border-bottom:1px solid #eee;padding-bottom:4px;margin-bottom:6px;font-weight:bold;color:#006655;">
                <span>${i + 1}. ${s.gender === 'male' ? 'الطالب' : 'الطالبة'}: ${escapeHtml(s.name) || 'بدون اسم'}</span>
                ${fieldVisibility['تسميع'] !== false && s.تسميع?.trim() && s.تقييم_تسميع ? `<span>التقييم: ${s.تقييم_تسميع}</span>` : ''}
            </div>
            ${(fieldVisibility['تسميع'] !== false && s.تسميع) ? `<div><strong>التسميع:</strong> ${escapeHtml(s.تسميع)}${pdfRating(s.تقييم_تسميع)}</div>` : ''}
            ${(fieldVisibility['مراجعة_قديمة'] !== false && s.مراجعة_قديمة) ? `<div><strong>الماضي:</strong> ${escapeHtml(s.مراجعة_قديمة)}${pdfRating(s.تقييم_مراجعة)}</div>` : ''}
            ${(fieldVisibility['ماضي_قريب'] !== false && s.ماضي_قريب) ? `<div><strong>الماضي القريب:</strong> ${escapeHtml(s.ماضي_قريب)}${pdfRating(s.تقييم_ماضي_قريب)}</div>` : ''}
            ${(fieldVisibility['حفظ'] !== false && s.حفظ) ? `<div><strong>الحفظ الجديد:</strong> ${escapeHtml(s.حفظ)}</div>` : ''}
            ${(fieldVisibility['مراجعة'] !== false && s.مراجعة) ? `<div><strong>الماضي المطلوب:</strong> ${escapeHtml(s.مراجعة)}</div>` : ''}
            ${(fieldVisibility['ماضي_قريب_جديد'] !== false && s.ماضي_قريب_جديد) ? `<div><strong>الماضي القريب المطلوب:</strong> ${escapeHtml(s.ماضي_قريب_جديد)}</div>` : ''}
            ${(fieldVisibility['ملاحظات'] !== false && s.ملاحظات) ? `<div><strong>ملاحظات:</strong> ${escapeHtml(s.ملاحظات)}</div>` : ''}
            ${(fieldVisibility['تنبيه'] !== false && s.تنبيه) ? `<div style="font-weight:bold;"><strong>التنبيه:</strong> ${escapeHtml(alertText(s))}</div>` : ''}
            ${(fieldVisibility['وسام'] !== false && s.وسام) ? `<div style="color:#d97706;font-weight:bold;"><strong>الوسام:</strong> ${escapeHtml(awardText(s))}</div>` : ''}
        </div>
    `).join('');

    return `
        <div style="text-align:center;border-bottom:2px solid #006655;padding-bottom:10px;margin-bottom:15px;">
            <h3 style="margin:0 0 5px 0;color:#006655;">${BASMALA}</h3>
            <h2 style="margin:0;">تقرير أكاديمية سنا لتعليم القرآن الكريم</h2>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:15px;font-size:13px;">
            <tr>
                <td style="padding:6px;border:1px solid #ddd;"><strong>التاريخ:</strong> ${escapeHtml(date)}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>الفترة:</strong> ${escapeHtml(halaTypeDisplay)}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>فئة الطلاب:</strong> ${escapeHtml(studentCategory)}</td>
            </tr>
            <tr>
                <td style="padding:6px;border:1px solid #ddd;"><strong>المعلم:</strong> ${escapeHtml(teacherName || '-')}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>المدة:</strong> ${escapeHtml(durationText)}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>عدد الطلاب:</strong> ${studentsList.length}</td>
            </tr>
        </table>
        ${studentRows}
        <div style="text-align:center;margin-top:15px;font-size:12px;color:#777;">نسأل الله للطلاب التوفيق والسداد • أكاديمية سنا</div>
    `;
}

// html2canvas draws each Arabic word left-to-right, which moves its brackets and
// colons to the wrong side; while the PDF is drawn, Arabic text is drawn right-to-left
// from the same left edge. Returns the function that puts canvas drawing back.
function drawArabicRtl() {
    const proto = CanvasRenderingContext2D.prototype;
    const fillText = proto.fillText;
    proto.fillText = function (text, x, y, ...rest) {
        // A bracket or colon beside a number ("7)") belongs to the Arabic line around it too.
        if (!/[؀-ۿ]/.test(text) && !/^[\d\s().:،]+$/.test(text)) return fillText.call(this, text, x, y, ...rest);
        const { direction, textAlign } = this;
        this.direction = 'rtl';
        this.textAlign = 'left';
        fillText.call(this, text, x, y, ...rest);
        this.direction = direction;
        this.textAlign = textAlign;
    };
    return () => { proto.fillText = fillText; };
}

function exportPDF() {
    if (!students.length) return showToast('لا يوجد طلاب لتصدير التقرير');
    if (!validateReport().ok) return;
    showToast('جاري تجهيز ملف PDF...');
    const getFieldValue = id => document.getElementById(id)?.value || '';
    const durationText = formatDurationText(getFieldValue('durationHours'), getFieldValue('durationMinutes'));

    const sessionFields = {
        date: getReportDateText(),
        halaType: getFieldValue('halaType'),
        halaNum: getFieldValue('halaNum'),
        studentCategory: getFieldValue('studentCategory'),
        teacherName: getFieldValue('teacherName'),
        durationText
    };

    const box = document.createElement('div');
    // The page's own font: with the generic one, html2canvas measures the words narrower than the
    // browser lays them out, which leaves wide gaps between them.
    box.style.cssText = 'box-sizing:border-box;padding:20px;font-family:"Readex Pro",sans-serif;direction:rtl;color:#111;background:#fff;';
    box.innerHTML = buildPdfHtml(sessionFields, students);
    document.body.appendChild(box);

    const fname = `تقرير_سنا_${(getReportDateText() || 'يومي').replace(/[ /\\:]/g, '_')}.pdf`;

    if (typeof html2pdf !== 'undefined') {
        // scale 2 keeps print sharp.
        const restore = drawArabicRtl();
        html2pdf().set({ margin: 8, filename: fname, image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4' } }).from(box).save().then(() => { restore(); box.remove(); }).catch(() => { restore(); box.remove(); window.print(); });
    } else {
        box.remove();
        window.print();
    }
}
