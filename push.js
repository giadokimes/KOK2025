// ============================================================
// push.js — Ειδοποιήσεις νομοθεσίας + Διάγνωση (v4)
// Αποθηκεύει το VAPID κλειδί κατά την εγγραφή, ώστε ο έλεγχος
// ταύτισης να δουλεύει και στον Firefox που δεν εκθέτει options.
// ============================================================

const PUSH_WORKER_URL = 'https://kok-push.sinoriakos.workers.dev'.replace(/\/+$/, '');
const PUSH_FLAG = 'kok_push_enabled';
const PUSH_KEY = 'kok_push_key';

function pushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
function urlB64ToUint8(base64) {
    const pad = '='.repeat((4 - base64.length % 4) % 4);
    const b64 = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}
function pdB64u(bytes) {
    let s = '';
    const a = new Uint8Array(bytes);
    for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function pdEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
}
async function getPushSubscription() {
    if (!pushSupported()) return null;
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
}
async function pushPost(path, body) {
    const res = await fetch(PUSH_WORKER_URL + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error('push worker ' + res.status);
    return res.json();
}
async function fetchVapidKey() {
    const r = await fetch(PUSH_WORKER_URL + '/vapidPublicKey', { cache: 'no-cache' });
    if (!r.ok) throw new Error('vapid key ' + r.status);
    const j = await r.json();
    if (!j.publicKey) throw new Error('Ο Worker δεν γύρισε publicKey');
    return j.publicKey;
}

async function enablePush() {
    if (!pushSupported()) {
        showToast('Ο browser δεν υποστηρίζει ειδοποιήσεις. Σε iPhone χρειάζεται εγκατάσταση στην αρχική οθόνη.');
        return;
    }
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    if (perm !== 'granted') { showToast('Δεν δόθηκε άδεια για ειδοποιήσεις.'); return; }

    const reg = await navigator.serviceWorker.ready;
    const publicKey = await fetchVapidKey();
    let sub = await reg.pushManager.getSubscription();

    // Αν δεν έχουμε αποθηκευμένο κλειδί, δεν μπορούμε να ξέρουμε με ποιο
    // έγινε η υπάρχουσα εγγραφή — την ανανεώνουμε για σιγουριά.
    let stored = null;
    try { stored = localStorage.getItem(PUSH_KEY); } catch (e) {}
    if (sub && stored !== publicKey) {
        try { await pushPost('/unsubscribe', { endpoint: sub.endpoint }); } catch (e) {}
        try { await sub.unsubscribe(); } catch (e) {}
        sub = null;
    }
    if (!sub) {
        sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlB64ToUint8(publicKey)
        });
    }
    await pushPost('/subscribe', sub.toJSON());
    try {
        localStorage.setItem(PUSH_FLAG, '1');
        localStorage.setItem(PUSH_KEY, publicKey);
    } catch (e) {}
    updatePushUI();
    showToast('Οι ειδοποιήσεις νομοθεσίας ενεργοποιήθηκαν.');
}

async function disablePush() {
    const sub = await getPushSubscription();
    if (sub) {
        try { await pushPost('/unsubscribe', { endpoint: sub.endpoint }); } catch (e) {}
        try { await sub.unsubscribe(); } catch (e) {}
    }
    try {
        localStorage.removeItem(PUSH_FLAG);
        localStorage.removeItem(PUSH_KEY);
    } catch (e) {}
    updatePushUI();
    showToast('Οι ειδοποιήσεις απενεργοποιήθηκαν.');
}

async function togglePush() {
    try {
        if (localStorage.getItem(PUSH_FLAG) === '1') await disablePush();
        else await enablePush();
    } catch (e) {
        console.error('push error', e);
        showToast('Σφάλμα: ' + (e && e.message ? e.message : String(e)));
    }
}

function updatePushUI() {
    const btn = document.getElementById('pushToggleBtn');
    const label = document.getElementById('pushToggleLabel');
    if (!btn || !label) return;
    const on = localStorage.getItem(PUSH_FLAG) === '1';
    label.textContent = on ? 'Ειδοποιήσεις νομοθεσίας: Ενεργές' : 'Ειδοποιήσεις νομοθεσίας: Ανενεργές';
    btn.classList.toggle('active', on);
}

async function syncPush() {
    if (localStorage.getItem(PUSH_FLAG) !== '1') return;
    const sub = await getPushSubscription();
    if (sub) { try { await pushPost('/subscribe', sub.toJSON()); } catch (e) {} }
}

// ============================================================
// ΔΙΑΓΝΩΣΗ
// ============================================================
let pdEls = null, pdReport = null, pdBusy = false;

function pdBrowser() {
    const ua = navigator.userAgent || '';
    if (/Firefox|FxiOS/i.test(ua)) return 'firefox';
    if (/EdgA|Edg\//i.test(ua)) return 'edge';
    if (/Chrome|CriOS/i.test(ua)) return 'chrome';
    if (/Safari/i.test(ua)) return 'safari';
    return 'other';
}
function pdStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

async function pdRunChecks() {
    const items = [];
    const info = { browser: pdBrowser(), standalone: pdStandalone() };
    function add(level, title, detail, fix) {
        items.push({ level: level, title: title, detail: detail || '', fix: fix || null });
    }

    const hasSW = 'serviceWorker' in navigator;
    const hasPush = 'PushManager' in window;
    const hasNotif = 'Notification' in window;
    if (!hasSW || !hasPush || !hasNotif) {
        add('error', 'Ο browser δεν υποστηρίζει ειδοποιήσεις',
            'Λείπει: ' + [!hasSW ? 'ServiceWorker' : null, !hasPush ? 'PushManager' : null, !hasNotif ? 'Notification' : null].filter(Boolean).join(', '));
    } else add('ok', 'Υποστήριξη browser', 'ServiceWorker, PushManager και Notification διαθέσιμα.');

    if (!window.isSecureContext) add('error', 'Μη ασφαλές περιβάλλον', 'Οι ειδοποιήσεις απαιτούν HTTPS.');
    else add('ok', 'HTTPS', 'Ασφαλές περιβάλλον.');

    const perm = hasNotif ? Notification.permission : 'unsupported';
    info.permission = perm;
    if (perm === 'granted') add('ok', 'Άδεια ειδοποιήσεων', 'Χορηγήθηκε.');
    else if (perm === 'denied') add('error', 'Η άδεια απορρίφθηκε', 'Ο browser έχει μπλοκάρει τις ειδοποιήσεις για αυτή την ιστοσελίδα.', 'permission');
    else add('warn', 'Δεν έχει δοθεί άδεια', 'Πάτα «Νέα συνδρομή» για να ζητηθεί άδεια.', 'resub');

    let reg = null;
    try { reg = hasSW ? await navigator.serviceWorker.getRegistration() : null; } catch (e) {}
    info.swState = reg ? (reg.active ? 'active' : (reg.installing ? 'installing' : (reg.waiting ? 'waiting' : 'none'))) : 'none';
    if (!reg) add('error', 'Δεν υπάρχει Service Worker', 'Χωρίς αυτόν δεν παραλαμβάνεται καμία ειδοποίηση.', 'refresh');
    else if (!reg.active) add('warn', 'Ο Service Worker δεν είναι ενεργός', 'Κατάσταση: ' + info.swState + '.', 'refresh');
    else add('ok', 'Service Worker ενεργός', reg.scope);

    let src = null, srcVersion = null, hasPushListener = false;
    try { const r = await fetch('sw.js', { cache: 'no-cache' }); if (r.ok) src = await r.text(); } catch (e) {}
    if (src) {
        hasPushListener = /addEventListener\(\s*['"]push['"]/.test(src);
        const m = src.match(/CACHE_VERSION\s*=\s*['"]([^'"]+)['"]/);
        srcVersion = m ? m[1] : null;
        info.srcVersion = srcVersion;
        info.hasPushListener = hasPushListener;
        if (!hasPushListener) add('error', 'Το sw.js δεν έχει push listener', 'Το μήνυμα φτάνει αλλά δεν το χειρίζεται κανείς.', 'refresh');
        else add('ok', 'Το sw.js χειρίζεται push', 'Βρέθηκε push listener' + (srcVersion ? ' · έκδοση ' + srcVersion : '') + '.');
    } else add('warn', 'Δεν διαβάστηκε το sw.js', 'Δεν ήταν δυνατή η ανάγνωση για έλεγχο.');

    let cacheKeys = [];
    try { cacheKeys = await caches.keys(); } catch (e) {}
    info.caches = cacheKeys.filter(function (k) { return k.indexOf('kok-') === 0; });
    if (srcVersion) {
        const installed = cacheKeys.indexOf(srcVersion) >= 0;
        info.cacheInstalled = installed;
        if (!installed) add('error', 'Ο νέος Service Worker ΔΕΝ έχει εγκατασταθεί',
            'Το sw.js δηλώνει ' + srcVersion + ' αλλά δεν υπάρχει τέτοια cache. Διαθέσιμες: ' + (info.caches.join(', ') || 'καμία') + '.', 'refresh');
        else add('ok', 'Τρέχουσα έκδοση εγκατεστημένη', srcVersion);
    }

    let sub = null;
    try { sub = reg ? await reg.pushManager.getSubscription() : null; } catch (e) {}
    info.hasSub = !!sub;
    if (!sub) {
        add('warn', 'Δεν υπάρχει συνδρομή στη συσκευή', 'Ενεργοποίησε τις ειδοποιήσεις από το μενού.', 'resub');
    } else {
        let host = '';
        try { host = new URL(sub.endpoint).origin; } catch (e) {}
        info.endpointHost = host;
        add('ok', 'Συνδρομή υπάρχει', host || sub.endpoint.slice(0, 60));

        let localKey = null, keySource = 'browser';
        try { if (sub.options && sub.options.applicationServerKey) localKey = pdB64u(sub.options.applicationServerKey); } catch (e) {}
        if (!localKey) {
            try { localKey = localStorage.getItem(PUSH_KEY); keySource = 'stored'; } catch (e) {}
        }
        info.keySource = localKey ? keySource : null;
        info.localKey = localKey ? localKey.slice(0, 16) + '…' : null;

        let remoteKey = null;
        try { remoteKey = await fetchVapidKey(); } catch (e) {}
        info.remoteKey = remoteKey ? remoteKey.slice(0, 16) + '…' : null;

        if (!localKey) {
            add('warn', 'Άγνωστο το κλειδί της συνδρομής',
                'Ο Firefox δεν εκθέτει το applicationServerKey και δεν υπάρχει αποθηκευμένο κλειδί από την εγγραφή. Πάτα «Νέα συνδρομή» — θα γραφτεί με το τρέχον κλειδί και θα αποθηκευτεί, ώστε ο έλεγχος να είναι οριστικός.', 'resub');
        } else if (!remoteKey) {
            add('warn', 'Δεν διαβάστηκε το VAPID του Worker', 'Έλεγξε τη σύνδεση ή ότι ο Worker είναι deployed.');
        } else if (localKey !== remoteKey) {
            add('error', 'Το κλειδί της συνδρομής ΔΕΝ ταιριάζει με του Worker',
                'Ο server δέχεται το μήνυμα (201) αλλά ο browser δεν μπορεί να το αποκρυπτογραφήσει και το πετάει σιωπηλά. Πάτα «Νέα συνδρομή».', 'resub');
        } else {
            add('ok', 'Το VAPID κλειδί ταυτίζεται',
                keySource === 'stored' ? 'Επαληθεύτηκε από το κλειδί που αποθηκεύτηκε κατά την εγγραφή.' : 'Επαληθεύτηκε από τον browser.');
        }
    }

    let flag = '';
    try { flag = localStorage.getItem(PUSH_FLAG) || ''; } catch (e) {}
    info.flag = flag;
    if (sub && flag !== '1') add('warn', 'Ασυμφωνία τοπικής ρύθμισης', 'Υπάρχει συνδρομή αλλά η εφαρμογή νομίζει ότι είναι ανενεργές.', 'resub');

    if (!info.standalone) {
        add('warn', 'Δεν είναι εγκατεστημένη εφαρμογή',
            'Τρέχει σε καρτέla browser. Στον Firefox Android η παράδοση στο παρασκήνιο είναι αισθητά πιο αξιόπιστη όταν η εφαρμογή είναι εγκατεστημένη στην αρχική οθόνη.', 'install');
    } else {
        add('ok', 'Εγκατεστημένη εφαρμογή', 'Τρέχει σε standalone παράθυρο.');
    }

    if (info.browser === 'firefox') {
        add('info', 'Firefox Android — παράδοση στο παρασκήνιο',
            'Ο Firefox παραλαμβάνει WebPush μόνο όταν η διεργασία του είναι ζωντανή. Με κλειστό browser ή περιορισμό μπαταρίας το μήνυμα μένει στον server έως 24 ώρες. Δοκίμασε με τον Firefox ανοιχτό στο προσκήνιο.');
    } else if (info.browser === 'chrome' || info.browser === 'edge') {
        add('info', 'Chromium — παράδοση μέσω FCM', 'Χωρίς Play Services ή με περιορισμό μπαταρίας μπορεί να καθυστερεί.');
    }

    const errors = items.filter(function (i) { return i.level === 'error'; }).length;
    const warns = items.filter(function (i) { return i.level === 'warn'; }).length;
    let verdict;
    if (errors) verdict = { tone: 'bad', text: 'Βρέθηκαν ' + errors + ' πρόβλημα/προβλήματα που εμποδίζουν την εμφάνιση. Διόρθωσέ τα με τα κουμπιά.' };
    else if (!sub) verdict = { tone: 'warn', text: 'Η αλυσίδα είναι έτοιμη αλλά δεν υπάρχει συνδρομή.' };
    else if (warns) verdict = { tone: 'warn', text: 'Η αλυσίδα φαίνεται σωστή, με ' + warns + ' επισήμανση/επισημάνσεις. Κάνε την τοπική δοκιμή για να ξεχωρίσουμε εμφάνιση από παράδοση.' };
    else verdict = { tone: 'good', text: 'Όλα σωστά στη συσκευή. Αν πάλι δεν έρχεται από τον server, είναι θέμα παράδοσης στο παρασκήνιο — δοκίμασε με τον browser ανοιχτό.' };

    return { items: items, info: info, verdict: verdict, errors: errors, warns: warns };
}

// ============================================================
// ΣΤΥΛ
// ============================================================
function pdStyles() {
    if (document.getElementById('pdStyles')) return;
    const s = document.createElement('style');
    s.id = 'pdStyles';
    s.textContent = [
        '#pdOverlay{position:fixed;inset:0;z-index:10020;background:rgba(4,21,46,.78);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
        '#pdOverlay.on{display:flex}',
        '#pdOverlay *{box-sizing:border-box}',
        '.pd-card{width:100%;max-width:600px;height:95vh;display:flex;flex-direction:column;background:#EDF1F7;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 60px rgba(4,21,46,.6)}',
        '.pd-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 56%,#3A2050);color:#fff}',
        '.pd-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
        '.pd-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
        '.pd-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
        '.pd-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
        '.pd-tools::-webkit-scrollbar{height:7px}',
        '.pd-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
        '.pd-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
        '.pd-tool{flex:0 0 auto;height:38px;padding:0 13px;border-radius:10px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}',
        '.pd-tool.go{background:linear-gradient(135deg,#16A34A,#0F7A37);border-color:#0F7A37;color:#fff}',
        '.pd-tool.gold{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
        '.pd-tool.dz{background:#DC2626;border-color:#DC2626;color:#fff}',
        '.pd-tool:disabled{opacity:.45;cursor:not-allowed}',
        '.pd-busy{display:none;padding:9px 14px;background:#0B1F3A;color:#D9B36C;font-size:12px;font-weight:700}',
        '.pd-body{flex:1;overflow-y:auto;padding:14px;scrollbar-width:thin;scrollbar-color:#D9B36C #DBE3EC}',
        '.pd-body::-webkit-scrollbar{width:11px}',
        '.pd-body::-webkit-scrollbar-track{background:#DBE3EC;border-radius:8px}',
        '.pd-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #DBE3EC;background-clip:padding-box}',
        '.pd-verdict{border-radius:13px;padding:13px 14px;margin-bottom:12px;font-size:13px;line-height:1.55;font-weight:600;border:1px solid}',
        '.pd-verdict.good{background:#ECFDF3;border-color:#A7F3D0;color:#14532D}',
        '.pd-verdict.warn{background:#FFFBEB;border-color:#FDE68A;color:#78350F}',
        '.pd-verdict.bad{background:#FEF2F2;border-color:#FECACA;color:#7F1D1D}',
        '.pd-item{display:flex;gap:10px;background:#fff;border:1px solid #D2DBE7;border-left:4px solid #D2DBE7;border-radius:12px;padding:11px 12px;margin-bottom:8px}',
        '.pd-item.ok{border-left-color:#16A34A}',
        '.pd-item.info{border-left-color:#2563EB}',
        '.pd-item.warn{border-left-color:#D97706;background:linear-gradient(100deg,#FFFDF5,#fff 55%)}',
        '.pd-item.error{border-left-color:#DC2626;background:linear-gradient(100deg,#FFF6F6,#fff 55%)}',
        '.pd-mark{flex:0 0 auto;width:24px;height:24px;border-radius:8px;display:grid;place-items:center;font-size:13px;font-weight:900;color:#fff}',
        '.pd-item.ok .pd-mark{background:#16A34A}',
        '.pd-item.info .pd-mark{background:#2563EB}',
        '.pd-item.warn .pd-mark{background:#D97706}',
        '.pd-item.error .pd-mark{background:#DC2626}',
        '.pd-txt{flex:1;min-width:0}',
        '.pd-txt b{display:block;font-size:13.5px;font-weight:800;color:#0B1F3A;line-height:1.3}',
        '.pd-txt p{margin:4px 0 0;font-size:12px;line-height:1.55;color:#334155;word-break:break-word}',
        '.pd-fix{margin-top:8px;height:33px;padding:0 12px;border-radius:9px;border:1.5px solid #D2DBE7;background:#F2F6FA;color:#0B1F3A;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer}',
        '.pd-fix:hover{border-color:#D9B36C;background:#FFF7E6}',
        '.pd-result{display:none;border-radius:13px;padding:13px 14px;margin-bottom:12px;font-size:12.5px;line-height:1.6;border:1px solid}',
        '.pd-result.on{display:block}',
        '.pd-result.ok{background:#ECFDF3;border-color:#A7F3D0;color:#14532D}',
        '.pd-result.warn{background:#FFFBEB;border-color:#FDE68A;color:#78350F}',
        '.pd-result.bad{background:#FEF2F2;border-color:#FECACA;color:#7F1D1D}',
        '.pd-result b{display:block;font-weight:800;margin-bottom:4px;font-size:13px}',
        '.pd-sect{margin:16px 0 8px;font-size:10px;font-weight:800;letter-spacing:1.1px;color:#5B6B80;text-transform:uppercase;border-bottom:2px solid #D9B36C;padding-bottom:5px}',
        '.pd-note{background:#fff;border:1px solid #D2DBE7;border-radius:12px;padding:12px;font-size:12px;line-height:1.6;color:#334155}',
        '.pd-note b{color:#0B1F3A}',
        '.pd-note ol{margin:8px 0 0;padding-left:18px}',
        '.pd-note li{margin-bottom:5px}',
        '.pd-raw{margin-top:10px;background:#0B1F3A;color:#C9D9EE;border-radius:11px;padding:11px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;line-height:1.5;white-space:pre-wrap;word-break:break-all;max-height:190px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
        '.pd-raw::-webkit-scrollbar{width:8px}',
        '.pd-raw::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}'
    ].join('\n');
    document.head.appendChild(s);
}

// ============================================================
// ΕΝΕΡΓΕΙΕΣ
// ============================================================
function pdResult(tone, title, detail) {
    if (!pdEls || !pdEls.result) return;
    pdEls.result.className = 'pd-result on ' + tone;
    pdEls.result.innerHTML = '<b>' + pdEsc(title) + '</b>' + pdEsc(detail);
}
function pdBusyText(t) {
    if (!pdEls) return;
    pdEls.busy.textContent = t;
    pdEls.busy.style.display = t ? 'block' : 'none';
    pdEls.ov.querySelectorAll('[data-pd-act]').forEach(function (b) { b.disabled = pdBusy; });
}

async function pdLocalTest() {
    if (pdBusy) return;
    pdBusy = true; pdBusyText('Αποστολή τοπικής δοκιμής…');
    try {
        if (!('Notification' in window)) throw new Error('Δεν υποστηρίζεται Notification.');
        if (Notification.permission !== 'granted') {
            const p = await Notification.requestPermission();
            if (p !== 'granted') throw new Error('Δεν δόθηκε άδεια ειδοποιήσεων.');
        }
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) throw new Error('Δεν υπάρχει Service Worker.');
        await reg.showNotification('ΚΟΚ Τσέπης — τοπική δοκιμή', {
            body: 'Αν το βλέπεις, η εμφάνιση δουλεύει. Τότε το κενό είναι στην παράδοση από τον server.',
            icon: './icon-192-v2.png',
            badge: './icon-192-v2.png',
            tag: 'kok-local-test',
            requireInteraction: true,
            data: { url: './' }
        });
        pdResult('ok', 'Ζητήθηκε η εμφάνιση ειδοποίησης',
            'Κοίτα τη συσκευή τώρα. Αν εμφανίστηκε, δικαιώματα και εμφάνιση είναι εντάξει — το κενό είναι στην παράδοση. Αν ΔΕΝ εμφανίστηκε, το μπλοκάρει το Android ή ο browser: Ρυθμίσεις → Εφαρμογές → Firefox → Ειδοποιήσεις (όλες οι κατηγορίες) και Μπαταρία → Χωρίς περιορισμό.');
    } catch (e) {
        pdResult('bad', 'Η τοπική δοκιμή απέτυχε', String(e && e.message || e));
    }
    pdBusy = false; pdBusyText('');
}

async function pdResub() {
    if (pdBusy) return;
    pdBusy = true; pdBusyText('Δημιουργία νέας συνδρομής…');
    try {
        if (Notification.permission !== 'granted') {
            const p = await Notification.requestPermission();
            if (p !== 'granted') throw new Error('Δεν δόθηκε άδεια.');
        }
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) { reg = await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; }
        const old = await reg.pushManager.getSubscription();
        if (old) {
            try { await pushPost('/unsubscribe', { endpoint: old.endpoint }); } catch (e) {}
            try { await old.unsubscribe(); } catch (e) {}
        }
        const key = await fetchVapidKey();
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(key) });
        await pushPost('/subscribe', sub.toJSON());
        try {
            localStorage.setItem(PUSH_FLAG, '1');
            localStorage.setItem(PUSH_KEY, key);
        } catch (e) {}
        updatePushUI();
        pdReport = await pdRunChecks();
        pdRender();
        pdResult('ok', 'Νέα συνδρομή με καταγεγραμμένο κλειδί',
            'Το κλειδί αποθηκεύτηκε και ταυτίζεται με του Worker. Τρέξε τώρα /selftest από τον browser και κοίτα αν έρχεται ειδοποίηση με τον Firefox ανοιχτό.');
    } catch (e) {
        pdResult('bad', 'Η νέα συνδρομή απέτυχε', String(e && e.message || e));
    }
    pdBusy = false; pdBusyText('');
}

async function pdRefreshSW() {
    if (pdBusy) return;
    if (!window.confirm('Πλήρης ανανέωση εφαρμογής;\n\nΘα σβηστεί ο Service Worker και η cache. Αγαπημένα, ημερολόγιο και ρυθμίσεις ΔΕΝ χάνονται. Η συνδρομή μπορεί να χρειαστεί επανενεργοποίηση.')) return;
    pdBusy = true; pdBusyText('Ανανέωση Service Worker…');
    try {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) { try { await r.unregister(); } catch (e) {} }
        const keys = await caches.keys();
        for (const k of keys) { if (k.indexOf('kok-') === 0) { try { await caches.delete(k); } catch (e) {} } }
        pdResult('ok', 'Ο Service Worker αφαιρέθηκε', 'Η σελίδα θα φορτώσει ξανά σε 2 δευτερόλεπτα.');
        setTimeout(function () { location.reload(); }, 2000);
    } catch (e) {
        pdResult('bad', 'Η ανανέωση απέτυχε', String(e && e.message || e));
        pdBusy = false; pdBusyText('');
    }
}

async function pdInstall() {
    try {
        if (typeof deferredPrompt !== 'undefined' && deferredPrompt) {
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            pdReport = await pdRunChecks(); pdRender();
            return;
        }
    } catch (e) {}
    pdResult('warn', 'Εγκατάσταση από το μενού του browser',
        'Firefox Android: μενού (τρεις τελείες) → «Εγκατάσταση» ή «Προσθήκη στην αρχική οθόνη». Μετά άνοιξε την εφαρμογή από το εικονίδιο και ξανατρέξε τον έλεγχο — η παράδοση στο παρασκήνιο γίνεται αισθητά πιο αξιόπιστη.');
}

function pdPermission() {
    pdResult('warn', 'Ρυθμίσεις ιστοτόπου',
        'Πάτα το εικονίδιο αριστερά από τη διεύθυνση → Δικαιώματα → Ειδοποιήσεις → Επίτρεψε. Αν είναι «μπλοκαρισμένη», ο browser δεν ξαναρωτάει μόνος του. Μετά ξανατρέξε τον έλεγχο.');
}

function pdCopy() {
    const rep = pdReport;
    const lines = ['ΔΙΑΓΝΩΣΗ ΕΙΔΟΠΟΙΗΣΕΩΝ — ΚΟΚ Τσέπης', new Date().toLocaleString('el-GR'), ''];
    lines.push('Συμπέρασμα: ' + rep.verdict.text, '');
    rep.items.forEach(function (i) {
        const tag = i.level === 'ok' ? '[OK]' : i.level === 'info' ? '[i]' : i.level === 'warn' ? '[!]' : '[X]';
        lines.push(tag + ' ' + i.title + (i.detail ? ' — ' + i.detail : ''));
    });
    lines.push('', JSON.stringify(rep.info, null, 2));
    const text = lines.join('\n');
    try {
        navigator.clipboard.writeText(text).then(function () {
            pdResult('ok', 'Η αναφορά αντιγράφηκε', 'Επικόλλησέ τη για να δούμε μαζί τα στοιχεία.');
        }).catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
    } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
}

// ============================================================
// UI
// ============================================================
function pdBuild() {
    if (pdEls) return;
    pdStyles();
    const ov = document.createElement('div');
    ov.id = 'pdOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Διάγνωση ειδοποιήσεων');
    ov.innerHTML =
        '<div class="pd-card">' +
        '<div class="pd-head"><div><h2>Διάγνωση ειδοποιήσεων</h2><small>ΓΙΑΤΙ ΔΕΝ ΕΡΧΕΤΑΙ</small></div>' +
        '<button type="button" class="pd-x" data-pd-close aria-label="Κλείσιμο">✕</button></div>' +
        '<div class="pd-tools">' +
        '<button type="button" class="pd-tool go" data-pd-act="local">Τοπική δοκιμή τώρα</button>' +
        '<button type="button" class="pd-tool gold" data-pd-act="resub">Νέα συνδρομή</button>' +
        '<button type="button" class="pd-tool" data-pd-act="run">Επανέλεγχος</button>' +
        '<button type="button" class="pd-tool" data-pd-act="install">Εγκατάσταση</button>' +
        '<button type="button" class="pd-tool" data-pd-act="copy">Αντιγραφή αναφοράς</button>' +
        '<button type="button" class="pd-tool dz" data-pd-act="refresh">Ανανέωση SW</button>' +
        '</div>' +
        '<div class="pd-busy" data-pd-busy></div>' +
        '<div class="pd-body" data-pd-body></div>' +
        '</div>';
    document.body.appendChild(ov);
    pdEls = { ov: ov, body: ov.querySelector('[data-pd-body]'), busy: ov.querySelector('[data-pd-busy]'), result: null };

    ov.addEventListener('click', function (e) {
        const t = e.target;
        const hit = function (s) { return t.closest ? t.closest(s) : null; };
        if (t === ov || hit('[data-pd-close]')) { closePushDoctor(); return; }
        const act = hit('[data-pd-act]') || hit('[data-pd-fix]');
        if (!act) return;
        const a = act.getAttribute('data-pd-act') || act.getAttribute('data-pd-fix');
        if (a === 'local') pdLocalTest();
        else if (a === 'resub') pdResub();
        else if (a === 'run') pdRefresh();
        else if (a === 'install') pdInstall();
        else if (a === 'copy') pdCopy();
        else if (a === 'refresh') pdRefreshSW();
        else if (a === 'permission') pdPermission();
    });

    document.addEventListener('keydown', function (e) {
        if (pdEls.ov.classList.contains('on') && e.key === 'Escape') closePushDoctor();
    });
}

function pdMark(level) {
    return level === 'ok' ? '✓' : level === 'info' ? 'i' : level === 'warn' ? '!' : '✕';
}

function pdRender() {
    pdBuild();
    const rep = pdReport;
    const fixLabel = { refresh: 'Ανανέωση Service Worker', resub: 'Νέα συνδρομή', install: 'Εγκατάσταση εφαρμογής', permission: 'Πώς να δώσω άδεια' };
    let html = '<div class="pd-result" data-pd-result></div>';
    html += '<div class="pd-verdict ' + rep.verdict.tone + '">' + pdEsc(rep.verdict.text) + '</div>';
    html += rep.items.map(function (i) {
        return '<div class="pd-item ' + i.level + '"><span class="pd-mark">' + pdMark(i.level) + '</span>' +
            '<div class="pd-txt"><b>' + pdEsc(i.title) + '</b>' +
            (i.detail ? '<p>' + pdEsc(i.detail) + '</p>' : '') +
            (i.fix ? '<button type="button" class="pd-fix" data-pd-fix="' + i.fix + '">' + pdEsc(fixLabel[i.fix] || i.fix) + '</button>' : '') +
            '</div></div>';
    }).join('');

    html += '<div class="pd-sect">Πώς ξεχωρίζουμε την αιτία</div>' +
        '<div class="pd-note"><b>Η τοπική δοκιμή είναι το κλειδί.</b> Παρακάμπτει server, κρυπτογράφηση και δίκτυο και ζητάει απευθείας εμφάνιση ειδοποίησης.' +
        '<ol>' +
        '<li><b>Εμφανίζεται:</b> δικαιώματα και Android εντάξει. Το κενό είναι στην παράδοση από τον Mozilla.</li>' +
        '<li><b>Δεν εμφανίζεται:</b> το μπλοκάρει η συσκευή. Ρυθμίσεις → Εφαρμογές → Firefox → Ειδοποιήσεις (όλες οι κατηγορίες) και Μπαταρία → Χωρίς περιορισμό.</li>' +
        '<li><b>Τοπικά ναι, από server όχι, με όλα πράσινα:</b> δοκίμασε με τον Firefox <b>ανοιχτό στο προσκήνιο</b> την ώρα της αποστολής, και εγκατέστησε την εφαρμογή στην αρχική οθόνη.</li>' +
        '</ol></div>';

    html += '<div class="pd-sect">Τεχνικά στοιχεία</div><div class="pd-raw">' + pdEsc(JSON.stringify(rep.info, null, 2)) + '</div>';
    pdEls.body.innerHTML = html;
    pdEls.result = pdEls.body.querySelector('[data-pd-result]');
    pdEls.body.scrollTop = 0;
}

async function pdRefresh() {
    pdBuild();
    pdBusy = true; pdBusyText('Έλεγχος…');
    try { pdReport = await pdRunChecks(); }
    catch (e) {
        pdReport = { items: [{ level: 'error', title: 'Ο έλεγχος απέτυχε', detail: String(e && e.message || e) }],
            info: {}, verdict: { tone: 'bad', text: 'Ο έλεγχος δεν ολοκληρώθηκε.' }, errors: 1, warns: 0 };
    }
    pdBusy = false;
    pdRender();
    pdBusyText('');
}

function pdSyncLock() {
    if (typeof window.syncModalLock === 'function') window.syncModalLock();
}

function openPushDoctor() {
    pdBuild();
    pdEls.ov.classList.add('on');
    document.body.classList.add('modal-open');
    pdSyncLock();
    pdRefresh();
}

function closePushDoctor() {
    if (!pdEls || !pdEls.ov.classList.contains('on')) return;
    pdEls.ov.classList.remove('on');
    pdSyncLock();
}

function pdMountRow() {
    if (document.getElementById('pdMenuBtn')) return;
    const sheet = document.getElementById('moreSheet');
    if (!sheet) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bottom-sheet-row';
    btn.id = 'pdMenuBtn';
    btn.setAttribute('onclick', 'openPushDoctor()');
    btn.innerHTML =
        '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/><line x1="12" y1="2" x2="12" y2="4"/></svg>' +
        '<span>Διάγνωση ειδοποιήσεων</span>';
    const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
    let placed = false;
    for (let i = 0; i < rows.length; i++) {
        if (/Ειδοποιήσεις νομοθεσίας/.test(rows[i].textContent || '')) {
            sheet.insertBefore(btn, rows[i].nextSibling); placed = true; break;
        }
    }
    if (!placed) sheet.appendChild(btn);
}

function pdInit() {
    pdStyles();
    pdMountRow();
    updatePushUI();
    syncPush().catch(function () {});
    try {
        const u = new URL(location.href);
        const q = (u.searchParams.get('quick') || '').toLowerCase();
        const h = (u.hash || '').replace(/^#/, '').toLowerCase();
        if (q === 'pushdoctor' || h === 'pushdoctor') {
            u.searchParams.delete('quick'); u.hash = '';
            const s = u.searchParams.toString();
            history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
            setTimeout(openPushDoctor, 520);
        }
    } catch (e) {}
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pdInit);
else setTimeout(pdInit, 200);

window.togglePush = togglePush;
window.updatePushUI = updatePushUI;
window.openPushDoctor = openPushDoctor;
window.closePushDoctor = closePushDoctor;
