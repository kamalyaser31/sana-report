/**
 * عمليات وبيانات الطلاب (Student Operations)
 */
function addStudent() {
    const id = Date.now();
    students.unshift({
        id,
        name: '',
        // الجنس والتقييمات تبدأ فارغة حتى يختارها المعلم؛ فالافتراض كان يُطبع على أنه اختيار.
        gender: '',
        تسميع: '',
        تقييم_تسميع: '',
        ماضي: '',
        تقييم_ماضي: '',
        ماضي_قريب: '',
        تقييم_ماضي_قريب: '',
        مراجعة_قديمة: '',
        تقييم_مراجعة: '',
        حفظ: '',
        ماضي_مقرر: '',
        ماضي_قريب_جديد: '',
        مراجعة: '',
        ملاحظات: '',
        وسام: ''
    });
    openIds.add(id);
    saveState();
    render();
    document.querySelector(`.student-card[data-id="${id}"] input`)?.focus();
}

function removeStudent(id) {
    const s = students.find(x => x.id === id);
    if (confirm(`هل أنت متأكد من حذف بيانات ${s?.name || 'الطالب'}؟`)) {
        const index = students.indexOf(s);
        students = students.filter(x => x.id !== id);
        openIds.delete(id);
        saveState();
        render();
        // render() أعاد بناء البطاقات فضاع التركيز: إلى الطالب التالي، ثم السابق، ثم زر الإضافة.
        const neighbour = students[Math.min(index, students.length - 1)];
        const target = neighbour
            ? document.querySelector(`.student-card[data-id="${neighbour.id}"] summary`)
            : document.querySelector('#studentsList .empty-state button');
        target?.focus();
    }
}

function renderStudentHeader(id) {
    const s = students.find(x => x.id === id);
    if (!s) return;
    const card = document.querySelector(`.student-card[data-id="${id}"]`);
    if (!card) return;
    const displayName = studentDisplayName(s);
    card.querySelector('.student-name-display').textContent = displayName;
    card.querySelector('.btn-copy-student').setAttribute('aria-label', `نسخ ${displayName}`);
    card.querySelector('.btn-remove-student').setAttribute('aria-label', `حذف ${displayName}`);
    const genderBadge = card.querySelector('.badge-gender');
    genderBadge.className = `badge badge-gender badge-${s.gender || 'none'}`;
    genderBadge.textContent = genderLabel(s.gender);
    const grade = card.querySelector('.badge-grade');
    grade.textContent = s.تقييم_تسميع || 'بلا تقييم';
    grade.classList.toggle('badge-none', !s.تقييم_تسميع);
}

// الأسماء المعروفة {الاسم: الجنس} تُقترح في حقل الاسم وتملأ الجنس، فلا يُعاد كتابة الاسم كل حلقة.
function loadKnownNames() {
    try {
        return JSON.parse(localStorage.getItem('sana_known_names') || '{}');
    } catch (e) {
        return {};
    }
}

function addKnownNames(list) {
    const known = loadKnownNames();
    list.forEach(s => {
        const name = normalizeName(s.name);
        if (!nameProblem(name) && (s.gender === 'male' || s.gender === 'female')) known[name] = s.gender;
    });
    localStorage.setItem('sana_known_names', JSON.stringify(known));
    renderKnownNames();
}

function seedKnownNames() {
    addKnownNames(drafts.flatMap(d => d.students || []));
}

function renderKnownNames() {
    const list = document.getElementById('knownNames');
    if (!list) return;
    list.innerHTML = Object.keys(loadKnownNames()).sort()
        .map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
}

function onNameCommitted(id, el) {
    const s = students.find(x => x.id === id);
    if (!s) return;
    const name = normalizeName(el.value);
    el.value = name;
    s.name = name;
    const knownGender = fieldVisibility['name_suggestions'] !== false ? loadKnownNames()[name] : '';
    if (knownGender && !s.gender) {
        s.gender = knownGender;
        const genderSelect = studentFieldElement(id, 'gender');
        if (genderSelect) genderSelect.value = knownGender;
    }
    saveState();
    renderStudentHeader(id);
}

function update(id, field, val) {
    const s = students.find(x => x.id === id);
    if (!s) return;
    s[field] = val;
    saveState();
    if (['name', 'gender', 'تقييم_تسميع'].includes(field)) {
        renderStudentHeader(id);
    }
}

function toggleAll() {
    const cards = document.querySelectorAll('#studentsList .student-card');
    if (!cards.length) return;
    const anyClosed = Array.from(cards).some(c => !c.open);
    cards.forEach(c => c.open = anyClosed);
    openIds = anyClosed ? new Set(students.map(s => s.id)) : new Set();
    document.getElementById('expandAllBtn').textContent = anyClosed ? 'طي الكل' : 'توسيع الكل';
}

function clearAll() {
    const current = getActiveDraft();
    if (!confirm(`مسح بيانات "${current.name}"؟\nسيُصفَّر طلاب هذه المسودة وحقول الجلسة.`)) return;

    students = [];
    openIds.clear();

    // تصفير حقول الجلسة مع استثناء اسم المعلم
    document.getElementById('reportDate').value = todayKey();
    showSessionFields({});

    saveState();
    render();
    showToast(`تم مسح بيانات ${current.name} بنجاح`);
}

function rolloverStudent(id) {
    const s = students.find(x => x.id === id);
    if (!s) return;
    // تدوير خانات فارغة يمسح التسميع، كما يقع إن ضُغط الزر مرتين.
    if (!REQUIRED_FIELDS.some(f => s[f.text]?.trim())) {
        return showToast('لا يوجد واجب جديد لتدويره');
    }
    if (!confirm(`تدوير واجبات ${s.name || 'الطالب'}؟\nينتقل المقرر للحصة القادمة إلى خانات اليوم، والحفظ الجديد إلى «الحاضر».`)) return;

    REQUIRED_FIELDS.forEach(f => {
        s[f.rollsTo] = s[f.text] || '';
        s[f.text] = '';
    });
    s.ملاحظات = '';
    s.وسام = '';
    RECITED_FIELDS.forEach(f => { s[f.rating] = ''; });
    saveState();
    render();
    document.querySelector(`.student-card[data-id="${id}"] .btn-rollover`)?.focus();
    showToast(`تم تدوير واجبات ${s.name || 'الطالب'} بنجاح ✓`);
}
