/**
 * بناء وعرض عناصر الواجهة وبطاقات الطلاب (DOM Rendering)
 */
function renderStats() {
    document.getElementById('totalCount').textContent = students.length;
    document.getElementById('maleCount').textContent = students.filter(s => s.gender === 'male').length;
    document.getElementById('femaleCount').textContent = students.filter(s => s.gender === 'female').length;
}

function isFieldVisible(k) {
    // التقييم يتبع خانة نصه من RATED_FIELDS؛ فـ«تقييم_مراجعة» يتبع «مراجعة_قديمة» (الماضي) لا «مراجعة».
    const rated = RATED_FIELDS.find(f => f.rating === k);
    if (rated) return fieldVisibility[rated.text] !== false;
    return fieldVisibility[k] !== false;
}

// الخيار نص، أو {id, title} يُحفظ رمزه ويُعرض عنوانه.
function buildOptionsHtml(f, selected) {
    const options = f.opts.map(o => o.id ? { value: o.id, label: o.title } : { value: o, label: o || f.def });
    // المسودات القديمة تحفظ عبارة الوسام نفسها، فتبقى مختارة كما هي.
    if (selected && !options.some(o => o.value === selected)) options.push({ value: selected, label: selected });
    return options
        .map(o => `<option value="${escapeHtml(o.value)}" ${o.value === (selected || '') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
        .join('');
}

function buildStudentFieldHtml(f, s) {
    const isQuranField = ['تسميع', 'ماضي_قريب', 'مراجعة_قديمة', 'حفظ', 'ماضي_قريب_جديد', 'مراجعة'].includes(f.k);
    const showQuranBtn = isQuranField && (fieldVisibility['quran_picker'] !== false);
    // The screen reader reads the name without the visible label's colon.
    const name = f.l.replace(/:$/, '');
    const quranBtn = showQuranBtn
        ? `<button type="button" class="btn-quran" onclick="openQuranPicker(${s.id}, '${f.k}')" aria-label="اختيار من المصحف لحقل ${name}">📖 مصحف</button>`
        : '';

    const inputHtml = f.t === 'area'
        ? `<textarea placeholder="${f.ph}" aria-label="${name}" data-field="${f.k}" oninput="update(${s.id},'${f.k}',this.value)">${escapeHtml(s[f.k])}</textarea>`
        : `<select aria-label="${name}" data-field="${f.k}" onchange="update(${s.id},'${f.k}',this.value)">
            ${buildOptionsHtml(f, s[f.k])}
           </select>`;

    // Long notes and award texts take the whole row, so a long award is not cut short.
    const wide = ['ملاحظات', 'وسام', 'تنبيه'].includes(f.k) ? ' full-width' : '';
    return `
    <div class="form-group${wide}">
        <div class="field-header">
            <label>${f.l}</label>
            ${quranBtn}
        </div>
        ${inputHtml}
    </div>`;
}

function studentDisplayName(s) {
    return s.name.trim() || 'طالب جديد';
}

function genderLabel(gender) {
    if (gender === 'male') return 'ذكر';
    if (gender === 'female') return 'أنثى';
    return 'الجنس؟';
}

function buildStudentCardHtml(s, idx, isOpen, visibleFields) {
    const displayName = escapeHtml(studentDisplayName(s));
    const fieldsHtml = visibleFields.map(f => buildStudentFieldHtml(f, s)).join('');

    return `
    <details class="student-card" data-id="${s.id}" ${isOpen ? 'open' : ''}>
        <summary class="card-header">
            <div class="card-header-info">
                <span class="student-index-badge">${idx + 1}</span>
                <h2 class="student-name-display">${displayName}</h2>
                <span class="badge badge-gender badge-${s.gender || 'none'}">${genderLabel(s.gender)}</span>
                <span class="badge badge-grade${s.تقييم_تسميع ? '' : ' badge-none'}">${s.تقييم_تسميع || 'بلا تقييم'}</span>
            </div>
        </summary>
        <div class="card-body">
            <div class="card-fields-grid student-fields-grid">
                <div class="form-group">
                    <label>اسم الطالب:</label>
                    <input type="text" value="${escapeHtml(s.name)}" placeholder="الاسم ثنائياً" aria-label="اسم الطالب" data-field="name" ${fieldVisibility['name_suggestions'] !== false ? 'list="knownNames"' : ''} autocomplete="off" oninput="update(${s.id},'name',this.value)" onchange="onNameCommitted(${s.id}, this)">
                </div>
                <div class="form-group">
                    <label>الجنس:</label>
                    <select aria-label="الجنس" data-field="gender" onchange="update(${s.id},'gender',this.value)">
                        <option value="" ${!s.gender ? 'selected' : ''}>-- اختر --</option>
                        <option value="male" ${s.gender === 'male' ? 'selected' : ''}>ذكر</option>
                        <option value="female" ${s.gender === 'female' ? 'selected' : ''}>أنثى</option>
                    </select>
                </div>
                ${fieldsHtml}
            </div>
            <footer class="card-actions">
                <button type="button" onclick="copySingle(${s.id}, event)" class="btn btn-primary btn-sm btn-copy-student" aria-label="نسخ ${displayName}">نسخ</button>
                ${fieldVisibility['send_parent'] !== false ? `<button type="button" onclick="sendToParent(${s.id})" class="btn btn-outline btn-sm" style="border-color:var(--primary);color:var(--primary);">أرسل لوليّ الأمر</button>` : ''}
                <button type="button" onclick="rolloverStudent(${s.id})" class="btn btn-outline btn-sm btn-rollover" style="border-color:var(--primary);color:var(--primary);" aria-label="تدوير الواجبات">تدوير الواجبات</button>
                <button type="button" onclick="removeStudent(${s.id})" class="btn btn-danger btn-sm btn-remove-student" aria-label="حذف ${displayName}">حذف</button>
            </footer>
        </div>
    </details>`;
}

// إخفاء منتقي التاريخ يُبقي زرّي «اليوم» و«الأمس» ونص التاريخ المطبوع؛
// فإن كان الحقل فارغاً حين يُخفى مُلئ بتاريخ اليوم، لأنه لا سبيل إلى ملئه وهو مخفي.
function applySessionVisibility() {
    const dateInput = document.getElementById('reportDate');
    if (!dateInput) return;
    const showPicker = fieldVisibility['date_picker'] !== false;
    dateInput.hidden = !showPicker;
    if (!showPicker && !dateInput.value) {
        dateInput.value = todayKey();
        updateReportDateText();
    }
}

function render() {
    applySessionVisibility();
    renderStats();
    const list = document.getElementById('studentsList');
    if (!students.length) {
        list.innerHTML = `<div class="empty-state"><p>لم يتم تسجيل أي طالب حتى الآن.</p><button type="button" onclick="addStudent()" class="btn btn-success">+ إضافة الطالب الأول</button></div>`;
        return;
    }

    const visibleFields = STUDENT_FIELDS.filter(f => isFieldVisible(f.k));
    list.innerHTML = students.map((s, idx) => buildStudentCardHtml(s, idx, openIds.has(s.id), visibleFields)).join('');

    // تسجيل حالة فتح وغلق البطاقات
    list.querySelectorAll('.student-card').forEach(card => {
        card.addEventListener('toggle', () => {
            const id = Number(card.dataset.id);
            card.open ? openIds.add(id) : openIds.delete(id);
        });
    });
}
