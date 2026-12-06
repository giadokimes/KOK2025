// ============================================================
// law-and-push-ui.js — Νόμο-ρίλλ + Ειδοποιήσεις + Πηγές (v1)
// Αυτόνομο: δημιουργεί τα στοιχεία μόνο του, δεν πειράζει κανένα
// υπάρχον αρχείο. Προϋποθέτει ότι φορτώνονται ΠΡΙΝ από αυτό:
//   app.js  (για το `icon` και τα χρώματα/μεταβλητές)
//   push.js (για το `togglePush` / `updatePushUI`)
// ============================================================

(function () {
    'use strict';

    const LAW_META_URL = 'law-meta.json';
    let _lawMeta = null;
    let _lpStylesInjected = false;

    // ------------------------------------------------------------
    // Στυλ — εγχέονται μία φορά
    // ------------------------------------------------------------
    function injectStyles() {
        if (_lpStylesInjected || document.getElementById('lpStyles')) return;
        _lpStylesInjected = true;
        const st = document.createElement('style');
        st.id = 'lpStyles';
        st.textContent = [
            '.lp-wrap{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 12px 0}',
            '.lp-wrap-label{font-size:10px;font-weight:800;letter-spacing:.8px;color:var(--muted);text-transform:uppercase}',
            '.lp-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid transparent;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:#eef2f7;color:#0f172a}',
            '.lp-pill svg{width:12px;height:12px;flex:0 0 auto}',
            '.lp-pill.ok{background:#ecfdf5;color:#047857;border-color:#a7f3d0}',
            '.lp-pill.warn{background:#fffbeb;color:#b45309;border-color:#fde68a}',
            '.lp-pill.err{background:#fef2f2;color:#b91c1c;border-color:#fecaca}',
            'body.dark .lp-pill.ok{background:#052e1f;color:#34d399;border-color:#065f46}',
            'body.dark .lp-pill.warn{background:#3a2606;color:#fbbf24;border-color:#92400e}',
            'body.dark .lp-pill.err{background:#3a0d0d;color:#f87171;border-color:#991b1b}',
            '.lp-panel{position:fixed;inset:0;z-index:9998;background:rgba(4,21,46,.62);display:flex;align-items:flex-end;justify-content:center}',
            '.lp-panel-card{width:100%;max-width:480px;max-height:78vh;overflow-y:auto;background:var(--surface);border-top:3px solid var(--gold);border-radius:18px 18px 0 0;padding:18px 16px 24px;box-shadow:0 -10px 40px rgba(4,21,46,.35);scrollbar-width:thin;scrollbar-color:var(--gold) transparent}',
            '.lp-panel-card::-webkit-scrollbar{width:8px}',
            '.lp-panel-card::-webkit-scrollbar-thumb{background:var(--gold);border-radius:6px}',
            '.lp-panel-card::-webkit-scrollbar-track{background:transparent}',
            '.lp-panel-title{font-size:16px;font-weight:800;color:var(--ink);margin:0 0 4px}',
            '.lp-panel-sub{font-size:12px;color:var(--muted);margin:0 0 14px}',
            '.lp-block{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:10px}',
            '.lp-block h4{margin:0 0 6px;font-size:13px;font-weight:800;color:var(--ink)}',
            '.lp-block p{margin:0 0 4px;font-size:12px;line-height:1.5;color:var(--muted)}',
            '.lp-block p:last-child{margin-bottom:0}',
            '.lp-tag{display:inline-block;font-size:10px;font-weight:800;padding:2px 8px;border-radius:6px;margin-right:6px}',
            '.lp-tag.inc{background:#dcfce7;color:#166534}',
            '.lp-tag.pen{background:#fef3c7;color:#92400e}',
            '.lp-tag.par{background:#e0e7ff;color:#3730a3}',
            'body.dark .lp-tag.inc{background:#052e1f;color:#4ade80}',
            'body.dark .lp-tag.pen{background:#3a2606;color:#fbbf24}',
            'body.dark .lp-tag.par{background:#1e1b4b;color:#a5b4fc}',
            '.lp-src{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line);font-size:12px;color:var(--ink)}',
            '.lp-src:first-of-type{border-top:0}',
            '.lp-src a{color:#2563eb;font-weight:700;text-decoration:none;white-space:nowrap}',
            '.lp-src a:hover{text-decoration:underline}',
            '.lp-close{width:100%;margin-top:8px;min-height:46px;border-radius:12px;background:var(--bg);color:var(--ink);font-weight:700;font-size:14px;cursor:pointer;border:1.5px solid var(--line);font-family:inherit}'
        ].join('\n');
        document.head.appendChild(st);
    }

    function escapeText(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    // ------------------------------------------------------------
    // Κατάσταση από το law-meta.json
    // ------------------------------------------------------------
    function statusFromMeta(meta) {
        if (!meta) return { cls: 'err', txt: 'Νομοθεσία: δεν φορτώθηκε' };
        const hasBlockingPending = (meta.pending || []).some(function (p) { return p.affectsData; });
        if (hasBlockingPending) return { cls: 'warn', txt: 'Νομοθεσία: υπό επαλήθευση' };
        return { cls: 'ok', txt: 'Νομοθεσία: έως ' + (meta.incorporatedThrough || '—') };
    }

    function mountLawPill() {
        if (document.getElementById('lpWrap')) return;
        const anchor = document.querySelector('.filters-wrapper') ||
            document.querySelector('.emergency-bar') ||
            document.querySelector('header');
        if (!anchor || !anchor.parentNode) return;

        const wrap = document.createElement('div');
        wrap.className = 'lp-wrap';
        wrap.id = 'lpWrap';

        const label = document.createElement('span');
        label.className = 'lp-wrap-label';
        label.textContent = 'Ενημερότητα';

        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'lp-pill';
        pill.id = 'lpPill';
        pill.setAttribute('aria-label', 'Νομοθετική ενημερότητα — πάτα για πηγές και εκκρεμότητες');

        wrap.appendChild(label);
        wrap.appendChild(pill);
        anchor.parentNode.insertBefore(wrap, anchor);
        pill.addEventListener('click', openLawPanel);
        refreshLawPill();
    }

    function refreshLawPill() {
        const pill = document.getElementById('lpPill');
        if (!pill) return;
        const s = statusFromMeta(_lawMeta);
        pill.className = 'lp-pill ' + s.cls;
        const iconName = s.cls === 'ok' ? 'check' : (s.cls === 'warn' ? 'alertTriangle' : 'x');
        const iconSvg = (typeof icon === 'function') ? icon(iconName, '') : '';
        pill.innerHTML = iconSvg + '<span>' + escapeText(s.txt) + '</span>';
    }

    // ------------------------------------------------------------
    // Πάνελ «Πηγές & Επαλήθευση»
    // ------------------------------------------------------------
    function lpEscHandler(e) {
        if (e.key === 'Escape') closeLawPanel();
    }

    function closeLawPanel() {
        const el = document.getElementById('lpPanel');
        if (el && el.parentNode) el.parentNode.removeChild(el);
        document.removeEventListener('keydown', lpEscHandler);
        if (typeof syncModalLock === 'function') syncModalLock();
        else document.body.classList.remove('modal-open');
    }

    function openLawPanel() {
        closeLawPanel();
        injectStyles();

        const ov = document.createElement('div');
        ov.className = 'lp-panel';
        ov.id = 'lpPanel';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');

        let amendmentsHtml = '';
        let pendingHtml = '';
        let sourcesHtml = '';
        let baseLine = '—';

        if (_lawMeta) {
            if (_lawMeta.base) baseLine = (_lawMeta.base.law || '') + ' — ' + (_lawMeta.base.fek || '');

            (Array.isArray(_lawMeta.amendments) ? _lawMeta.amendments : []).forEach(function (a) {
                const st = a.status || 'partial';
                const tagCls = st === 'incorporated' ? 'inc' : (st === 'pending' ? 'pen' : 'par');
                const tagTxt = st === 'incorporated' ? 'ΕΝΣΩΜΑΤΩΜΕΝΟ' : (st === 'pending' ? 'ΕΚΚΡΕΜΕΙ' : 'ΜΕΡΙΚΟ');
                amendmentsHtml += '<div class="lp-block">' +
                    '<h4><span class="lp-tag ' + tagCls + '">' + tagTxt + '</span>ν. ' +
                    escapeText(a.law || '') + ' — ' + escapeText(a.fek || '') + '</h4>' +
                    '<p>' + escapeText(a.topic || '') + '</p>' +
                    '</div>';
            });

            const pending = Array.isArray(_lawMeta.pending) ? _lawMeta.pending : [];
            if (pending.length) {
                pendingHtml = '<div class="lp-block"><h4>Εκκρεμότητες επαλήθευσης</h4>';
                pending.forEach(function (p) {
                    pendingHtml += '<p>• ' + escapeText(p.item || '') +
                        (p.reason ? ' — ' + escapeText(p.reason) : '') + '</p>';
                });
                pendingHtml += '</div>';
            }

            const src = _lawMeta.sources || {};
            const groups = [
                { key: 'official', title: 'Επίσημες πηγές' },
                { key: 'codified', title: 'Κωδικοποιημένα κείμενα' },
                { key: 'reference', title: 'Αναφορά / διασταύρωση' }
            ];
            groups.forEach(function (g) {
                const arr = Array.isArray(src[g.key]) ? src[g.key] : [];
                if (!arr.length) return;
                sourcesHtml += '<div class="lp-block"><h4>' + g.title + '</h4>';
                arr.forEach(function (s) {
                    const href = s.url || (s.urlPattern ? s.urlPattern.replace('{NNN}', '1') : '');
                    sourcesHtml += '<div class="lp-src"><span>' + escapeText(s.name || '') + '</span>' +
                        (href ? '<a href="' + escapeText(href) + '" target="_blank" rel="noopener">Άνοιγμα</a>' : '') +
                        '</div>';
                });
                sourcesHtml += '</div>';
            });
        } else {
            pendingHtml = '<div class="lp-block"><p>Δεν φορτώθηκε το αρχείο `law-meta.json`. Βεβαιώσου ότι υπάρχει στη ρίζα του repository.</p></div>';
        }

        ov.innerHTML =
            '<div class="lp-panel-card">' +
            '<h3 class="lp-panel-title">Νομοθετική ενημερότητα & Πηγές</h3>' +
            '<p class="lp-panel-sub">Βασικός νόμος: ' + escapeText(baseLine) + '</p>' +
            amendmentsHtml +
            pendingHtml +
            sourcesHtml +
            '<button type="button" class="lp-close" data-lp-close>Κλείσιμο</button>' +
            '</div>';

        document.body.appendChild(ov);
        ov.addEventListener('click', function (e) {
            if (e.target === ov) { closeLawPanel(); return; }
            if (e.target.closest && e.target.closest('[data-lp-close]')) closeLawPanel();
        });
        document.addEventListener('keydown', lpEscHandler);
        document.body.classList.add('modal-open');
    }

    // ------------------------------------------------------------
    // Κουμπί ειδοποιήσεων στο «Περισσότερα»
    // ------------------------------------------------------------
    function mountPushRow() {
        if (document.getElementById('pushToggleBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'pushToggleBtn';
        btn.setAttribute('onclick', 'togglePush()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>' +
            '<span id="pushToggleLabel">Ειδοποιήσεις νομοθεσίας</span>';

        let inserted = false;
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        for (let i = 0; i < rows.length; i++) {
            const t = (rows[i].textContent || '');
            if (/Οδηγός χρήσης|Εγκατάσταση|Εκτύπωση/.test(t)) {
                sheet.insertBefore(btn, rows[i]);
                inserted = true;
                break;
            }
        }
        if (!inserted) sheet.appendChild(btn);

        if (typeof updatePushUI === 'function') updatePushUI();
    }

    // ------------------------------------------------------------
    // Εκκίνηση
    // ------------------------------------------------------------
    async function init() {
        injectStyles();
        try {
            const res = await fetch(LAW_META_URL, { cache: 'no-cache' });
            if (res.ok) _lawMeta = await res.json();
            else _lawMeta = null;
        } catch (e) {
            _lawMeta = null;
        }
        mountLawPill();
        mountPushRow();
        refreshLawPill();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        setTimeout(init, 200);
    }
})();