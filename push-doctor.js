// ============================================================
// push-doctor.js — Διάγνωση ειδοποιήσεων (v1)
// Ελέγχει όλη την αλυσίδα: δικαιώματα → Service Worker →
// συνδρομή → ταύτιση VAPID → τοπική εμφάνιση notification.
// Δεν πειράζει κανένα υπάρχον αρχείο.
// ============================================================

(function () {
    'use strict';

    const WORKER = 'https://kok-push.sinoriakos.workers.dev'.replace(/\/+$/, '');
    let els = null;
    let report = null;
    let busy = false;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function b64u(bytes) {
        let s = '';
        const a = new Uint8Array(bytes);
        for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
        return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function unb64u(str) {
        let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        const bin = atob(s);
        const a = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
        return a;
    }
    function browser() {
        const ua = navigator.userAgent || '';
        if (/Firefox|FxiOS/i.test(ua)) return 'firefox';
        if (/EdgA|Edg\//i.test(ua)) return 'edge';
        if (/Chrome|CriOS/i.test(ua)) return 'chrome';
        if (/Safari/i.test(ua)) return 'safari';
        return 'other';
    }
    function standalone() {
        return window.matchMedia('(display-mode: standalone)').matches ||
            window.navigator.standalone === true;
    }

    // ------------------------------------------------------------
    // ΕΛΕΓΧΟΙ
    // ------------------------------------------------------------
    async function runChecks() {
        const items = [];
        const info = { browser: browser(), standalone: standalone() };
        function add(level, title, detail, fix) {
            items.push({ level: level, title: title, detail: detail || '', fix: fix || null });
        }

        // 1. Περιβάλλον
        const hasSW = 'serviceWorker' in navigator;
        const hasPush = 'PushManager' in window;
        const hasNotif = 'Notification' in window;
        if (!hasSW || !hasPush || !hasNotif) {
            add('error', 'Ο browser δεν υποστηρίζει ειδοποιήσεις',
                'Λείπει: ' + [!hasSW ? 'ServiceWorker' : null, !hasPush ? 'PushManager' : null, !hasNotif ? 'Notification' : null]
                    .filter(Boolean).join(', ') + '. Σε iPhone χρειάζεται εγκατάσταση της εφαρμογής στην αρχική οθόνη.');
        } else {
            add('ok', 'Υποστήριξη browser', 'ServiceWorker, PushManager και Notification διαθέσιμα.');
        }

        if (!window.isSecureContext) {
            add('error', 'Μη ασφαλές περιβάλλον', 'Οι ειδοποιήσεις απαιτούν HTTPS.');
        } else {
            add('ok', 'HTTPS', 'Ασφαλές περιβάλλον.');
        }

        // 2. Δικαιώματα
        const perm = hasNotif ? Notification.permission : 'unsupported';
        info.permission = perm;
        if (perm === 'granted') add('ok', 'Άδεια ειδοποιήσεων', 'Χορηγήθηκε (granted).');
        else if (perm === 'denied') add('error', 'Η άδεια απορρίφθηκε',
            'Ο browser έχει μπλοκάρει τις ειδοποιήσεις για αυτή την ιστοσελίδα. Άνοιξε τις ρυθμίσεις ιστοτόπου και επίστρεψε την άδεια.', 'permission');
        else add('warn', 'Δεν έχει δοθεί άδεια', 'Πάτα «Ενεργοποίηση ειδοποιήσεων» για να ζητηθεί άδεια.', 'enable');

        // 3. Service Worker
        let reg = null;
        try { reg = hasSW ? await navigator.serviceWorker.getRegistration() : null; } catch (e) {}
        info.swScope = reg ? reg.scope : null;
        info.swState = reg ? (reg.active ? 'active' : (reg.installing ? 'installing' : (reg.waiting ? 'waiting' : 'none'))) : 'none';

        if (!reg) {
            add('error', 'Δεν υπάρχει Service Worker', 'Η εφαρμογή δεν έχει εγγεγραμμένο Service Worker. Χωρίς αυτόν δεν παραλαμβάνεται καμία ειδοποίηση.', 'refresh');
        } else if (!reg.active) {
            add('warn', 'Ο Service Worker δεν είναι ενεργός',
                'Κατάσταση: ' + info.swState + '. Η νέα έκδοση περιμένει να κλείσουν όλες οι καρτέλες.', 'refresh');
        } else {
            add('ok', 'Service Worker ενεργός', reg.scope);
        }

        // 4. Έχει push listener ο διαθέσιμος sw.js;
        let src = null, hasPushListener = false, srcVersion = null;
        try {
            const res = await fetch('sw.js', { cache: 'no-cache' });
            if (res.ok) src = await res.text();
        } catch (e) {}
        if (src) {
            hasPushListener = /addEventListener\(\s*['"]push['"]/.test(src);
            const m = src.match(/CACHE_VERSION\s*=\s*['"]([^'"]+)['"]/);
            srcVersion = m ? m[1] : null;
            info.srcVersion = srcVersion;
            info.hasPushListener = hasPushListener;

            if (!hasPushListener) {
                add('error', 'Το sw.js δεν έχει push listener',
                    'Το αρχείο sw.js στο repository δεν περιέχει addEventListener(\'push\'). Το μήνυμα φτάνει αλλά δεν το χειρίζεται κανείς.', 'refresh');
            } else {
                add('ok', 'Το sw.js χειρίζεται push', 'Βρέθηκε addEventListener(\'push\')' + (srcVersion ? ' · έκδοση ' + srcVersion : '') + '.');
            }
        } else {
            add('warn', 'Δεν διαβάστηκε το sw.js', 'Δεν ήταν δυνατή η ανάγνωση για έλεγχο push listener.');
        }

        // 5. Είναι εγκατεστημένη η τρέχουσα έκδοση;
        let cacheKeys = [];
        try { cacheKeys = await caches.keys(); } catch (e) {}
        info.caches = cacheKeys.filter(function (k) { return k.indexOf('kok-') === 0; });
        if (srcVersion) {
            const installed = cacheKeys.indexOf(srcVersion) >= 0;
            info.cacheInstalled = installed;
            if (!installed) {
                add('error', 'Ο νέος Service Worker ΔΕΝ έχει εγκατασταθεί',
                    'Το sw.js δηλώνει ' + srcVersion + ' αλλά δεν υπάρχει τέτοια cache στη συσκευή. Τρέχει παλιά έκδοση — πιθανότατα χωρίς push handler. Διαθέσιμες: ' +
                    (info.caches.join(', ') || 'καμία') + '.', 'refresh');
            } else {
                add('ok', 'Τρέχουσα έκδοση εγκατεστημένη', srcVersion);
            }
        }

        // 6. Συνδρομή
        let sub = null;
        try { sub = reg ? await reg.pushManager.getSubscription() : null; } catch (e) {}
        info.hasSub = !!sub;
        if (!sub) {
            add('warn', 'Δεν υπάρχει συνδρομή στη συσκευή',
                'Ο browser δεν έχει εγγραφή push. Ενεργοποίησε τις ειδοποιήσεις από το μενού.', 'enable');
        } else {
            let host = '';
            try { host = new URL(sub.endpoint).origin; } catch (e) {}
            info.endpointHost = host;
            add('ok', 'Συνδρομή υπάρχει', host || sub.endpoint.slice(0, 60));

            // 7. Ταύτιση VAPID
            let localKey = null;
            try {
                if (sub.options && sub.options.applicationServerKey) {
                    localKey = b64u(sub.options.applicationServerKey);
                }
            } catch (e) {}
            info.localKey = localKey;

            let remoteKey = null;
            try {
                const r = await fetch(WORKER + '/vapidPublicKey', { cache: 'no-cache' });
                if (r.ok) { const j = await r.json(); remoteKey = j.publicKey || null; }
            } catch (e) {}
            info.remoteKey = remoteKey;

            if (!localKey) {
                add('warn', 'Δεν διαβάστηκε το κλειδί της συνδρομής',
                    'Ο browser δεν εκθέτει το applicationServerKey. Αν οι ειδοποιήσεις δεν έρχονται, κάνε νέα συνδρομή για σιγουριά.', 'resub');
            } else if (!remoteKey) {
                add('warn', 'Δεν διαβάστηκε το VAPID του Worker', 'Έλεγξε τη σύνδεση ή ότι ο Worker είναι deployed.');
            } else if (localKey !== remoteKey) {
                add('error', 'Το κλειδί της συνδρομής ΔΕΝ ταιριάζει με του Worker',
                    'Η συνδρομή δημιουργήθηκε με άλλο VAPID κλειδί. Ο push service δέχεται το μήνυμα (201) αλλά ο browser δεν μπορεί να το αποκρυπτογραφήσει και το πετάει σιωπηλά. Συνδρομή: ' +
                    localKey.slice(0, 12) + '… · Worker: ' + remoteKey.slice(0, 12) + '…', 'resub');
            } else {
                add('ok', 'Το VAPID κλειδί ταυτίζεται', 'Συνδρομή και Worker χρησιμοποιούν το ίδιο κλειδί.');
            }
        }

        // 8. Τοπική σημαία
        let flag = '';
        try { flag = localStorage.getItem('kok_push_enabled') || ''; } catch (e) {}
        info.flag = flag;
        if (sub && flag !== '1') {
            add('warn', 'Ασυμφωνία τοπικής ρύθμισης',
                'Υπάρχει συνδρομή αλλά η εφαρμογή νομίζει ότι οι ειδοποιήσεις είναι ανενεργές. Πάτα «Νέα συνδρομή» για συγχρονισμό.', 'resub');
        }

        // 9. Browser-ειδική προειδοποίηση
        if (info.browser === 'firefox') {
            add('info', 'Firefox Android — παράδοση στο παρασκήνιο',
                'Ο Firefox παραλαμβάνει WebPush μόνο όταν η διεργασία του είναι ζωντανή. Αν τον κλείσεις από τις πρόσφατες εφαρμογές ή έχει περιορισμό μπαταρίας, το μήνυμα μένει στον server μέχρι να ανοίξει ξανά (TTL 24 ώρες). Δοκίμασε με τον Firefox ανοιχτό στο προσκήνιο.');
        } else if (info.browser === 'chrome' || info.browser === 'edge') {
            add('info', 'Chromium — παράδοση μέσω FCM',
                'Η παράδοση γίνεται μέσω Google Firebase. Σε συσκευή χωρίς Google Play Services ή με περιορισμό μπαταρίας μπορεί να καθυστερεί.');
        }
        if (!info.standalone) {
            add('info', 'Δεν είναι εγκατεστημένη εφαρμογή',
                'Τρέχει μέσα σε καρτέλα browser. Η εγκατάσταση στην αρχική οθόνη βελτιώνει τη αξιοπιστία της παράδοσης.');
        }

        const errors = items.filter(function (i) { return i.level === 'error'; }).length;
        const warns = items.filter(function (i) { return i.level === 'warn'; }).length;
        let verdict;
        if (errors) verdict = { tone: 'bad', text: 'Βρέθηκαν ' + errors + ' πρόβλημα/προβλήματα που εμποδίζουν την εμφάνιση. Διόρθωσέ τα με τα κουμπιά παρακάτω.' };
        else if (!sub) verdict = { tone: 'warn', text: 'Η αλυσίδα είναι έτοιμη αλλά δεν υπάρχει συνδρομή. Ενεργοποίησε τις ειδοποιήσεις.' };
        else if (warns) verdict = { tone: 'warn', text: 'Η αλυσίδα φαίνεται σωστή, με ' + warns + ' επισήμανση/επισημάνσεις. Κάνε την τοπική δοκιμή για να ξεχωρίσουμε εμφάνιση από παράδοση.' };
        else verdict = { tone: 'good', text: 'Όλα σωστά στη συσκευή. Αν πάλι δεν έρχεται ειδοποίηση από τον server, το θέμα είναι η παράδοση στο παρασκήνιο — κάνε την τοπική δοκιμή και μετά δοκίμασε με τον browser ανοιχτό.' };

        return { items: items, info: info, verdict: verdict, errors: errors, warns: warns };
    }

    // ------------------------------------------------------------
    // ΕΝΕΡΓΕΙΕΣ
    // ------------------------------------------------------------
    async function localTest() {
        if (busy) return;
        busy = true; paintBusy('Αποστολή τοπικής δοκιμής…');
        try {
            if (!('Notification' in window)) throw new Error('Δεν υποστηρίζεται Notification.');
            if (Notification.permission !== 'granted') {
                const p = await Notification.requestPermission();
                if (p !== 'granted') throw new Error('Δεν δόθηκε άδεια ειδοποιήσεων.');
            }
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) throw new Error('Δεν υπάρχει Service Worker για εμφάνιση ειδοποίησης.');
            await reg.showNotification('ΚΟΚ Τσέπης — τοπική δοκιμή', {
                body: 'Αν το βλέπεις, η εμφάνιση δουλεύει. Τότε το πρόβλημα είναι στην παράδοση από τον server.',
                icon: './icon-192-v2.png',
                badge: './icon-192-v2.png',
                tag: 'kok-local-test',
                requireInteraction: true,
                data: { url: './' }
            });
            showResult('ok', 'Ζητήθηκε η εμφάνιση ειδοποίησης',
                'Κοίτα τη συσκευή τώρα. Αν εμφανίστηκε, η εμφάνιση και τα δικαιώματα είναι εντάξει — το κενό είναι στην παράδοση (Service Worker ή background). Αν ΔΕΝ εμφανίστηκε, το μπλοκάρει το Android ή ο browser: έλεγξε τις ρυθμίσεις ειδοποιήσεων της εφαρμογής και την μπαταρία.');
        } catch (e) {
            showResult('bad', 'Η τοπική δοκιμή απέτυχε', String(e && e.message || e));
        }
        busy = false; paintBusy('');
    }

    async function refreshSW() {
        if (busy) return;
        if (!window.confirm('Πλήρης ανανέωση εφαρμογής;\n\nΘα σβηστεί ο Service Worker και η cache και θα φορτώσει ξανά από την αρχή. Τα αγαπημένα, το ημερολόγιο και οι ρυθμίσεις ΔΕΝ χάνονται. Η συνδρομή ειδοποιήσεων μπορεί να χρειαστεί επανενεργοποίηση.')) return;
        busy = true; paintBusy('Ανανέωση Service Worker…');
        try {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (const r of regs) { try { await r.unregister(); } catch (e) {} }
            const keys = await caches.keys();
            for (const k of keys) { if (k.indexOf('kok-') === 0) { try { await caches.delete(k); } catch (e) {} } }
            showResult('ok', 'Ο Service Worker αφαιρέθηκε', 'Η σελίδα θα φορτώσει ξανά σε 2 δευτερόλεπτα.');
            setTimeout(function () { location.reload(true); }, 2000);
        } catch (e) {
            showResult('bad', 'Η ανανέωση απέτυχε', String(e && e.message || e));
            busy = false; paintBusy('');
        }
    }

    async function resubscribe() {
        if (busy) return;
        busy = true; paintBusy('Δημιουργία νέας συνδρομής…');
        try {
            if (Notification.permission !== 'granted') {
                const p = await Notification.requestPermission();
                if (p !== 'granted') throw new Error('Δεν δόθηκε άδεια.');
            }
            let reg = await navigator.serviceWorker.getRegistration();
            if (!reg) {
                reg = await navigator.serviceWorker.register('./sw.js');
                await navigator.serviceWorker.ready;
            }
            const old = await reg.pushManager.getSubscription();
            if (old) {
                try {
                    await fetch(WORKER + '/unsubscribe', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ endpoint: old.endpoint })
                    });
                } catch (e) {}
                try { await old.unsubscribe(); } catch (e) {}
            }
            const kr = await fetch(WORKER + '/vapidPublicKey', { cache: 'no-cache' });
            if (!kr.ok) throw new Error('Δεν διαβάστηκε το VAPID κλειδί (' + kr.status + ').');
            const key = (await kr.json()).publicKey;
            const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: unb64u(key)
            });
            const sr = await fetch(WORKER + '/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(sub.toJSON())
            });
            if (!sr.ok) throw new Error('Ο Worker απέρριψε τη συνδρομή (' + sr.status + ').');
            try { localStorage.setItem('kok_push_enabled', '1'); } catch (e) {}
            if (typeof window.updatePushUI === 'function') window.updatePushUI();
            showResult('ok', 'Νέα συνδρομή δημιουργήθηκε',
                'Κλειδί ταυτισμένο με τον Worker. Τρέξε τώρα από τον υπολογιστή ή το κινητό: ' +
                WORKER + '/selftest?secret=ΤΟ_SEND_SECRET — και κοίτα αν έρχεται.');
            report = await runChecks(); render();
        } catch (e) {
            showResult('bad', 'Η νέα συνδρομή απέτυχε', String(e && e.message || e));
        }
        busy = false; paintBusy('');
    }

    async function enablePush() {
        if (typeof window.togglePush === 'function') {
            closePushDoctor();
            setTimeout(window.togglePush, 180);
            return;
        }
        await resubscribe();
    }

    function openSiteSettings() {
        showResult('warn', 'Ρυθμίσεις ιστοτόπου',
            'Πάτα το εικονίδιο αριστερά από τη διεύθυνση → Δικαιώματα / Site settings → Ειδοποιήσεις → Επίτρεψε. Μετά ξανατρέξε τον έλεγχο. Αν η άδεια είναι «μπλοκαρισμένη», ο browser δεν ξαναρωτάει μόνος του.');
    }

    function showResult(tone, title, detail) {
        const box = els.result;
        box.className = 'pd-result on ' + tone;
        box.innerHTML = '<b>' + esc(title) + '</b>' + esc(detail);
    }
    function paintBusy(text) {
        els.busy.textContent = text;
        els.busy.style.display = text ? 'block' : 'none';
        els.ov.querySelectorAll('[data-pd-act]').forEach(function (b) { b.disabled = busy; });
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('pdStyles')) return;
        const s = document.createElement('style');
        s.id = 'pdStyles';
        s.textContent = [
            '#pdOverlay{position:fixed;inset:0;z-index:10009;background:rgba(4,21,46,.76);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#pdOverlay.on{display:flex}',
            '#pdOverlay *{box-sizing:border-box}',
            '.pd-card{width:100%;max-width:600px;height:95vh;display:flex;flex-direction:column;background:#EDF1F7;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 60px rgba(4,21,46,.58)}',
            '.pd-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 56%,#3A2050);color:#fff}',
            '.pd-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.pd-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.pd-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.pd-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.pd-tools::-webkit-scrollbar{height:7px}',
            '.pd-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.pd-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.pd-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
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
            '.pd-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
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

    // ------------------------------------------------------------
    // DOM
    // ------------------------------------------------------------
    function build() {
        if (els) return;
        styles();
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
            '<button type="button" class="pd-tool" data-pd-act="run">Επανέλεγχος</button>' +
            '<button type="button" class="pd-tool gold" data-pd-act="resub">Νέα συνδρομή</button>' +
            '<button type="button" class="pd-tool dz" data-pd-act="refresh">Ανανέωση SW</button>' +
            '<button type="button" class="pd-tool" data-pd-act="copy">Αντιγραφή αναφοράς</button>' +
            '</div>' +
            '<div class="pd-busy" data-pd-busy></div>' +
            '<div class="pd-body" data-pd-body></div>' +
            '</div>';
        document.body.appendChild(ov);
        els = { ov: ov, body: ov.querySelector('[data-pd-body]'), busy: ov.querySelector('[data-pd-busy]'), result: null };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-pd-close]')) { closePushDoctor(); return; }
            const act = hit('[data-pd-act]');
            if (act) {
                const a = act.getAttribute('data-pd-act');
                if (a === 'local') localTest();
                else if (a === 'run') refresh();
                else if (a === 'resub') resubscribe();
                else if (a === 'refresh') refreshSW();
                else if (a === 'copy') copyReport();
                else if (a === 'enable') enablePush();
                else if (a === 'permission') openSiteSettings();
                return;
            }
            const fx = hit('[data-pd-fix]');
            if (fx) {
                const a = fx.getAttribute('data-pd-fix');
                if (a === 'refresh') refreshSW();
                else if (a === 'resub') resubscribe();
                else if (a === 'enable') enablePush();
                else if (a === 'permission') openSiteSettings();
            }
        });

        document.addEventListener('keydown', function (e) {
            if (els.ov.classList.contains('on') && e.key === 'Escape') closePushDoctor();
        });
    }

    function mark(level) {
        return level === 'ok' ? '✓' : level === 'info' ? 'i' : level === 'warn' ? '!' : '✕';
    }

    function render() {
        build();
        const rep = report;
        const fixLabel = { refresh: 'Ανανέωση Service Worker', resub: 'Νέα συνδρομή', enable: 'Ενεργοποίηση ειδοποιήσεων', permission: 'Πώς να δώσω άδεια' };

        let html = '<div class="pd-result" data-pd-result></div>';
        html += '<div class="pd-verdict ' + rep.verdict.tone + '">' + esc(rep.verdict.text) + '</div>';

        html += rep.items.map(function (i) {
            return '<div class="pd-item ' + i.level + '"><span class="pd-mark">' + mark(i.level) + '</span>' +
                '<div class="pd-txt"><b>' + esc(i.title) + '</b>' +
                (i.detail ? '<p>' + esc(i.detail) + '</p>' : '') +
                (i.fix ? '<button type="button" class="pd-fix" data-pd-fix="' + i.fix + '">' + esc(fixLabel[i.fix] || i.fix) + '</button>' : '') +
                '</div></div>';
        }).join('');

        html += '<div class="pd-sect">Πώς ξεχωρίζουμε την αιτία</div>' +
            '<div class="pd-note">' +
            '<b>Η τοπική δοκιμή είναι το κλειδί.</b> Παρακάμπτει server, κρυπτογράφηση και δίκτυο και ζητάει απευθείας εμφάνιση ειδοποίησης.' +
            '<ol>' +
            '<li><b>Εμφανίζεται:</b> δικαιώματα και Android εντάξει. Το κενό είναι στον Service Worker ή στην παράδοση από τον Mozilla/Google.</li>' +
            '<li><b>Δεν εμφανίζεται:</b> το μπλοκάρει η συσκευή. Έλεγξε Ρυθμίσεις → Εφαρμογές → ο browser → Ειδοποιήσεις (να επιτρέπονται όλες οι κατηγορίες) και Μπαταρία → Χωρίς περιορισμό.</li>' +
            '<li><b>Εμφανίζεται τοπικά αλλά όχι από server, με όλα τα checks πράσινα:</b> δοκίμασε με τον browser <b>ανοιχτό στο προσκήνιο</b> την ώρα της αποστολής. Αν έρθει έτσι, είναι περιορισμός παρασκηνίου — όχι σφάλμα κώδικα.</li>' +
            '</ol></div>';

        html += '<div class="pd-sect">Τεχνικά στοιχεία</div>' +
            '<div class="pd-raw">' + esc(JSON.stringify(rep.info, null, 2)) + '</div>';

        els.body.innerHTML = html;
        els.result = els.body.querySelector('[data-pd-result]');
        els.body.scrollTop = 0;
    }

    function copyReport() {
        const rep = report;
        const lines = ['ΔΙΑΓΝΩΣΗ ΕΙΔΟΠΟΙΗΣΕΩΝ — ΚΟΚ Τσέπης', new Date().toLocaleString('el-GR'), ''];
        lines.push('Συμπέρασμα: ' + rep.verdict.text);
        lines.push('');
        rep.items.forEach(function (i) {
            const tag = i.level === 'ok' ? '[OK]' : i.level === 'info' ? '[i]' : i.level === 'warn' ? '[!]' : '[X]';
            lines.push(tag + ' ' + i.title + (i.detail ? ' — ' + i.detail : ''));
        });
        lines.push('');
        lines.push(JSON.stringify(rep.info, null, 2));
        const text = lines.join('\n');
        try {
            navigator.clipboard.writeText(text).then(function () {
                showResult('ok', 'Η αναφορά αντιγράφηκε', 'Επικόλλησέ τη για να δούμε μαζί τα στοιχεία.');
            }).catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    async function refresh() {
        build();
        paintBusy('Έλεγχος…');
        busy = true;
        try { report = await runChecks(); } catch (e) {
            report = { items: [{ level: 'error', title: 'Ο έλεγχος απέτυχε', detail: String(e && e.message || e) }],
                info: {}, verdict: { tone: 'bad', text: 'Ο έλεγχος δεν ολοκληρώθηκε.' }, errors: 1, warns: 0 };
        }
        busy = false;
        render();
        paintBusy('');
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openPushDoctor() {
        build();
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        syncLock();
        refresh();
    }

    function closePushDoctor() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
    }

    function mountRow() {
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

    function init() {
        styles();
        mountRow();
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

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 400);

    window.openPushDoctor = openPushDoctor;
    window.closePushDoctor = closePushDoctor;
})();