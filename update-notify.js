// ============================================================
// update-notify.js — Ενημέρωση εφαρμογής (v2.0)
// ΚΟΚ Τσέπης. Αυτόνομο.
//
// ΜΟΝΗ ΠΗΓΗ ΑΛΗΘΕΙΑΣ: το DATA_VERSION του φορτωμένου data.js.
// ΟΧΙ σταθερά γραμμένη σε αυτό το αρχείο: έτσι δεν μπορεί να
// υπάρξει ψευδής ειδοποίηση όταν αυτό το αρχείο μείνει στην cache
// ενώ τα δεδομένα έχουν ήδη ανανεωθεί (αιτία του loop).
//
// Όριο 2 αυτόματων ανανεώσεων ανά έκδοση. Μετά: διακριτικό pill.
// Οι οδηγίες χειροκίνητης επανεκκίνησης ζουν ΜΟΝΟ στο «Τι άλλαξε».
// ============================================================

(function () {
    'use strict';
    if (window.__kokUpdateNotify) return;
    window.__kokUpdateNotify = true;

    var VERSION_URL = 'data-version.json';
    var POLL_MS = 900000;
    var MAX_TRIES = 2;
    var K_TRIES = 'kok.upd.tries';
    var K_DISMISS = 'kok.upd.dismissed';
    var CORE = ['./', './index.html', './data.js', './data-version.json',
                './update-notify.js', './app.js', './ui.js', './styles.css',
                './law-meta.json', './legal-meta.json', './recidivism.js',
                './sanction-calc.js', './signs.js', './law-and-push-ui.js'];

    var remote = null, card = null, pill = null, sheet = null;
    var busy = false, lastFocus = null, shownFor = null, lastCheck = 0;

    function ss(fn, d) { try { return fn(); } catch (e) { return d; } }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function cmpVer(a, b) {
        var A = String(a || '0').split('.'), B = String(b || '0').split('.');
        for (var i = 0; i < Math.max(A.length, B.length); i++) {
            var x = parseInt(A[i] || '0', 10) || 0, y = parseInt(B[i] || '0', 10) || 0;
            if (x !== y) return x > y ? 1 : -1;
        }
        return 0;
    }
    function installed() {
        return (typeof DATA_VERSION !== 'undefined' && DATA_VERSION) ? String(DATA_VERSION) : null;
    }
    function tries(v) {
        var raw = ss(function () { return sessionStorage.getItem(K_TRIES); }, '') || '';
        var p = raw.split('|');
        return p[0] === v ? (parseInt(p[1], 10) || 0) : 0;
    }
    function bumpTries(v) { ss(function () { sessionStorage.setItem(K_TRIES, v + '|' + (tries(v) + 1)); }); }
    function clearTries() { ss(function () { sessionStorage.removeItem(K_TRIES); }); }
    function dismissed(v) {
        return (ss(function () { return sessionStorage.getItem(K_DISMISS); }, '') || '') === v;
    }

    var CSS = [
'.kupd-wrap{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;pointer-events:none;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}',
'.kupd-wrap *{box-sizing:border-box}',
'.kupd-card{pointer-events:auto;margin:0 10px calc(10px + env(safe-area-inset-bottom));border-radius:18px;padding:1px;background:linear-gradient(135deg,#FFB020,#B45309 45%,#35D0E8);box-shadow:0 18px 44px rgba(2,10,24,.6);transform:translateY(150%);opacity:0;transition:transform .42s cubic-bezier(.2,.9,.2,1),opacity .3s}',
'.kupd-card.on{transform:translateY(0);opacity:1}',
'.kupd-in{border-radius:17px;padding:14px 15px 13px;position:relative;overflow:hidden;background:radial-gradient(120% 140% at 8% -20%,rgba(255,176,32,.16),transparent 58%),linear-gradient(180deg,#0A2547,#04152E 72%)}',
'.kupd-hair{position:absolute;top:0;left:0;height:2px;width:36%;background:linear-gradient(90deg,transparent,#FFB020,#35D0E8,transparent);animation:kupd-slide 2.8s linear infinite}',
'@keyframes kupd-slide{0%{transform:translateX(-110%)}100%{transform:translateX(330%)}}',
'.kupd-top{display:flex;align-items:center;gap:9px;margin-bottom:8px}',
'.kupd-badge{font-size:10.5px;font-weight:800;letter-spacing:.1em;color:#2A1600;white-space:nowrap;background:linear-gradient(135deg,#FFB020,#FF8A00);padding:4px 8px;border-radius:7px}',
'.kupd-ver{font-size:11.5px;color:#9FB6D0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
'.kupd-ver b{color:#35D0E8}',
'.kupd-h{margin:0 0 4px;font-size:16px;line-height:1.3;font-weight:750;color:#EAF2FB}',
'.kupd-p{margin:0 0 12px;font-size:13px;line-height:1.5;color:#9FB6D0}',
'.kupd-row{display:flex;gap:8px}',
'.kupd-btn{appearance:none;border:0;cursor:pointer;font-family:inherit;font-weight:750;border-radius:12px;padding:12px 14px;font-size:14px;transition:transform .12s,filter .18s;touch-action:manipulation}',
'.kupd-btn:active{transform:scale(.975)}',
'.kupd-btn:focus-visible{outline:2px solid #35D0E8;outline-offset:2px}',
'.kupd-go{flex:1 1 auto;color:#2A1600;background:linear-gradient(135deg,#FFB020,#FF8A00);box-shadow:0 6px 18px rgba(255,138,0,.3)}',
'.kupd-go[disabled]{filter:grayscale(.5) brightness(.8)}',
'.kupd-what{color:#EAF2FB;background:rgba(53,208,232,.12);border:1px solid rgba(53,208,232,.34);font-weight:650}',
'.kupd-later{color:#9FB6D0;background:transparent;border:1px solid #1B3C63;font-weight:600}',
'.kupd-pill{pointer-events:auto;position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;z-index:2147483000;display:flex;align-items:center;gap:7px;background:linear-gradient(135deg,#0A2547,#04152E);color:#EAF2FB;border:1px solid rgba(255,176,32,.42);border-radius:999px;padding:7px 13px;font-size:12px;font-weight:700;box-shadow:0 8px 22px rgba(2,10,24,.5);cursor:pointer;transform:translateX(-50%) translateY(-180%);transition:transform .36s cubic-bezier(.2,.9,.2,1);font-family:Inter,system-ui,sans-serif}',
'.kupd-pill.on{transform:translateX(-50%) translateY(0)}',
'.kupd-dot{width:7px;height:7px;border-radius:50%;background:#FFB020;animation:kupd-pulse 2s infinite}',
'@keyframes kupd-pulse{0%{box-shadow:0 0 0 0 rgba(255,176,32,.55)}70%{box-shadow:0 0 0 8px rgba(255,176,32,0)}100%{box-shadow:0 0 0 0 rgba(255,176,32,0)}}',
'.kupd-scrim{position:fixed;inset:0;z-index:2147483001;background:rgba(2,10,24,.72);backdrop-filter:blur(6px);opacity:0;transition:opacity .26s;pointer-events:auto}',
'.kupd-scrim.on{opacity:1}',
'.kupd-sheet{position:fixed;left:0;right:0;bottom:0;z-index:2147483002;pointer-events:auto;max-height:82vh;display:flex;flex-direction:column;background:linear-gradient(180deg,#0A2547,#04152E);border-radius:20px 20px 0 0;border-top:1px solid #1B3C63;box-shadow:0 -18px 50px rgba(0,0,0,.6);transform:translateY(100%);transition:transform .34s cubic-bezier(.2,.9,.2,1);font-family:Inter,system-ui,sans-serif;color:#EAF2FB;padding-bottom:env(safe-area-inset-bottom)}',
'.kupd-sheet.on{transform:translateY(0)}',
'.kupd-sh{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:15px 16px 10px;border-bottom:1px solid #12325A}',
'.kupd-st{margin:0;font-size:15px;font-weight:750}',
'.kupd-x{appearance:none;border:1px solid #1B3C63;background:transparent;color:#9FB6D0;border-radius:10px;width:34px;height:34px;font-size:17px;line-height:1;cursor:pointer}',
'.kupd-sb{overflow-y:auto;padding:12px 16px 18px;scrollbar-width:thin;scrollbar-color:#1B3C63 transparent}',
'.kupd-sb::-webkit-scrollbar{width:8px}',
'.kupd-sb::-webkit-scrollbar-track{background:transparent}',
'.kupd-sb::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#1B3C63,#0F2A4A);border-radius:8px;border:2px solid #04152E}',
'.kupd-sb::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#35D0E8,#1B3C63)}',
'.kupd-li{display:flex;gap:9px;font-size:13px;line-height:1.55;color:#C9D9EC;padding:8px 0;border-bottom:1px solid rgba(27,60,99,.5)}',
'.kupd-li:last-child{border-bottom:0}',
'.kupd-bull{flex:0 0 auto;width:6px;height:6px;margin-top:7px;border-radius:50%;background:#37E0A6}',
'.kupd-sec{margin:16px 0 6px;font-size:11px;font-weight:800;letter-spacing:.09em;color:#9FB6D0}',
'.kupd-help{font-size:12.5px;line-height:1.6;color:#9FB6D0;background:rgba(53,208,232,.07);border:1px solid rgba(53,208,232,.22);border-radius:12px;padding:11px 12px}',
'.kupd-help ol{margin:6px 0 0;padding-left:18px}',
'.kupd-help li{margin:4px 0}',
'.kupd-src{margin-top:14px;font-size:11px;color:#6E88A6}',
'@media (prefers-reduced-motion:reduce){.kupd-card,.kupd-pill,.kupd-sheet,.kupd-scrim{transition:none}.kupd-hair,.kupd-dot{animation:none}}'
].join('\n');

    function styles() {
        if (document.getElementById('kupd-css')) return;
        var s = document.createElement('style');
        s.id = 'kupd-css'; s.textContent = CSS;
        document.head.appendChild(s);
    }

    function showCard() {
        if (!remote || card) return;
        styles(); hidePill();
        shownFor = remote.version;
        var wrap = document.createElement('div');
        wrap.className = 'kupd-wrap';
        wrap.innerHTML =
            '<div class="kupd-card" role="region" aria-live="polite" aria-label="Ενημέρωση εφαρμογής">' +
            '<div class="kupd-in"><div class="kupd-hair"></div>' +
            '<div class="kupd-top"><span class="kupd-badge">ΝΕΑ ΕΚΔΟΣΗ</span>' +
            '<span class="kupd-ver">' + esc(installed() || '—') + ' &rarr; <b>' + esc(remote.version) + '</b></span></div>' +
            '<p class="kupd-h">Διαθέσιμη ενημέρωση νομοθεσίας</p>' +
            '<p class="kupd-p">Πάτα «Ανανέωση τώρα». Η εφαρμογή θα φορτώσει τη νέα βάση και θα ανοίξει μόνη της.</p>' +
            '<div class="kupd-row">' +
            '<button class="kupd-btn kupd-go" type="button">Ανανέωση τώρα</button>' +
            '<button class="kupd-btn kupd-what" type="button">Τι άλλαξε</button>' +
            '<button class="kupd-btn kupd-later" type="button">Αργότερα</button>' +
            '</div></div></div>';
        document.body.appendChild(wrap);
        card = wrap;
        requestAnimationFrame(function () { wrap.querySelector('.kupd-card').classList.add('on'); });
        wrap.querySelector('.kupd-go').addEventListener('click', hardRefresh);
        wrap.querySelector('.kupd-what').addEventListener('click', openSheet);
        wrap.querySelector('.kupd-later').addEventListener('click', function () {
            ss(function () { sessionStorage.setItem(K_DISMISS, remote.version); });
            hideCard(); showPill();
        });
    }

    function hideCard() {
        if (!card) return;
        var el = card; card = null;
        var c = el.querySelector('.kupd-card');
        if (c) c.classList.remove('on');
        setTimeout(function () { el.remove(); }, 380);
    }

    function showPill() {
        if (pill) return;
        styles();
        pill = document.createElement('button');
        pill.type = 'button'; pill.className = 'kupd-pill';
        pill.setAttribute('aria-label', 'Διαθέσιμη ενημέρωση νομοθεσίας');
        pill.innerHTML = '<span class="kupd-dot"></span>Νέα έκδοση';
        pill.addEventListener('click', function () {
            ss(function () { sessionStorage.removeItem(K_DISMISS); });
            hidePill(); showCard();
        });
        document.body.appendChild(pill);
        requestAnimationFrame(function () { pill.classList.add('on'); });
    }

    function hidePill() { if (!pill) return; pill.remove(); pill = null; }

    function openSheet() {
        if (sheet) return;
        styles();
        lastFocus = document.activeElement;
        var j = remote || {};
        var list = (j.changelog || []).map(function (t) {
            return '<div class="kupd-li"><span class="kupd-bull"></span><span>' + esc(t) + '</span></div>';
        }).join('');
        var scrim = document.createElement('div');
        scrim.className = 'kupd-scrim';
        var sh = document.createElement('div');
        sh.className = 'kupd-sheet';
        sh.setAttribute('role', 'dialog');
        sh.setAttribute('aria-modal', 'true');
        sh.setAttribute('aria-label', 'Τι άλλαξε');
        sh.innerHTML =
            '<div class="kupd-sh"><h2 class="kupd-st">Τι άλλαξε' +
            (j.version ? ' &middot; ' + esc(j.version) : '') + '</h2>' +
            '<button class="kupd-x" type="button" aria-label="Κλείσιμο">&times;</button></div>' +
            '<div class="kupd-sb">' +
            (list || '<div class="kupd-li"><span>Δεν υπάρχει καταγραφή αλλαγών.</span></div>') +
            '<div class="kupd-sec">ΑΝ ΔΕΝ ΑΝΑΝΕΩΝΕΤΑΙ</div>' +
            '<div class="kupd-help">Η ανανέωση είναι αυτόματη. Αν μετά από δύο προσπάθειες η έκδοση παραμένει ίδια:' +
            '<ol><li>Κλείσε την εφαρμογή από τις πρόσφατες εφαρμογές και ξανάνοιξέ την.</li>' +
            '<li>Αν επιμένει, καθάρισε τα δεδομένα ιστοτόπου για το giadokimes.github.io στις ρυθμίσεις του browser.</li></ol>' +
            'Η εφαρμογή συνεχίζει να δουλεύει κανονικά με την τρέχουσα βάση.</div>' +
            '<div class="kupd-src">' + (j.updated ? 'Ενημέρωση: ' + esc(j.updated) : '') + '</div></div>';
        document.body.appendChild(scrim);
        document.body.appendChild(sh);
        sheet = { scrim: scrim, sh: sh };
        document.documentElement.style.overflow = 'hidden';
        requestAnimationFrame(function () { scrim.classList.add('on'); sh.classList.add('on'); });
        scrim.addEventListener('click', closeSheet);
        sh.querySelector('.kupd-x').addEventListener('click', closeSheet);
        sh.querySelector('.kupd-x').focus();
        document.addEventListener('keydown', onKey);
    }

    function onKey(e) { if (e.key === 'Escape') closeSheet(); }

    function closeSheet() {
        if (!sheet) return;
        var s = sheet; sheet = null;
        document.removeEventListener('keydown', onKey);
        document.documentElement.style.overflow = '';
        s.scrim.classList.remove('on'); s.sh.classList.remove('on');
        setTimeout(function () { s.scrim.remove(); s.sh.remove(); }, 340);
        if (lastFocus && lastFocus.focus) ss(function () { lastFocus.focus(); });
    }

    function hardRefresh() {
        if (busy || !remote) return;
        busy = true;
        var btn = card && card.querySelector('.kupd-go');
        if (btn) { btn.disabled = true; btn.textContent = 'Φόρτωση νέας βάσης…'; }
        bumpTries(remote.version);
        var stamp = Date.now();
        var reval = Promise.all(CORE.map(function (u) {
            return fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 'r=' + stamp,
                { cache: 'reload', credentials: 'same-origin' })
                .then(function () { return true; }, function () { return false; });
        }));
        var purge = (window.caches && caches.keys)
            ? caches.keys().then(function (ks) {
                return Promise.all(ks.map(function (k) { return caches.delete(k); }));
            }).catch(function () {})
            : Promise.resolve();
        Promise.all([reval, purge]).then(function () {
            if (!navigator.serviceWorker) return;
            return navigator.serviceWorker.getRegistration().then(function (reg) {
                if (!reg) return;
                if (reg.waiting) ss(function () { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); });
                return reg.unregister();
            }).catch(function () {});
        }).then(function () {
            location.replace(location.pathname + '?v=' + encodeURIComponent(remote.version) +
                '&r=' + stamp + location.hash);
        }).catch(function () { location.reload(); });
    }

    function check() {
        lastCheck = Date.now();
        fetch(VERSION_URL + '?t=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                if (!j || !j.version) return;
                remote = j;
                var inst = installed();
                if (!inst) return;
                if (cmpVer(j.version, inst) <= 0) {
                    clearTries();
                    ss(function () { sessionStorage.removeItem(K_DISMISS); });
                    shownFor = null;
                    hideCard(); hidePill();
                    return;
                }
                if (dismissed(j.version) || tries(j.version) >= MAX_TRIES) { showPill(); return; }
                if (shownFor === j.version && card) return;
                showCard();
            }).catch(function () {});
    }

    function boot() {
        if (/[?&](v|r|upd)=/.test(location.search)) {
            ss(function () { history.replaceState(null, '', location.pathname + location.hash); });
        }
        setTimeout(check, 3500);
        setInterval(check, POLL_MS);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && Date.now() - lastCheck > 30000) check();
        });
        if (navigator.serviceWorker) {
            navigator.serviceWorker.getRegistration().then(function (reg) {
                if (!reg) return;
                ss(function () { reg.update(); });
                reg.addEventListener('updatefound', function () {
                    var nw = reg.installing;
                    if (!nw) return;
                    nw.addEventListener('statechange', function () {
                        if (nw.state === 'installed' && navigator.serviceWorker.controller) check();
                    });
                });
            }).catch(function () {});
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
