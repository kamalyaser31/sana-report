/**
 * دوال واجهة المستخدم العامة والتنبيهات (UI Utilities)
 */
function escapeHtml(s) {
    return s ? String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') : '';
}

// يُفرَّغ العنصر ثم يُملأ، فتُنطق الرسالة وإن تكررت بنصها.
function announce(regionId, message) {
    const region = document.getElementById(regionId);
    if (!region) return;
    region.textContent = '';
    clearTimeout(region._timer);
    region._timer = setTimeout(() => { region.textContent = message; }, 50);
}

function showToast(msg) {
    let toast = document.getElementById('toastMsg');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toastMsg';
        toast.className = 'toast-msg';
        // قارئ الشاشة يسمعها من #toastLive؛ فالرسالة المرئية تُخفى ثم تظهر، وقد لا تُنطق.
        toast.setAttribute('aria-hidden', 'true');
        document.body.appendChild(toast);
    }
    toast.textContent = msg;
    announce('toastLive', msg);
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 1600);
}
