/**
 * منتقي المصحف الشريف المحلي دون اتصال — مبني على طبقتَي البيانات والمنطق من fihris.
 */
const FIHRIS_DATA_URL = './data/mushaf-hafs-madani-604.json';
const MAX_SEARCH_RESULTS = 6;
const OPENING_WORDS_COUNT = 4;
const PREVIEW_ANNOUNCE_DELAY_MS = 700;
const UTHMANI_WAQF_MARKS = /[\u06D6-\u06ED]/g;
const PICKER_TABS = ['surah', 'page', 'juz'];

let fihrisIndex = null;
let fihrisLoadPromise = null;
let pickerInitialized = false;
let activePicker = {
    studentId: null,
    fieldKey: null,
    activeTab: 'surah',
    opener: null,
    matches: [],
    limitMessage: '',
    announceTimer: null
};

const byId = (id) => document.getElementById(id);

function formatAyahCount(count) {
    if (count === 1) return 'آية واحدة';
    if (count === 2) return 'آيتان';
    return count <= 10 ? `${count} آيات` : `${count} آية`;
}

/** Strips Uthmani waqf marks and ornate parentheses so PDF (Readex Pro) and NVDA stay clean. */
function cleanQuranDisplay(rawText) {
    return Fihris.toLatin(rawText)
        .replace(UTHMANI_WAQF_MARKS, '')
        .replace(/\s*﴿\s*/g, ': ')
        .replace(/\s*﴾/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function formatCleanOpening(division) {
    return cleanQuranDisplay(fihrisIndex.opening(division, OPENING_WORDS_COUNT));
}

function formatQuarterLabel(rub) {
    return `${fihrisIndex.quarterName(rub)} ${rub.hizb}`;
}

function parseAyahKey(ayahKey) {
    const [surahNum, ayahNum] = String(ayahKey).split(':').map(Number);
    return { surahNum, ayahNum };
}

function formatLimitMessage(input) {
    if (input.id.endsWith('Page')) return `آخر صفحة في المصحف ${fihrisIndex.last}`;
    const surah = getSelectedSurah();
    return `سورة ${surah.name} ${formatAyahCount(surah.ayahs)} فقط`;
}

/** Clamps a numeric input inside [min, max] while accepting Arabic-Indic and Western digits. */
function clampInputValue(input, min, max, fallback) {
    const normalized = Fihris.toLatin(input.value).replace(/[^0-9]/g, '');
    let parsed = parseInt(normalized, 10);
    if (Number.isNaN(parsed)) parsed = fallback;
    if (parsed > max) activePicker.limitMessage = formatLimitMessage(input);
    parsed = Math.min(Math.max(parsed, min), max);
    if (input.value.trim() !== '' && String(parsed) !== normalized) {
        input.value = String(parsed);
    }
    return parsed;
}

function readOrderedRange(fromId, toId, min, max, fallbackEnd) {
    const first = clampInputValue(byId(fromId), min, max, min);
    const second = clampInputValue(byId(toId), min, max, fallbackEnd ?? first);
    return { start: Math.min(first, second), end: Math.max(first, second) };
}

function ensureFihrisLoaded() {
    if (fihrisIndex) return Promise.resolve(fihrisIndex);
    if (fihrisLoadPromise) return fihrisLoadPromise;

    fihrisLoadPromise = fetch(FIHRIS_DATA_URL)
        .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then((mushafJson) => {
            fihrisIndex = Fihris.create(mushafJson);
            return fihrisIndex;
        })
        .catch((err) => {
            fihrisLoadPromise = null;
            throw err;
        });

    return fihrisLoadPromise;
}

function setPickerError(message) {
    const errorBanner = byId('pickerLoadError');
    errorBanner.textContent = message;
    errorBanner.hidden = !message;
    byId('pickerInsertBtn').disabled = Boolean(message);
}

function initQuranPickerOnce() {
    if (pickerInitialized) return;

    byId('pickerSurahSelect').innerHTML = fihrisIndex.data.surahs
        .map((surah) => `<option value="${surah.n}">${surah.n}. سورة ${surah.name} (${formatAyahCount(surah.ayahs)})</option>`)
        .join('');

    byId('pickerJuzSelect').innerHTML = fihrisIndex.data.juz
        .map((juz) => `<option value="${juz.n}">الجزء ${juz.n} (ص ${juz.page})</option>`)
        .join('');

    pickerInitialized = true;
    onSurahChange();
    onJuzChange();
}

async function openQuranPicker(studentId, fieldKey) {
    activePicker.studentId = studentId;
    activePicker.fieldKey = fieldKey;
    activePicker.opener = document.activeElement;

    byId('quranModal').style.display = 'flex';
    clearPickerSearch();
    setPickerError('');
    byId('pickerSearchInput').focus();

    try {
        await ensureFihrisLoaded();
        initQuranPickerOnce();
        activateQuranTab(activePicker.activeTab || 'surah');
        cancelPreviewAnnouncement();
    } catch (err) {
        console.error('Failed to load fihris data:', err);
        setPickerError('تعذّر تحميل بيانات المصحف. افتح التطبيق عبر الخادم أو أعد المحاولة.');
    }
}

function closeQuranPicker() {
    const modal = byId('quranModal');
    if (modal.style.display === 'none') return;
    clearPickerSearch();
    cancelPreviewAnnouncement();
    modal.style.display = 'none';
    if (activePicker.opener?.isConnected) activePicker.opener.focus();
}

function getSelectedSurah() {
    const surahNum = parseInt(byId('pickerSurahSelect').value || '1', 10);
    return fihrisIndex.surah(surahNum) || fihrisIndex.surah(1);
}

function getSelectedJuzDivision() {
    const juzNum = parseInt(byId('pickerJuzSelect').value || '1', 10);
    const divisionKey = byId('pickerRubSelect').value || 'full';
    if (divisionKey.startsWith('hizb_')) return fihrisIndex.hizb(parseInt(divisionKey.slice(5), 10));
    if (divisionKey.startsWith('rub_')) return fihrisIndex.rub(parseInt(divisionKey.slice(4), 10));
    return fihrisIndex.juz(juzNum);
}

function readCurrentTabReference() {
    if (activePicker.activeTab === 'surah') {
        const surah = getSelectedSurah();
        const range = readOrderedRange('pickerFromAyah', 'pickerToAyah', 1, surah.ayahs, surah.ayahs);
        return {
            page: fihrisIndex.pageOf(`${surah.n}:${range.start}`),
            endPage: fihrisIndex.pageOf(`${surah.n}:${range.end}`),
            ayahKey: `${surah.n}:${range.start}`
        };
    }
    if (activePicker.activeTab === 'page') {
        const range = readOrderedRange('pickerFromPage', 'pickerToPage', fihrisIndex.first, fihrisIndex.last);
        return { page: range.start, endPage: range.end, ayahKey: fihrisIndex.where(range.start).first };
    }
    const division = getSelectedJuzDivision();
    return { page: division.page, endPage: division.page, ayahKey: division.ayah };
}

function syncSurahFromReference(pageSyncRef, startLocation) {
    const startAyah = parseAyahKey(pageSyncRef.ayahKey || startLocation.first);
    const surah = fihrisIndex.surah(startAyah.surahNum) || startLocation.surahs[0];
    const endLocation = fihrisIndex.where(Math.max(pageSyncRef.page, pageSyncRef.endPage)) || startLocation;
    const endAyah = parseAyahKey(endLocation.last);
    const toAyah = endAyah.surahNum === surah.n ? endAyah.ayahNum : surah.ayahs;

    byId('pickerSurahSelect').value = String(surah.n);
    byId('pickerFromAyah').value = String(startAyah.ayahNum);
    byId('pickerToAyah').value = String(Math.max(startAyah.ayahNum, toAyah));
}

function syncTargetTab(targetTab, pageSyncRef) {
    const startLocation = fihrisIndex.where(pageSyncRef.page);
    if (!startLocation) return;

    if (targetTab === 'page') {
        byId('pickerFromPage').value = String(pageSyncRef.page);
        byId('pickerToPage').value = String(Math.max(pageSyncRef.page, pageSyncRef.endPage));
    } else if (targetTab === 'surah') {
        syncSurahFromReference(pageSyncRef, startLocation);
    } else if (targetTab === 'juz') {
        selectJuzDivision(startLocation.juz, `rub_${startLocation.rub.n}`);
    }
}

function activateQuranTab(tab) {
    activePicker.activeTab = tab;
    PICKER_TABS.forEach((tabId) => {
        const suffix = tabId.charAt(0).toUpperCase() + tabId.slice(1);
        const tabBtn = byId(`tab${suffix}Btn`);
        tabBtn.classList.toggle('active', tabId === tab);
        tabBtn.setAttribute('aria-selected', tabId === tab ? 'true' : 'false');
        byId(`tab${suffix}Content`).style.display = tabId === tab ? 'block' : 'none';
    });
    updateQuranPreview();
}

function setQuranTab(tab) {
    if (fihrisIndex && activePicker.activeTab !== tab) {
        syncTargetTab(tab, readCurrentTabReference());
    }
    activateQuranTab(tab);
}

function onSurahChange() {
    if (!fihrisIndex) return;
    const surah = getSelectedSurah();
    const fromVal = clampInputValue(byId('pickerFromAyah'), 1, surah.ayahs, 1);
    const toInput = byId('pickerToAyah');
    const toVal = parseInt(Fihris.toLatin(toInput.value).replace(/[^0-9]/g, ''), 10);
    if (Number.isNaN(toVal) || toVal > surah.ayahs || toVal < fromVal) {
        toInput.value = String(Math.min(Math.max(fromVal, 10), surah.ayahs));
    }
    updateQuranPreview();
}

function setSurahRange(rangeType) {
    if (!fihrisIndex) return;
    const ayahs = getSelectedSurah().ayahs;
    const mid = Math.floor(ayahs / 2);
    const presets = {
        full: [1, ayahs],
        firstHalf: [1, Math.max(1, mid)],
        secondHalf: [Math.min(ayahs, mid + 1), ayahs],
        first10: [1, Math.min(10, ayahs)]
    };
    const [fromAyah, toAyah] = presets[rangeType] || [1, ayahs];
    byId('pickerFromAyah').value = String(fromAyah);
    byId('pickerToAyah').value = String(toAyah);
    updateQuranPreview();
}

function setPageRange(pageCount) {
    if (!fihrisIndex) return;
    const fromPage = clampInputValue(byId('pickerFromPage'), fihrisIndex.first, fihrisIndex.last, fihrisIndex.first);
    byId('pickerToPage').value = String(Math.min(fihrisIndex.last, fromPage + pageCount - 1));
    updateQuranPreview();
}

function populateRubSelect(juzNum) {
    const ahzab = fihrisIndex.data.hizb.filter((hizb) => hizb.juz === juzNum);
    const options = [`<option value="full">كامل الجزء ${juzNum}</option>`];
    ahzab.forEach((hizb) => options.push(`<option value="hizb_${hizb.n}">الحزب ${hizb.n} كاملاً (ص ${hizb.page})</option>`));
    ahzab.forEach((hizb) => {
        fihrisIndex.quarters(hizb.n).forEach((rub) => {
            options.push(`<option value="rub_${rub.n}">${formatQuarterLabel(rub)}: ${formatCleanOpening(rub)}</option>`);
        });
    });
    byId('pickerRubSelect').innerHTML = options.join('');
}

function selectJuzDivision(juzNum, divisionKey) {
    byId('pickerJuzSelect').value = String(juzNum);
    populateRubSelect(juzNum);
    byId('pickerRubSelect').value = divisionKey;
}

function onJuzChange() {
    if (!fihrisIndex) return;
    populateRubSelect(parseInt(byId('pickerJuzSelect').value || '1', 10));
    updateQuranPreview();
}

function collectSurahsInPages(fromPage, toPage) {
    const seen = new Set();
    const surahsInRange = [];
    for (let pageNum = fromPage; pageNum <= toPage; pageNum++) {
        fihrisIndex.where(pageNum).surahs.forEach((surah) => {
            if (!seen.has(surah.n)) {
                seen.add(surah.n);
                surahsInRange.push(surah);
            }
        });
    }
    return surahsInRange;
}

/** Cases: 1 surah -> "سورة X"; 2-3 surahs -> comma list; 4+ surahs -> "first - last" to keep report lines brief. */
function formatSurahListLabel(surahsInRange) {
    if (surahsInRange.length === 1) return `سورة ${surahsInRange[0].name}`;
    if (surahsInRange.length <= 3) return surahsInRange.map((surah) => surah.name).join('، ');
    return `${surahsInRange[0].name} - ${surahsInRange[surahsInRange.length - 1].name}`;
}

function formatPageAyahHint(fromPage, toPage, surahsInRange) {
    const startAyah = parseAyahKey(fihrisIndex.where(fromPage).first);
    const endAyah = parseAyahKey(fihrisIndex.where(toPage).last);
    const startName = fihrisIndex.surah(startAyah.surahNum).name;
    const endName = fihrisIndex.surah(endAyah.surahNum).name;
    const ayahSummary = startAyah.surahNum === endAyah.surahNum
        ? `سورة ${startName}: الآيات ${startAyah.ayahNum} – ${endAyah.ayahNum}`
        : `من ${startName} (${startAyah.ayahNum}) إلى ${endName} (${endAyah.ayahNum})`;

    return surahsInRange.length > 1 && surahsInRange.length <= 3
        ? `${surahsInRange.map((surah) => surah.name).join('، ')} — ${ayahSummary}`
        : ayahSummary;
}

function buildSurahPreview() {
    const surah = getSelectedSurah();
    const { start, end } = readOrderedRange('pickerFromAyah', 'pickerToAyah', 1, surah.ayahs, surah.ayahs);
    const startPage = fihrisIndex.pageOf(`${surah.n}:${start}`);
    const endPage = fihrisIndex.pageOf(`${surah.n}:${end}`);
    return {
        previewText: start === 1 && end === surah.ayahs
            ? `سورة ${surah.name} كاملة`
            : `سورة ${surah.name} من (${start}:${end})`,
        hintId: 'surahPageInfo',
        hintText: startPage === endPage
            ? `الموضع في المصحف: صفحة ${startPage}`
            : `الموضع في المصحف: من صفحة ${startPage} إلى صفحة ${endPage}`
    };
}

function buildPagePreview() {
    const { start, end } = readOrderedRange('pickerFromPage', 'pickerToPage', fihrisIndex.first, fihrisIndex.last);
    const surahsInRange = collectSurahsInPages(start, end);
    const surahLabel = formatSurahListLabel(surahsInRange);
    return {
        previewText: start === end
            ? `الصفحة ${start} (${surahLabel})`
            : `من صفحة ${start} إلى صفحة ${end} (${surahLabel})`,
        hintId: 'pageSurahInfo',
        hintText: formatPageAyahHint(start, end, surahsInRange)
    };
}

function buildJuzPreview() {
    const juzNum = parseInt(byId('pickerJuzSelect').value || '1', 10);
    const divisionKey = byId('pickerRubSelect').value || 'full';
    const division = getSelectedJuzDivision();

    let previewText = `الجزء ${juzNum} كاملاً`;
    if (divisionKey.startsWith('hizb_')) previewText = `الجزء ${juzNum} - الحزب ${division.n}`;
    else if (divisionKey.startsWith('rub_')) previewText = `الجزء ${juzNum} - ${formatQuarterLabel(division)} (${formatCleanOpening(division)})`;

    return {
        previewText,
        hintId: 'juzPageInfo',
        hintText: `يبدأ في صفحة ${division.page} — ${formatCleanOpening(division)}`
    };
}

function buildCurrentPreview() {
    if (activePicker.activeTab === 'page') return buildPagePreview();
    if (activePicker.activeTab === 'juz') return buildJuzPreview();
    return buildSurahPreview();
}

function updateQuranPreview() {
    if (!fihrisIndex) return;
    const { previewText, hintId, hintText } = buildCurrentPreview();
    byId(hintId).textContent = hintText;
    byId('quranPreviewText').textContent = previewText;
    schedulePreviewAnnouncement();
}

function spokenPreview() {
    return byId('quranPreviewText').textContent.replace(/\((\d+):(\d+)\)/, '$1 إلى $2');
}

// Waits for a pause in typing, so the result is spoken once and not at every digit.
function schedulePreviewAnnouncement() {
    clearTimeout(activePicker.announceTimer);
    activePicker.announceTimer = setTimeout(() => {
        const message = [activePicker.limitMessage, spokenPreview()].filter(Boolean).join('. ');
        activePicker.limitMessage = '';
        announce('pickerPreviewStatus', message);
    }, PREVIEW_ANNOUNCE_DELAY_MS);
}

function cancelPreviewAnnouncement() {
    clearTimeout(activePicker.announceTimer);
    activePicker.limitMessage = '';
    byId('pickerPreviewStatus').textContent = '';
}

function announceSearchStatus(message) {
    byId('pickerSearchStatus').textContent = message;
}

function resetSearchResults() {
    const resultsList = byId('pickerSearchResults');
    resultsList.innerHTML = '';
    resultsList.hidden = true;
    activePicker.matches = [];
    announceSearchStatus('');
}

function clearPickerSearch() {
    byId('pickerSearchInput').value = '';
    resetSearchResults();
}

function formatSearchCount(matchCount) {
    if (matchCount === 0) return 'لا نتائج مطابقة';
    if (matchCount === 1) return 'نتيجة واحدة، اضغط Enter للاختيار';
    if (matchCount === 2) return 'نتيجتان، اضغط Enter لاختيار الأولى';
    return `${matchCount} نتائج، اضغط Enter لاختيار الأولى`;
}

function buildSearchMatchItem(searchMatch, matchIndex) {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'picker-search-item';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'picker-search-item-title';
    titleSpan.textContent = cleanQuranDisplay(searchMatch.title);

    const subSpan = document.createElement('span');
    subSpan.className = 'picker-search-item-sub';
    subSpan.textContent = cleanQuranDisplay(searchMatch.sub);

    button.append(titleSpan, subSpan);
    button.addEventListener('click', () => applySearchMatch(matchIndex));
    button.addEventListener('keydown', (event) => onSearchResultKeydown(event, matchIndex));
    row.append(button);
    return row;
}

function onPickerSearchInput() {
    if (!fihrisIndex) return;
    const query = byId('pickerSearchInput').value.trim();
    const resultsList = byId('pickerSearchResults');

    if (!query) {
        resetSearchResults();
        return;
    }

    const matches = fihrisIndex.places(query).slice(0, MAX_SEARCH_RESULTS);
    activePicker.matches = matches;
    resultsList.replaceChildren(...matches.map(buildSearchMatchItem));
    resultsList.hidden = matches.length === 0;
    announceSearchStatus(formatSearchCount(matches.length));
}

function onPickerSearchKeydown(event) {
    if (event.key === 'Enter' && activePicker.matches.length) {
        event.preventDefault();
        applySearchMatch(0);
    } else if (event.key === 'ArrowDown' && activePicker.matches.length) {
        event.preventDefault();
        document.querySelector('#pickerSearchResults .picker-search-item')?.focus();
    } else if (event.key === 'Escape' && event.currentTarget.value.trim()) {
        event.preventDefault();
        event.stopPropagation();
        clearPickerSearch();
    }
}

function onSearchResultKeydown(event, matchIndex) {
    const buttons = document.querySelectorAll('#pickerSearchResults .picker-search-item');
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        buttons[Math.min(matchIndex + 1, buttons.length - 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (matchIndex === 0) byId('pickerSearchInput').focus();
        else buttons[matchIndex - 1]?.focus();
    } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        clearPickerSearch();
        byId('pickerSearchInput').focus();
    }
}

function resolveSearchTarget(searchMatch) {
    if (searchMatch.kind === 'surah') {
        const surah = fihrisIndex.surah(searchMatch.n);
        byId('pickerSurahSelect').value = String(surah.n);
        byId('pickerFromAyah').value = '1';
        byId('pickerToAyah').value = String(Math.min(10, surah.ayahs));
        return { tab: 'surah', focusTarget: byId('pickerFromAyah') };
    }
    if (searchMatch.kind === 'page') {
        byId('pickerFromPage').value = String(searchMatch.n);
        byId('pickerToPage').value = String(searchMatch.n);
        return { tab: 'page', focusTarget: byId('pickerToPage') };
    }
    const juzNum = searchMatch.kind === 'juz'
        ? searchMatch.n
        : fihrisIndex[searchMatch.kind](searchMatch.n).juz;
    const divisionKey = searchMatch.kind === 'juz' ? 'full' : `${searchMatch.kind}_${searchMatch.n}`;
    selectJuzDivision(juzNum, divisionKey);
    return { tab: 'juz', focusTarget: byId('pickerInsertBtn') };
}

function applySearchMatch(matchIndex) {
    const searchMatch = activePicker.matches[matchIndex];
    if (!searchMatch) return;

    clearPickerSearch();

    const { tab, focusTarget } = resolveSearchTarget(searchMatch);
    activateQuranTab(tab);
    cancelPreviewAnnouncement();
    announceSearchStatus(`اختير ${spokenPreview()}`);
    focusTarget.focus();
    if (typeof focusTarget.select === 'function') focusTarget.select();
}

function insertQuranSelection() {
    if (!fihrisIndex || !activePicker.studentId || !activePicker.fieldKey) {
        closeQuranPicker();
        return;
    }

    const { previewText } = buildCurrentPreview();
    const student = students.find((candidate) => candidate.id === activePicker.studentId);
    if (student && previewText) {
        const existing = (student[activePicker.fieldKey] || '').trim();
        student[activePicker.fieldKey] = existing ? `${existing}\n${previewText}` : previewText;
        saveState();
        render();
        showToast(`تم إدراج: ${previewText}`);
    }
    closeQuranPicker();
    // render() rebuilt the card, so the opener button is detached: focus moves to the filled field.
    document.querySelector(`.student-card[data-id="${activePicker.studentId}"] [data-field="${activePicker.fieldKey}"]`)?.focus();
}

document.addEventListener('DOMContentLoaded', () => {
    ensureFihrisLoaded().catch((err) => console.warn('Fihris preload failed:', err));
});
