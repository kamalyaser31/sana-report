/**
 * منتقي المصحف الشريف المحلي دون اتصال — مبني على طبقتَي البيانات والمنطق من fihris.
 */
const FIHRIS_DATA_URL = './data/mushaf-hafs-madani-604.json';
const MAX_SEARCH_RESULTS = 6;
const OPENING_WORDS_COUNT = 4;
const UTHMANI_WAQF_MARKS = /[\u06D6-\u06ED]/g;

let fihrisInstance = null;
let fihrisPromise = null;
let pickerInitialized = false;
let activePicker = {
    studentId: null,
    fieldKey: null,
    activeTab: 'surah',
    opener: null,
    results: []
};

function ayahCount(n) {
    if (n === 1) return 'آية واحدة';
    if (n === 2) return 'آيتان';
    return n <= 10 ? `${n} آيات` : `${n} آية`;
}

function toLatinDigits(text) {
    return typeof Fihris !== 'undefined' ? Fihris.toLatin(text ?? '') : String(text ?? '');
}

/** Strips Uthmani waqf marks and ornate parentheses so PDF (Readex Pro) and screen readers stay clean. */
function cleanQuranText(text) {
    return toLatinDigits(text)
        .replace(UTHMANI_WAQF_MARKS, '')
        .replace(/\s*﴿\s*/g, ': ')
        .replace(/\s*﴾/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanOpening(entry, words = OPENING_WORDS_COUNT) {
    return cleanQuranText(fihrisInstance.opening(entry, words));
}

function quarterLabel(rub) {
    return `${fihrisInstance.quarterName(rub)} ${rub.hizb}`;
}

function parseAyahKey(key) {
    const [surah, ayah] = String(key || '1:1').split(':').map(Number);
    return { surah: surah || 1, ayah: ayah || 1 };
}

/** Keeps a numeric text box inside [min, max], accepting Arabic-Indic and Western digits. */
function clampInput(input, min, max, fallback) {
    const normalized = toLatinDigits(input?.value || '').replace(/[^0-9]/g, '');
    let n = parseInt(normalized, 10);
    if (Number.isNaN(n)) n = fallback;
    n = Math.min(Math.max(n, min), max);
    if (input && input.value.trim() !== '' && String(n) !== normalized) {
        input.value = String(n);
    }
    return n;
}

function ensureFihrisLoaded() {
    if (fihrisInstance) return Promise.resolve(fihrisInstance);
    if (fihrisPromise) return fihrisPromise;

    fihrisPromise = fetch(FIHRIS_DATA_URL)
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        })
        .then((data) => {
            if (typeof Fihris === 'undefined') throw new Error('Fihris not loaded');
            fihrisInstance = Fihris.create(data);
            return fihrisInstance;
        })
        .catch((err) => {
            fihrisPromise = null;
            throw err;
        });

    return fihrisPromise;
}

function setPickerError(message) {
    const errEl = document.getElementById('pickerLoadError');
    const insertBtn = document.getElementById('pickerInsertBtn');
    if (errEl) {
        errEl.textContent = message || '';
        errEl.hidden = !message;
    }
    if (insertBtn) insertBtn.disabled = Boolean(message);
}

function initQuranPickerOnce() {
    if (pickerInitialized || !fihrisInstance) return;

    const surahSel = document.getElementById('pickerSurahSelect');
    if (surahSel) {
        surahSel.innerHTML = fihrisInstance.data.surahs
            .map((s) => `<option value="${s.n}">${s.n}. سورة ${s.name} (${ayahCount(s.ayahs)})</option>`)
            .join('');
    }

    const juzSel = document.getElementById('pickerJuzSelect');
    if (juzSel) {
        juzSel.innerHTML = fihrisInstance.data.juz
            .map((j) => `<option value="${j.n}">الجزء ${j.n} (ص ${j.page})</option>`)
            .join('');
    }

    pickerInitialized = true;
    onSurahChange();
    onJuzChange();
}

async function openQuranPicker(studentId, fieldKey) {
    activePicker.studentId = studentId;
    activePicker.fieldKey = fieldKey;
    activePicker.opener = document.activeElement;

    const modal = document.getElementById('quranModal');
    if (modal) modal.style.display = 'flex';
    clearPickerSearch();
    setPickerError('');

    const searchInput = document.getElementById('pickerSearchInput');
    if (searchInput) searchInput.focus();

    try {
        await ensureFihrisLoaded();
        initQuranPickerOnce();
        setQuranTab(activePicker.activeTab || 'surah', { sync: false });
        updateQuranPreview();
    } catch (err) {
        console.error('Failed to load fihris data:', err);
        setPickerError('تعذّر تحميل بيانات المصحف. افتح التطبيق عبر الخادم أو أعد المحاولة.');
    }
}

function closeQuranPicker() {
    const modal = document.getElementById('quranModal');
    if (!modal || modal.style.display === 'none') return;
    clearPickerSearch();
    modal.style.display = 'none';
    if (activePicker.opener?.isConnected) activePicker.opener.focus();
}

/** Resolves the current reference page (and optional ayah/endPage) from the active tab for cross-tab sync. */
function getCurrentTabReference() {
    if (!fihrisInstance) return null;
    const tab = activePicker.activeTab;

    if (tab === 'surah') {
        const surah = getSelectedSurah();
        const a = clampInput(document.getElementById('pickerFromAyah'), 1, surah.ayahs, 1);
        const b = clampInput(document.getElementById('pickerToAyah'), 1, surah.ayahs, surah.ayahs);
        const fromA = Math.min(a, b);
        const toA = Math.max(a, b);
        const startPage = fihrisInstance.pageOf(`${surah.n}:${fromA}`);
        const endPage = fihrisInstance.pageOf(`${surah.n}:${toA}`);
        return { page: startPage, endPage, ayah: `${surah.n}:${fromA}` };
    }

    if (tab === 'page') {
        const pa = clampInput(document.getElementById('pickerFromPage'), fihrisInstance.first, fihrisInstance.last, 1);
        const pb = clampInput(document.getElementById('pickerToPage'), fihrisInstance.first, fihrisInstance.last, pa);
        const fromP = Math.min(pa, pb);
        const toP = Math.max(pa, pb);
        return { page: fromP, endPage: toP, ayah: fihrisInstance.where(fromP)?.first || null };
    }

    if (tab === 'juz') {
        const entry = getSelectedJuzEntry();
        return entry ? { page: entry.page, endPage: entry.page, ayah: entry.ayah } : null;
    }

    return null;
}

function applyReferenceToTab(tab, ref) {
    if (!fihrisInstance || !ref || !ref.page) return;
    const where = fihrisInstance.where(ref.page);
    if (!where) return;

    if (tab === 'page') {
        const fromInput = document.getElementById('pickerFromPage');
        const toInput = document.getElementById('pickerToPage');
        if (fromInput) fromInput.value = String(ref.page);
        if (toInput) toInput.value = String(Math.max(ref.page, ref.endPage || ref.page));
        return;
    }

    if (tab === 'surah') {
        const start = parseAyahKey(ref.ayah || where.first);
        const surah = fihrisInstance.surah(start.surah) || where.surahs[0];
        if (!surah) return;

        const endWhere = fihrisInstance.where(Math.max(ref.page, ref.endPage || ref.page)) || where;
        const end = parseAyahKey(endWhere.last);
        const toAyah = end.surah === surah.n ? end.ayah : surah.ayahs;

        const surahSel = document.getElementById('pickerSurahSelect');
        const fromInput = document.getElementById('pickerFromAyah');
        const toInput = document.getElementById('pickerToAyah');
        if (surahSel) surahSel.value = String(surah.n);
        if (fromInput) fromInput.value = String(start.ayah);
        if (toInput) toInput.value = String(Math.max(start.ayah, toAyah));
        return;
    }

    if (tab === 'juz') {
        const juzSel = document.getElementById('pickerJuzSelect');
        if (juzSel) juzSel.value = String(where.juz);
        populateRubSelect(where.juz);
        const rubSel = document.getElementById('pickerRubSelect');
        if (rubSel && where.rub) rubSel.value = `rub_${where.rub.n}`;
    }
}

function setQuranTab(tab, options = {}) {
    const shouldSync = options.sync !== false;
    const previousTab = activePicker.activeTab;

    if (shouldSync && fihrisInstance && previousTab && previousTab !== tab) {
        const ref = getCurrentTabReference();
        applyReferenceToTab(tab, ref);
    }

    activePicker.activeTab = tab;
    ['surah', 'page', 'juz'].forEach((t) => {
        const key = t.charAt(0).toUpperCase() + t.slice(1);
        const btn = document.getElementById(`tab${key}Btn`);
        const content = document.getElementById(`tab${key}Content`);
        if (btn) {
            btn.classList.toggle('active', t === tab);
            btn.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        }
        if (content) content.style.display = t === tab ? 'block' : 'none';
    });
    updateQuranPreview();
}

function getSelectedSurah() {
    const surahId = parseInt(document.getElementById('pickerSurahSelect')?.value || '1', 10);
    return fihrisInstance?.surah(surahId) || { n: 1, name: 'الفاتحة', ayahs: 7, page: 1 };
}

function onSurahChange() {
    if (!fihrisInstance) return;
    const surah = getSelectedSurah();
    const fromInput = document.getElementById('pickerFromAyah');
    const toInput = document.getElementById('pickerToAyah');
    if (fromInput && toInput) {
        const fromVal = clampInput(fromInput, 1, surah.ayahs, 1);
        const toVal = parseInt(toLatinDigits(toInput.value).replace(/[^0-9]/g, ''), 10);
        if (Number.isNaN(toVal) || toVal > surah.ayahs || toVal < fromVal) {
            toInput.value = String(Math.min(Math.max(fromVal, 10), surah.ayahs));
        }
    }
    updateQuranPreview();
}

function setSurahRange(rangeType) {
    if (!fihrisInstance) return;
    const surah = getSelectedSurah();
    const fromInput = document.getElementById('pickerFromAyah');
    const toInput = document.getElementById('pickerToAyah');
    if (!fromInput || !toInput) return;

    if (rangeType === 'full') {
        fromInput.value = '1';
        toInput.value = String(surah.ayahs);
    } else if (rangeType === 'firstHalf') {
        fromInput.value = '1';
        toInput.value = String(Math.max(1, Math.floor(surah.ayahs / 2)));
    } else if (rangeType === 'secondHalf') {
        fromInput.value = String(Math.min(surah.ayahs, Math.floor(surah.ayahs / 2) + 1));
        toInput.value = String(surah.ayahs);
    } else if (rangeType === 'first10') {
        fromInput.value = '1';
        toInput.value = String(Math.min(10, surah.ayahs));
    }
    updateQuranPreview();
}

function setPageRange(count) {
    if (!fihrisInstance) return;
    const fromP = clampInput(
        document.getElementById('pickerFromPage'),
        fihrisInstance.first,
        fihrisInstance.last,
        1
    );
    const toInput = document.getElementById('pickerToPage');
    if (toInput) {
        toInput.value = String(Math.min(fihrisInstance.last, fromP + count - 1));
    }
    updateQuranPreview();
}

function populateRubSelect(juzNum) {
    const rubSel = document.getElementById('pickerRubSelect');
    if (!rubSel || !fihrisInstance) return;

    const ahzab = fihrisInstance.data.hizb.filter((h) => h.juz === juzNum);
    let opts = `<option value="full">كامل الجزء ${juzNum}</option>`;

    ahzab.forEach((h) => {
        opts += `<option value="hizb_${h.n}">الحزب ${h.n} كاملاً (ص ${h.page})</option>`;
    });

    ahzab.forEach((h) => {
        fihrisInstance.quarters(h.n).forEach((r) => {
            opts += `<option value="rub_${r.n}">${quarterLabel(r)}: ${cleanOpening(r)}</option>`;
        });
    });

    rubSel.innerHTML = opts;
}

function onJuzChange() {
    if (!fihrisInstance) return;
    const juzNum = parseInt(document.getElementById('pickerJuzSelect')?.value || '1', 10);
    populateRubSelect(juzNum);
    updateQuranPreview();
}

function getSelectedJuzEntry() {
    if (!fihrisInstance) return null;
    const juzNum = parseInt(document.getElementById('pickerJuzSelect')?.value || '1', 10);
    const rubVal = document.getElementById('pickerRubSelect')?.value || 'full';

    if (rubVal === 'full') return fihrisInstance.juz(juzNum);
    if (rubVal.startsWith('hizb_')) return fihrisInstance.hizb(parseInt(rubVal.slice(5), 10));
    if (rubVal.startsWith('rub_')) return fihrisInstance.rub(parseInt(rubVal.slice(4), 10));
    return fihrisInstance.juz(juzNum);
}

function collectSurahsInPages(fromP, toP) {
    const seen = new Set();
    const list = [];
    for (let p = fromP; p <= toP; p++) {
        const w = fihrisInstance.where(p);
        if (!w) continue;
        w.surahs.forEach((s) => {
            if (s && !seen.has(s.n)) {
                seen.add(s.n);
                list.push(s);
            }
        });
    }
    return list;
}

function formatSurahListLabel(surahs) {
    if (!surahs.length) return '';
    if (surahs.length === 1) return `سورة ${surahs[0].name}`;
    if (surahs.length <= 3) return surahs.map((s) => s.name).join('، ');
    return `${surahs[0].name} - ${surahs[surahs.length - 1].name}`;
}

function formatPageAyahHint(fromP, toP, surahs) {
    const firstWhere = fihrisInstance.where(fromP);
    const lastWhere = fihrisInstance.where(toP);
    if (!firstWhere || !lastWhere) return '';

    const start = parseAyahKey(firstWhere.first);
    const end = parseAyahKey(lastWhere.last);
    const startSurah = fihrisInstance.surah(start.surah)?.name || '';
    const endSurah = fihrisInstance.surah(end.surah)?.name || '';

    const ayahPart = start.surah === end.surah
        ? `سورة ${startSurah}: الآيات ${start.ayah} – ${end.ayah}`
        : `من ${startSurah} (${start.ayah}) إلى ${endSurah} (${end.ayah})`;

    if (surahs.length > 1 && surahs.length <= 3) {
        return `${surahs.map((s) => s.name).join('، ')} — ${ayahPart}`;
    }
    return ayahPart;
}

function updateQuranPreview() {
    if (!fihrisInstance) return '';
    const tab = activePicker.activeTab || 'surah';
    let text = '';

    if (tab === 'surah') {
        const surah = getSelectedSurah();
        const a = clampInput(document.getElementById('pickerFromAyah'), 1, surah.ayahs, 1);
        const b = clampInput(document.getElementById('pickerToAyah'), 1, surah.ayahs, surah.ayahs);
        const fromA = Math.min(a, b);
        const toA = Math.max(a, b);

        text = (fromA === 1 && toA === surah.ayahs)
            ? `سورة ${surah.name} كاملة`
            : `سورة ${surah.name} من (${fromA}:${toA})`;

        const p1 = fihrisInstance.pageOf(`${surah.n}:${fromA}`);
        const p2 = fihrisInstance.pageOf(`${surah.n}:${toA}`);
        const surahInfo = document.getElementById('surahPageInfo');
        if (surahInfo) {
            surahInfo.textContent = p1 === p2
                ? `الموضع في المصحف: صفحة ${p1}`
                : `الموضع في المصحف: من صفحة ${p1} إلى صفحة ${p2}`;
        }
    } else if (tab === 'page') {
        const pa = clampInput(document.getElementById('pickerFromPage'), fihrisInstance.first, fihrisInstance.last, 1);
        const pb = clampInput(document.getElementById('pickerToPage'), fihrisInstance.first, fihrisInstance.last, pa);
        const fromP = Math.min(pa, pb);
        const toP = Math.max(pa, pb);
        const surahs = collectSurahsInPages(fromP, toP);
        const surahLabel = formatSurahListLabel(surahs);

        const infoEl = document.getElementById('pageSurahInfo');
        if (infoEl) infoEl.textContent = formatPageAyahHint(fromP, toP, surahs);

        text = fromP === toP
            ? `الصفحة ${fromP} (${surahLabel})`
            : `من صفحة ${fromP} إلى صفحة ${toP} (${surahLabel})`;
    } else if (tab === 'juz') {
        const juzNum = parseInt(document.getElementById('pickerJuzSelect')?.value || '1', 10);
        const rubVal = document.getElementById('pickerRubSelect')?.value || 'full';
        const entry = getSelectedJuzEntry();

        if (rubVal === 'full') {
            text = `الجزء ${juzNum} كاملاً`;
        } else if (rubVal.startsWith('hizb_') && entry) {
            text = `الجزء ${juzNum} - الحزب ${entry.n}`;
        } else if (rubVal.startsWith('rub_') && entry) {
            text = `الجزء ${juzNum} - ${quarterLabel(entry)} (${cleanOpening(entry)})`;
        }

        const juzInfo = document.getElementById('juzPageInfo');
        if (juzInfo && entry) {
            juzInfo.textContent = `يبدأ في صفحة ${entry.page} — ${cleanOpening(entry)}`;
        }
    }

    const previewEl = document.getElementById('quranPreviewText');
    if (previewEl) previewEl.textContent = text;
    return text;
}

/* --- البحث السريع في المصحف --- */

function announceSearchStatus(message) {
    const statusEl = document.getElementById('pickerSearchStatus');
    if (statusEl) statusEl.textContent = message;
}

function clearPickerSearch() {
    const input = document.getElementById('pickerSearchInput');
    const list = document.getElementById('pickerSearchResults');
    if (input) input.value = '';
    if (list) {
        list.innerHTML = '';
        list.hidden = true;
    }
    activePicker.results = [];
    announceSearchStatus('');
}

function formatSearchCount(n) {
    if (n === 0) return 'لا نتائج مطابقة';
    if (n === 1) return 'نتيجة واحدة، اضغط Enter للاختيار';
    if (n === 2) return 'نتيجتان، اضغط Enter لاختيار الأولى';
    return `${n} نتائج، اضغط Enter لاختيار الأولى`;
}

function onPickerSearchInput() {
    const input = document.getElementById('pickerSearchInput');
    const list = document.getElementById('pickerSearchResults');
    if (!input || !list || !fihrisInstance) return;

    const q = input.value.trim();
    if (!q) {
        list.innerHTML = '';
        list.hidden = true;
        activePicker.results = [];
        announceSearchStatus('');
        return;
    }

    const found = fihrisInstance.places(q).slice(0, MAX_SEARCH_RESULTS);
    activePicker.results = found;

    if (!found.length) {
        list.innerHTML = '';
        list.hidden = true;
        announceSearchStatus(formatSearchCount(0));
        return;
    }

    list.innerHTML = '';
    found.forEach((item, idx) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'picker-search-item';
        btn.dataset.idx = String(idx);

        const titleSpan = document.createElement('span');
        titleSpan.className = 'picker-search-item-title';
        titleSpan.textContent = cleanQuranText(item.title);

        const subSpan = document.createElement('span');
        subSpan.className = 'picker-search-item-sub';
        subSpan.textContent = cleanQuranText(item.sub);

        btn.append(titleSpan, subSpan);
        btn.addEventListener('click', () => applySearchResult(idx));
        btn.addEventListener('keydown', (e) => onSearchResultKeydown(e, idx));
        li.append(btn);
        list.append(li);
    });

    list.hidden = false;
    announceSearchStatus(formatSearchCount(found.length));
}

function onPickerSearchKeydown(e) {
    if (e.key === 'Enter' && activePicker.results.length) {
        e.preventDefault();
        applySearchResult(0);
    } else if (e.key === 'ArrowDown' && activePicker.results.length) {
        e.preventDefault();
        document.querySelector('#pickerSearchResults .picker-search-item')?.focus();
    } else if (e.key === 'Escape' && e.currentTarget.value.trim()) {
        e.preventDefault();
        e.stopPropagation();
        clearPickerSearch();
    }
}

function onSearchResultKeydown(e, idx) {
    const items = document.querySelectorAll('#pickerSearchResults .picker-search-item');
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[Math.min(idx + 1, items.length - 1)]?.focus();
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (idx === 0) document.getElementById('pickerSearchInput')?.focus();
        else items[idx - 1]?.focus();
    } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        clearPickerSearch();
        document.getElementById('pickerSearchInput')?.focus();
    }
}

function applySearchResult(idx) {
    const item = activePicker.results[idx];
    if (!item || !fihrisInstance) return;

    const chosenTitle = cleanQuranText(item.title);
    clearPickerSearch();

    let focusTarget = null;

    if (item.kind === 'surah') {
        const surah = fihrisInstance.surah(item.n);
        setQuranTab('surah', { sync: false });
        const surahSel = document.getElementById('pickerSurahSelect');
        const fromInput = document.getElementById('pickerFromAyah');
        const toInput = document.getElementById('pickerToAyah');
        if (surahSel) surahSel.value = String(item.n);
        if (fromInput) fromInput.value = '1';
        if (toInput && surah) toInput.value = String(Math.min(10, surah.ayahs));
        updateQuranPreview();
        focusTarget = fromInput;
    } else if (item.kind === 'page') {
        setQuranTab('page', { sync: false });
        const fromInput = document.getElementById('pickerFromPage');
        const toInput = document.getElementById('pickerToPage');
        if (fromInput) fromInput.value = String(item.n);
        if (toInput) toInput.value = String(item.n);
        updateQuranPreview();
        focusTarget = toInput;
    } else if (item.kind === 'juz') {
        setQuranTab('juz', { sync: false });
        const juzSel = document.getElementById('pickerJuzSelect');
        if (juzSel) juzSel.value = String(item.n);
        populateRubSelect(item.n);
        const rubSel = document.getElementById('pickerRubSelect');
        if (rubSel) rubSel.value = 'full';
        updateQuranPreview();
        focusTarget = document.getElementById('pickerInsertBtn');
    } else if (item.kind === 'hizb') {
        const hizb = fihrisInstance.hizb(item.n);
        if (hizb) {
            setQuranTab('juz', { sync: false });
            const juzSel = document.getElementById('pickerJuzSelect');
            if (juzSel) juzSel.value = String(hizb.juz);
            populateRubSelect(hizb.juz);
            const rubSel = document.getElementById('pickerRubSelect');
            if (rubSel) rubSel.value = `hizb_${hizb.n}`;
            updateQuranPreview();
            focusTarget = document.getElementById('pickerInsertBtn');
        }
    } else if (item.kind === 'rub') {
        const rub = fihrisInstance.rub(item.n);
        if (rub) {
            setQuranTab('juz', { sync: false });
            const juzSel = document.getElementById('pickerJuzSelect');
            if (juzSel) juzSel.value = String(rub.juz);
            populateRubSelect(rub.juz);
            const rubSel = document.getElementById('pickerRubSelect');
            if (rubSel) rubSel.value = `rub_${rub.n}`;
            updateQuranPreview();
            focusTarget = document.getElementById('pickerInsertBtn');
        }
    }

    announceSearchStatus(`اختير ${chosenTitle}`);
    if (focusTarget) {
        focusTarget.focus();
        if (typeof focusTarget.select === 'function') focusTarget.select();
    }
}

function insertQuranSelection() {
    const text = updateQuranPreview();
    if (!text || !activePicker.studentId || !activePicker.fieldKey) {
        closeQuranPicker();
        return;
    }

    const s = students.find((x) => x.id === activePicker.studentId);
    if (s) {
        const existing = (s[activePicker.fieldKey] || '').trim();
        s[activePicker.fieldKey] = existing ? `${existing}\n${text}` : text;
        saveState();
        render();
        showToast(`تم إدراج: ${text}`);
    }
    closeQuranPicker();
    // render() rebuilt the card, so the button that opened the picker is gone: focus goes to the field filled.
    document.querySelector(`.student-card[data-id="${activePicker.studentId}"] [data-field="${activePicker.fieldKey}"]`)?.focus();
}

// Preload mushaf data quietly after startup so opening the picker is instant.
if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        if (typeof Fihris !== 'undefined') ensureFihrisLoaded().catch(() => {});
    });
}
