// ============================================================
// tools-ui.js — Συμμάζεμα μενού για συνθήκες πεδίου (FINAL)
//
// Κάτω μενού: 4 καρτέλες ΜΕ ΕΤΙΚΕΤΕΣ (Αρχική/Αναζήτηση/Σύνοψη/Εργαλεία)
// «Εργαλεία»: πλέγμα 2×3 με έξι μεγάλους στόχους αντί 12 γραμμών
// «Αρχείο»: Ημερολόγιο + Εκκρεμότητες σε καρτέλες
// «Πληροφορίες & Ρυθμίσεις»: όλα τα δευτερεύοντα σε καρτέλες
// «Σύνοψη»: επιλεγμένα + σύνολα ανά δικαιούχο + PDF
// Κατάργηση Α–Ω ως ξεχωριστού sheet.
// Αυτόνομο — δεν πειράζει ui.js. Prefetch legal-meta για offline.
// Χωρίς MutationObserver. Χωρίς emojis.
// ============================================================

(function () {
    'use strict';

    const SHEET_Z = 10060;
    let built = false;
    let els = null;
    let legal = null;
    let openSheet = null;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(s);
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function fmt(n) {
        if (typeof window.money === 'function') return window.money(n);
        if (typeof n !== 'number') return String(n == null ? '' : n);
        return (Math.round(n * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
    }
    function toast(m) { if (typeof window.showToast === 'function') window.showToast(m); }
    function setHtml(el, h) { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } }
    function $(s) { return document.querySelector(s); }
    function catalog() {
        try { if (typeof data !== 'undefined' && Array.isArray(data)) return data; } catch (e) {}
        return [];
    }
    function selection() {
        try {
            if (typeof selectedIds === 'undefined' || !selectedIds) return [];
            return catalog().filter(function (v) { return selectedIds.has(v.id); });
        } catch (e) { return []; }
    }
    function sanctionsOf(v) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(v.suspend);
        return { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false };
    }
    function fineOf(v) {
        if (typeof window.effectiveFine === 'function') return window.effectiveFine(v);
        return v ? v.fine : 0;
    }

    // Κλήση συνάρτησης με εναλλακτικά ονόματα — ποτέ κρασάρισμα
    function call(names, arg) {
        for (let i = 0; i < names.length; i++) {
            const fn = window[names[i]];
            if (typeof fn === 'function') {
                try { fn(arg); return true; } catch (e) { return false; }
            }
        }
        toast('Η λειτουργία δεν είναι διαθέσιμη σε αυτή την έκδοση.');
        return false;
    }

    function beneficiaryOf(v) {
        if (!legal || !legal.beneficiary) return 'ota';
        const hay = String(v.article || '').toLowerCase() + ' ' + String(v.name || '').toLowerCase();
        const pub = legal.beneficiary.publicLaws || [];
        return pub.some(function (l) { return hay.indexOf(String(l).toLowerCase()) >= 0; }) ? 'dou' : 'ota';
    }
    function groupFine(list) {
        const f = list.map(function (v) { const x = fineOf(v); return typeof x === 'number' ? x : 0; })
            .filter(function (n) { return n > 0; }).sort(function (a, b) { return b - a; });
        if (!f.length) return 0;
        let t = f[0];
        for (let i = 1; i < f.length; i++) t += f[i] / 2;
        return Math.round(t * 100) / 100;
    }

    // ------------------------------------------------------------
    // ΕΙΚΟΝΙΔΙΑ
    // ------------------------------------------------------------
    const S = {
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M10 21v-6h4v6"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
        list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
        grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/></svg>',
        gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4.5-6"/><circle cx="12" cy="18" r="1.4" fill="currentColor"/></svg>',
        repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5v6h6"/><path d="M4.2 15a8.5 8.5 0 1 0 2-8.9L2 11"/></svg>',
        card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6 10h5M6 14h8"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2.5 2.5L16 9"/><rect x="3" y="3" width="18" height="18" rx="3"/></svg>',
        archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V9"/><path d="M10 13h4"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M8 7h7M8 11h7"/></svg>',
        phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h3l1.6 4-2 1.4a12 12 0 0 0 5.5 5.5l1.4-2 4 1.6v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 5.7 2 2 0 0 1 5 3.5z"/></svg>',
        bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8.5a6 6 0 1 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 14.5 18 8.5"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>',
        sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/></svg>',
        printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9V3h11v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6.5 14h11v7h-11z"/></svg>',
        doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>',
        cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/></svg>'
    };

    // ------------------------------------------------------------
    // CSS
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('tuStyles')) return;
        const s = document.createElement('style');
        s.id = 'tuStyles';
        s.textContent = [
            /* Απόκρυψη παλιών επιφανειών */
            'body.kl-tools #moreSheet{display:none!important}',
            'body.kl-tools .alpha-btn{display:none!important}',
            'body.kl-tools #alphaSheet{display:none!important}',
            'body.kl-tools .bottom-nav{display:none!important}',

            /* Κάτω μενού 4 καρτέλες με ετικέτες */
            '#tuNav{position:fixed;left:0;right:0;bottom:0;z-index:210;display:flex;background:var(--bg2,#fff);border-top:1px solid var(--border,rgba(0,0,0,.1));padding:5px 4px calc(5px + env(safe-area-inset-bottom));box-shadow:0 -4px 18px rgba(11,31,58,.1)}',
            '#tuNav button{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:54px;border:0;background:transparent;color:var(--text2,#5B6B80);font:inherit;font-size:10.5px;font-weight:800;letter-spacing:.2px;cursor:pointer;border-radius:12px;padding:4px 2px;touch-action:manipulation;position:relative}',
            '#tuNav button svg{width:22px;height:22px}',
            '#tuNav button:active{transform:scale(.94)}',
            '#tuNav button.on{color:#0B1F3A;background:rgba(217,179,108,.18)}',
            '#tuNav .badge{position:absolute;top:2px;right:calc(50% - 22px);min-width:18px;height:18px;border-radius:999px;background:#DC2626;color:#fff;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;padding:0 4px}',
            'body.kl-tools{padding-bottom:calc(70px + env(safe-area-inset-bottom))}',
            'body.kl-tools .selection-footer{bottom:calc(66px + env(safe-area-inset-bottom))!important}',
            'body.dark #tuNav,body.kl-night #tuNav{background:#0A1526;border-top-color:rgba(217,179,108,.2)}',
            'body.dark #tuNav button,body.kl-night #tuNav button{color:#C0A876}',
            'body.dark #tuNav button.on,body.kl-night #tuNav button.on{color:#F0D9A8;background:rgba(217,179,108,.16)}',

            /* Sheets */
            '.tu-ov{position:fixed;inset:0;z-index:' + SHEET_Z + ';background:rgba(4,21,46,.68);display:none;align-items:flex-end;justify-content:center}',
            '.tu-ov.on{display:flex}',
            '.tu-card{width:100%;max-width:560px;max-height:92vh;display:flex;flex-direction:column;background:var(--bg,#f4f7fb);border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 58px rgba(4,21,46,.5)}',
            '.tu-head{display:flex;align-items:center;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 60%,#2A2145);color:#fff}',
            '.tu-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2;flex:1;min-width:0}',
            '.tu-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:700;letter-spacing:.7px;color:#D9B36C}',
            '.tu-x{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center}',
            '.tu-x svg{width:18px;height:18px}',
            '.tu-body{flex:1;overflow-y:auto;padding:13px;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(0,0,0,.07)}',
            '.tu-body::-webkit-scrollbar{width:11px}',
            '.tu-body::-webkit-scrollbar-track{background:rgba(0,0,0,.06);border-radius:8px}',
            '.tu-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid transparent;background-clip:padding-box}',

            /* Πλέγμα εργαλείων 2×3 */
            '.tu-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
            '.tu-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:104px;padding:12px 8px;border-radius:16px;border:1.5px solid var(--border,rgba(0,0,0,.1));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:12.5px;font-weight:800;line-height:1.3;text-align:center;cursor:pointer;touch-action:manipulation;transition:transform .12s}',
            '.tu-tile:active{transform:scale(.96)}',
            '.tu-tile svg{width:30px;height:30px;flex:0 0 auto}',
            '.tu-tile.gold{background:linear-gradient(140deg,#F0D9A8,#D9B36C);border-color:#A8762F;color:#0B1F3A}',
            '.tu-tile.navy{background:linear-gradient(140deg,#2C4E7E,#16305A);border-color:rgba(217,179,108,.5);color:#EAF0F8}',
            '.tu-tile.blue{background:linear-gradient(140deg,#1E5AA8,#123F7A);border-color:#123F7A;color:#fff}',
            '.tu-tile.red{background:linear-gradient(140deg,#DC2626,#991B1B);border-color:#991B1B;color:#fff}',
            '.tu-tile .sub{font-size:10px;font-weight:700;opacity:.75;letter-spacing:.3px}',

            /* Καρτέλες */
            '.tu-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:9px;margin-bottom:11px;scrollbar-width:none}',
            '.tu-tabs::-webkit-scrollbar{display:none}',
            '.tu-tab{flex:0 0 auto;min-height:42px;padding:0 14px;border-radius:11px;border:1px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '.tu-tab.on{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.tu-pane{display:none}',
            '.tu-pane.on{display:block}',

            /* Γραμμές επιλογών */
            '.tu-row{display:flex;align-items:center;gap:11px;width:100%;min-height:56px;padding:10px 13px;border-radius:13px;border:1px solid var(--border,rgba(0,0,0,.08));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;text-align:left;margin-bottom:8px;touch-action:manipulation}',
            '.tu-row:active{transform:scale(.99)}',
            '.tu-row svg{width:21px;height:21px;flex:0 0 auto;color:#1E5AA8}',
            '.tu-row .tx{flex:1;min-width:0}',
            '.tu-row .tx small{display:block;font-size:11px;font-weight:600;color:var(--text2,#64748B);margin-top:2px;line-height:1.4}',
            '.tu-sect{margin:14px 0 9px;font-size:10px;font-weight:800;letter-spacing:1.1px;color:var(--text2,#5B6B80);text-transform:uppercase;border-bottom:2px solid #D9B36C;padding-bottom:5px}',
            '.tu-note{font-size:11.5px;color:var(--text2,#5B6B80);line-height:1.55;margin:10px 2px 0}',

            /* Σύνοψη */
            '.tu-sum{background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-radius:14px;padding:12px;margin-bottom:11px}',
            '.tu-sum .tot{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--border,rgba(0,0,0,.07))}',
            '.tu-sum .tot:first-child{border-top:0;padding-top:0}',
            '.tu-sum .tot span{font-size:11px;font-weight:800;letter-spacing:.5px;color:var(--text2,#5B6B80);text-transform:uppercase}',
            '.tu-sum .tot b{font-size:22px;font-weight:900;color:#DC2626;font-variant-numeric:tabular-nums;white-space:nowrap}',
            '.tu-sum .tot b.dou{color:#5B21B6}',
            '.tu-sum .meas{margin-top:9px;padding-top:9px;border-top:1px solid var(--border,rgba(0,0,0,.07));font-size:12px;font-weight:700;color:var(--text2,#42536B);line-height:1.5}',
            '.tu-item{display:flex;align-items:flex-start;gap:9px;padding:10px 0;border-top:1px solid var(--border,rgba(0,0,0,.06))}',
            '.tu-item:first-child{border-top:0}',
            '.tu-item .art{flex:0 0 auto;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;font-weight:800;background:linear-gradient(135deg,#F0D9A8,#D9B36C);color:#0B1F3A;border-radius:6px;padding:2px 7px}',
            '.tu-item .nm{flex:1;min-width:0;font-size:12.5px;font-weight:700;line-height:1.35}',
            '.tu-item .nm em{font-style:normal;display:block;font-size:11px;font-weight:600;color:var(--text2,#5B6B80);margin-top:3px}',
            '.tu-item .fn{flex:0 0 auto;font-size:14px;font-weight:900;color:#DC2626;white-space:nowrap}',
            '.tu-item .rm{flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:#B91C1C;cursor:pointer;display:grid;place-items:center}',
            '.tu-item .rm svg{width:16px;height:16px}',
            '.tu-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
            '.tu-act{flex:1 1 auto;min-height:50px;padding:0 14px;border-radius:13px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0B1F3A);font:inherit;font-size:13px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px}',
            '.tu-act svg{width:17px;height:17px}',
            '.tu-act.p{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.tu-act.d{background:rgba(220,38,38,.1);border-color:rgba(220,38,38,.4);color:#991B1B}',
            '.tu-empty{text-align:center;color:var(--text2,#5B6B80);font-size:13px;padding:26px 16px;background:var(--bg2,#fff);border:2px dashed var(--border,rgba(0,0,0,.12));border-radius:14px;line-height:1.6}',
            '.tu-pay{background:rgba(30,90,168,.08);border:1px solid rgba(30,90,168,.28);border-radius:12px;padding:11px 13px;font-size:12px;line-height:1.55;color:var(--text,#1E3A8A);margin-top:11px}',
            '.tu-pay b{display:block;font-weight:800;margin-bottom:4px}',
            '.tu-pay details{margin-top:7px}',
            '.tu-pay summary{cursor:pointer;font-size:11.5px;font-weight:700;color:#1E5AA8}',
            '.tu-pay details p{margin:6px 0 0;font-size:11.5px;color:var(--text2,#42536B)}',

            '@media(max-width:380px){.tu-tile{min-height:96px;font-size:11.5px}.tu-tile svg{width:26px;height:26px}#tuNav button{font-size:10px;min-height:50px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ------------------------------------------------------------
    // ΚΑΤΑΣΚΕΥΗ
    // ------------------------------------------------------------
    function sheet(id, title, sub) {
        const ov = document.createElement('div');
        ov.className = 'tu-ov';
        ov.id = id;
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.innerHTML =
            '<div class="tu-card">' +
            '<div class="tu-head"><div><h2>' + esc(title) + '</h2>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>' +
            '<button type="button" class="tu-x" data-tu-close aria-label="Κλείσιμο">' + S.close + '</button></div>' +
            '<div class="tu-body" data-tu-body></div></div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', function (e) {
            if (e.target === ov || (e.target.closest && e.target.closest('[data-tu-close]'))) close();
        });
        return ov;
    }

    function build() {
        if (built) return;
        built = true;
        styles();
        document.body.classList.add('kl-tools');

        const nav = document.createElement('nav');
        nav.id = 'tuNav';
        nav.setAttribute('aria-label', 'Κύρια πλοήγηση');
        nav.innerHTML =
            '<button type="button" data-tu-nav="home" class="on">' + S.home + '<span>Αρχική</span></button>' +
            '<button type="button" data-tu-nav="search">' + S.search + '<span>Αναζήτηση</span></button>' +
            '<button type="button" data-tu-nav="sum">' + S.list + '<span>Σύνοψη</span><span class="badge" data-tu-badge hidden>0</span></button>' +
            '<button type="button" data-tu-nav="tools">' + S.grid + '<span>Εργαλεία</span></button>';
        document.body.appendChild(nav);

        els = {
            nav: nav,
            badge: nav.querySelector('[data-tu-badge]'),
            tools: sheet('tuTools', 'Εργαλεία', 'ΕΞΙ ΒΑΣΙΚΑ ΓΙΑ ΤΟ ΠΕΔΙΟ'),
            archive: sheet('tuArchive', 'Αρχείο', 'ΗΜΕΡΟΛΟΓΙΟ · ΕΚΚΡΕΜΟΤΗΤΕΣ'),
            info: sheet('tuInfo', 'Πληροφορίες & Ρυθμίσεις', 'ΔΕΥΤΕΡΕΥΟΝΤΑ'),
            sum: sheet('tuSum', 'Σύνοψη βεβαίωσης', 'ΠΡΟΣ ΕΝΤΥΠΟ')
        };

        nav.addEventListener('click', onNav);
        els.tools.addEventListener('click', onTools);
        els.archive.addEventListener('click', onArchive);
        els.info.addEventListener('click', onInfo);
        els.sum.addEventListener('click', onSum);

        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openSheet) close(); });

        paintTools();
        paintArchive();
        paintInfo();
        paintBadge();
        setActiveTab('home');
    }

    // ------------------------------------------------------------
    // Πλοήγηση
    // ------------------------------------------------------------
    function setActiveTab(k) {
        if (!els) return;
        els.nav.querySelectorAll('[data-tu-nav]').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-tu-nav') === k);
        });
    }

    function onNav(e) {
        const b = e.target.closest ? e.target.closest('[data-tu-nav]') : null;
        if (!b) return;
        const k = b.getAttribute('data-tu-nav');
        if (k === 'home') {
            close();
            setActiveTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            if (typeof window.clearSearch === 'function') { try { window.clearSearch(); } catch (err) {} }
            return;
        }
        if (k === 'search') {
            close();
            setActiveTab('search');
            const inp = $('#searchInput') || $('input[type="search"]') || $('.search-input');
            if (inp) { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(function () { inp.focus(); }, 220); }
            else toast('Δεν βρέθηκε το πεδίο αναζήτησης.');
            return;
        }
        if (k === 'sum') { setActiveTab('sum'); paintSum(); show('sum'); return; }
        if (k === 'tools') { setActiveTab('tools'); show('tools'); return; }
    }

    function show(k) {
        close(true);
        const ov = els[k];
        if (!ov) return;
        ov.classList.add('on');
        openSheet = k;
        document.body.classList.add('modal-open');
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function close(keepTab) {
        ['tools', 'archive', 'info', 'sum'].forEach(function (k) { if (els && els[k]) els[k].classList.remove('on'); });
        openSheet = null;
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
        else document.body.classList.remove('modal-open');
        if (!keepTab) setActiveTab('home');
    }

    function paintBadge() {
        if (!els) return;
        const n = selection().length;
        els.badge.textContent = String(n);
        els.badge.hidden = n === 0;
    }

    // ------------------------------------------------------------
    // ΕΡΓΑΛΕΙΑ — πλέγμα 2×3
    // ------------------------------------------------------------
    function paintTools() {
        const body = els.tools.querySelector('[data-tu-body]');
        setHtml(body,
            '<div class="tu-grid">' +
            '<button type="button" class="tu-tile gold" data-tu-tool="calc">' + S.gauge + '<span>Ταχύτητα / Αλκοόλ</span><span class="sub">Υπολογισμός</span></button>' +
            '<button type="button" class="tu-tile navy" data-tu-tool="recid">' + S.repeat + '<span>Υποτροπή</span><span class="sub">2η · 3η διάπραξη</span></button>' +
            '<button type="button" class="tu-tile blue" data-tu-tool="vehicle">' + S.card + '<span>Άδεια Κυκλοφορίας</span><span class="sub">Μητρώο οχημάτων</span></button>' +
            '<button type="button" class="tu-tile red" data-tu-tool="preflight">' + S.check + '<span>Πριν φύγεις</span><span class="sub">Έλεγχος σημείου</span></button>' +
            '<button type="button" class="tu-tile" data-tu-tool="archive">' + S.archive + '<span>Αρχείο</span><span class="sub">Ημερολόγιο · Εκκρεμότητες</span></button>' +
            '<button type="button" class="tu-tile" data-tu-tool="info">' + S.info + '<span>Πληροφορίες</span><span class="sub">Νόμοι · Ρυθμίσεις</span></button>' +
            '</div>' +
            '<p class="tu-note">Οι έξι στόχοι είναι μεγάλοι για χρήση με γάντια. Όλα τα υπόλοιπα βρίσκονται στις «Πληροφορίες».</p>');
    }

    function onTools(e) {
        const b = e.target.closest ? e.target.closest('[data-tu-tool]') : null;
        if (!b) return;
        const k = b.getAttribute('data-tu-tool');
        if (k === 'archive') { paintArchive(); show('archive'); return; }
        if (k === 'info') { paintInfo(); show('info'); return; }
        close();
        if (k === 'calc') call(['openSanctionCalc', 'openCalculator']);
        else if (k === 'recid') call(['openRecidivism']);
        else if (k === 'vehicle') call(['openVehicleCheck', 'openVehicleSheet']);
        else if (k === 'preflight') call(['openPreflight', 'openPreflightSheet', 'klPreflight', 'openChecklist']);
    }

    // ------------------------------------------------------------
    // ΑΡΧΕΙΟ — δύο καρτέλες
    // ------------------------------------------------------------
    function paintArchive() {
        const body = els.archive.querySelector('[data-tu-body]');
        setHtml(body,
            '<div class="tu-tabs">' +
            '<button type="button" class="tu-tab on" data-tu-atab="ledger">Ημερολόγιο</button>' +
            '<button type="button" class="tu-tab" data-tu-atab="docket">Εκκρεμότητες</button>' +
            '</div>' +
            '<div class="tu-pane on" data-tu-apane="ledger">' +
            '<button type="button" class="tu-row" data-tu-open="ledger">' + S.book +
            '<span class="tx">Άνοιγμα ημερολογίου<small>Καταγραφές βάρδιας ανά ημέρα και σημείο</small></span></button>' +
            '<p class="tu-note">Το ημερολόγιο αφορά τη δουλειά μετά τη βεβαίωση, όχι τη στιγμή του ελέγχου.</p>' +
            '</div>' +
            '<div class="tu-pane" data-tu-apane="docket">' +
            '<button type="button" class="tu-row" data-tu-open="docket">' + S.list +
            '<span class="tx">Άνοιγμα εκκρεμοτήτων<small>Υποθέσεις που περιμένουν ενέργεια ή επίδοση</small></span></button>' +
            '<p class="tu-note">Οι εκκρεμότητες παραμένουν στη συσκευή σου. Δεν αποστέλλονται πουθενά.</p>' +
            '</div>');
    }

    function onArchive(e) {
        const t = e.target;
        const tab = t.closest ? t.closest('[data-tu-atab]') : null;
        if (tab) {
            const k = tab.getAttribute('data-tu-atab');
            els.archive.querySelectorAll('[data-tu-atab]').forEach(function (b) { b.classList.toggle('on', b === tab); });
            els.archive.querySelectorAll('[data-tu-apane]').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-tu-apane') === k); });
            return;
        }
        const op = t.closest ? t.closest('[data-tu-open]') : null;
        if (op) {
            const k = op.getAttribute('data-tu-open');
            close();
            if (k === 'ledger') call(['openLedger', 'openLedgerSheet']);
            else call(['openDocket', 'openDocketSheet']);
        }
    }

    // ------------------------------------------------------------
    // ΠΛΗΡΟΦΟΡΙΕΣ & ΡΥΘΜΙΣΕΙΣ — καρτέλες
    // ------------------------------------------------------------
    function paintInfo() {
        const body = els.info.querySelector('[data-tu-body]');
        setHtml(body,
            '<div class="tu-tabs">' +
            '<button type="button" class="tu-tab on" data-tu-itab="law">Νόμοι</button>' +
            '<button type="button" class="tu-tab" data-tu-itab="svc">Υπηρεσίες</button>' +
            '<button type="button" class="tu-tab" data-tu-itab="push">Ειδοποιήσεις</button>' +
            '<button type="button" class="tu-tab" data-tu-itab="guide">Οδηγός</button>' +
            '<button type="button" class="tu-tab" data-tu-itab="view">Εμφάνιση</button>' +
            '</div>' +

            '<div class="tu-pane on" data-tu-ipane="law">' +
            '<button type="button" class="tu-row" data-tu-do="dashboard">' + S.info +
            '<span class="tx">Πίνακας ενημέρωσης<small>Τι ισχύει τώρα και τι εκκρεμεί</small></span></button>' +
            '<button type="button" class="tu-row" data-tu-do="laws">' + S.book +
            '<span class="tx">Νομοθεσία & ενημερώσεις<small>Πηγές, ΦΕΚ, εκκρεμότητες ενσωμάτωσης</small></span></button>' +
            '<div class="tu-sect">Τρέχουσα νομική βάση</div>' +
            '<div class="tu-pay" data-tu-basis>Φόρτωση…</div>' +
            '</div>' +

            '<div class="tu-pane" data-tu-ipane="svc">' +
            '<button type="button" class="tu-row" data-tu-do="services">' + S.phone +
            '<span class="tx">Υπηρεσίες & τηλέφωνα<small>Τροχαία, ΚΤΕΟ, τελωνεία, υπηρεσίες μεταφορών</small></span></button>' +
            '<p class="tu-note">Για έκτακτη ανάγκη χρησιμοποίησε το κουμπί SOS στην κεντρική μπάρα — καλεί αμέσως.</p>' +
            '</div>' +

            '<div class="tu-pane" data-tu-ipane="push">' +
            '<button type="button" class="tu-row" data-tu-do="push">' + S.bell +
            '<span class="tx">Ειδοποιήσεις & διάγνωση<small>Ενεργοποίηση, έλεγχος συνδρομής, δοκιμαστική αποστολή</small></span></button>' +
            '<p class="tu-note">Οι ειδοποιήσεις λειτουργούν μόνο σε εγκατεστημένη εφαρμογή, όχι μέσα από Viber ή WhatsApp.</p>' +
            '</div>' +

            '<div class="tu-pane" data-tu-ipane="guide">' +
            '<button type="button" class="tu-row" data-tu-do="guide">' + S.doc +
            '<span class="tx">Οδηγός χρήσης<small>Πώς δουλεύει η εφαρμογή στο πεδίο</small></span></button>' +
            '<button type="button" class="tu-row" data-tu-do="print">' + S.printer +
            '<span class="tx">Εκτύπωση σελίδας<small>Για αρχειοθέτηση ή αναφορά</small></span></button>' +
            '<button type="button" class="tu-row" data-tu-do="privacy">' + S.info +
            '<span class="tx">Απόρρητο<small>Τι μένει στη συσκευή και τι διαβιβάζεται</small></span></button>' +
            '</div>' +

            '<div class="tu-pane" data-tu-ipane="view">' +
            '<button type="button" class="tu-row" data-tu-do="theme">' + S.sun +
            '<span class="tx">Θέμα οθόνης<small>Αυτόματο · Φωτεινό · Ήλιος · Σκούρο · Νύχτα</small></span></button>' +
            '<p class="tu-note">Το μέγεθος γραμμάτων (A− / A+) και η λειτουργία «Γρήγορο» βρίσκονται στη γραμμή ταξινόμησης της κεντρικής οθόνης.</p>' +
            '</div>');

        const basis = els.info.querySelector('[data-tu-basis]');
        if (legal && legal.basis) {
            setHtml(basis, '<b>Νομική βάση</b>' + legal.basis.map(function (b) { return '· ' + esc(b); }).join('<br>') +
                (legal.seso ? '<details><summary>ΣΕΣΟ — τι ισχύει</summary><p>' + esc(legal.seso.inForce || '') + '<br>' + esc(legal.seso.note || '') + '</p></details>' : ''));
        } else {
            setHtml(basis, '<b>Νομική βάση</b>Ν.5209/2025 (ΚΟΚ) όπως ισχύει. ΣΕΣΟ κατά ΚΥΑ 21504/2601/2007 (μεταβατικά, 114§3).');
        }
    }

    function onInfo(e) {
        const t = e.target;
        const tab = t.closest ? t.closest('[data-tu-itab]') : null;
        if (tab) {
            const k = tab.getAttribute('data-tu-itab');
            els.info.querySelectorAll('[data-tu-itab]').forEach(function (b) { b.classList.toggle('on', b === tab); });
            els.info.querySelectorAll('[data-tu-ipane]').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-tu-ipane') === k); });
            return;
        }
        const d = t.closest ? t.closest('[data-tu-do]') : null;
        if (!d) return;
        const k = d.getAttribute('data-tu-do');
        if (k === 'print') { close(); setTimeout(function () { window.print(); }, 200); return; }
        if (k === 'privacy') { close(); window.open('./privacy.html', '_blank', 'noopener'); return; }
        if (k === 'theme') {
            close();
            setTimeout(function () {
                const b = document.getElementById('klThemeBtn');
                if (b) b.click(); else toast('Το κουμπί θέματος δεν βρέθηκε.');
            }, 220);
            return;
        }
        close();
        if (k === 'dashboard') call(['openDashboard', 'openDash']);
        else if (k === 'laws') call(['openLawPanel', 'openLawAndPush', 'openLaws', 'openLawPush']);
        else if (k === 'services') call(['openServices', 'openServicesSheet']);
        else if (k === 'push') call(['openPushDoctor', 'openPushSettings', 'openPush']);
        else if (k === 'guide') call(['openGuide', 'openGuideModal', 'showGuide']);
    }

    // ------------------------------------------------------------
    // ΣΥΝΟΨΗ
    // ------------------------------------------------------------
    function paintSum() {
        const body = els.sum.querySelector('[data-tu-body]');
        const sel = selection();
        if (!sel.length) {
            setHtml(body, '<div class="tu-empty">Δεν έχεις επιλέξει παραβάσεις.<br>Πάτα το <b>+</b> σε μια κάρτα για να τη βάλεις στη σύνοψη.</div>');
            return;
        }

        let lic = 0, doc = 0, life = false, pts = 0;
        const ota = [], dou = [];
        sel.forEach(function (v) {
            const s = sanctionsOf(v);
            lic += s.licenseDays; doc += s.documentDays;
            if (s.lifeLicense) life = true;
            pts += (v.points || 0);
            (beneficiaryOf(v) === 'dou' ? dou : ota).push(v);
        });

        let html = '<div class="tu-sum">';
        if (ota.length) html += '<div class="tot"><span>Υπέρ ΟΤΑ · ' + ota.length + ' παραβάσεις</span><b>' + fmt(groupFine(ota)) + '</b></div>';
        if (dou.length) html += '<div class="tot"><span>Υπέρ Δημοσίου · ' + dou.length + ' παραβάσεις</span><b class="dou">' + fmt(groupFine(dou)) + '</b></div>';
        html += '<div class="meas">' + (life ? 'Δίπλωμα: δια βίου' : 'Δίπλωμα: ' + lic + ' ημέρες') +
            ' · Στοιχεία κυκλοφορίας: ' + doc + ' ημέρες · ΣΕΣΟ: ' + pts + ' βαθμοί</div>';
        html += '</div>';

        html += '<div class="tu-sect">Παραβάσεις προς μεταφορά στο έντυπο</div>';
        html += sel.map(function (v) {
            const s = sanctionsOf(v);
            const bits = [];
            if (s.lifeLicense) bits.push('δίπλωμα δια βίου');
            else if (s.licenseDays) bits.push('δίπλωμα ' + s.licenseDays + ' ημ.');
            if (s.documentDays) bits.push('στοιχεία ' + s.documentDays + ' ημ.');
            if (s.immobilizationDays) bits.push('ακινητοποίηση ' + s.immobilizationDays + ' ημ.');
            if (v.points) bits.push('ΣΕΣΟ ' + v.points);
            if (v.criminal) bits.push('ΠΛΗΜΜΕΛΗΜΑ');
            if (beneficiaryOf(v) === 'dou') bits.push('υπέρ Δημοσίου');
            const f = fineOf(v);
            return '<div class="tu-item">' +
                '<span class="art">' + esc(v.article) + '</span>' +
                '<span class="nm">' + esc(v.name) + (bits.length ? '<em>' + esc(bits.join(' · ')) + '</em>' : '') + '</span>' +
                '<span class="fn">' + (typeof f === 'number' ? fmt(f) : esc(f)) + '</span>' +
                '<button type="button" class="rm" data-tu-rm="' + v.id + '" aria-label="Αφαίρεση">' + S.trash + '</button>' +
                '</div>';
        }).join('');

        const pay = (legal && legal.payment) || null;
        html += '<div class="tu-pay"><b>Πληρωμή</b>' +
            (pay ? esc(pay.practice.label) + '<br>' + esc(pay.practice.note) :
                '2 μήνες · ΕΛΤΑ ή Ταμείο Δήμου') +
            (pay && pay.statutory ? '<details><summary>Νομικό πλαίσιο — ηλεκτρονική διαδικασία</summary><p>' +
                esc(pay.statutory.basis) + '<br>Προθεσμία ' + pay.statutory.months + ' μήνες, ' + esc(pay.statutory.method) +
                '. ' + esc(pay.statutory.note) + '</p></details>' : '') +
            '</div>';

        html += '<div class="tu-acts">' +
            '<button type="button" class="tu-act p" data-tu-sum="copy">' + S.doc + 'Αντιγραφή για έντυπο</button>' +
            '<button type="button" class="tu-act" data-tu-sum="pdf">' + S.printer + 'PDF</button>' +
            '<button type="button" class="tu-act d" data-tu-sum="clear">' + S.trash + 'Καθαρισμός</button>' +
            '</div>' +
            '<p class="tu-note">Το άθροισμα ανά δικαιούχο εφαρμόζει τον κανόνα 107§9: το βαρύτερο πρόστιμο προσαυξημένο κατά το ήμισυ των λοιπών. Τα μέτρα αθροίζονται κατά 106§10. Τα πρόστιμα υπέρ ΟΤΑ και υπέρ Δημοσίου δεν συμψηφίζονται.</p>';

        setHtml(body, html);
    }

    function onSum(e) {
        const t = e.target;
        const rm = t.closest ? t.closest('[data-tu-rm]') : null;
        if (rm) {
            const id = parseInt(rm.getAttribute('data-tu-rm'), 10);
            try {
                if (typeof selectedIds !== 'undefined' && selectedIds) selectedIds.delete(id);
                if (typeof window.updateSelectionUI === 'function') window.updateSelectionUI();
                if (typeof window.render === 'function') window.render();
            } catch (err) {}
            paintSum(); paintBadge();
            return;
        }
        const a = t.closest ? t.closest('[data-tu-sum]') : null;
        if (!a) return;
        const k = a.getAttribute('data-tu-sum');
        if (k === 'clear') {
            try {
                if (typeof selectedIds !== 'undefined' && selectedIds) selectedIds.clear();
                if (typeof window.updateSelectionUI === 'function') window.updateSelectionUI();
                if (typeof window.render === 'function') window.render();
            } catch (err) {}
            paintSum(); paintBadge();
            toast('Η σύνοψη καθαρίστηκε.');
            return;
        }
        if (k === 'pdf') {
            close();
            if (!call(['exportSelectedToPDF', 'exportToPDF', 'generatePDF'])) {
                setTimeout(function () { window.print(); }, 200);
            }
            return;
        }
        if (k === 'copy') copyForForm();
    }

    function copyForForm() {
        const sel = selection();
        if (!sel.length) { toast('Δεν υπάρχουν επιλεγμένες παραβάσεις.'); return; }
        const ota = sel.filter(function (v) { return beneficiaryOf(v) === 'ota'; });
        const dou = sel.filter(function (v) { return beneficiaryOf(v) === 'dou'; });
        let lic = 0, doc = 0, pts = 0, life = false;
        sel.forEach(function (v) {
            const s = sanctionsOf(v);
            lic += s.licenseDays; doc += s.documentDays; pts += (v.points || 0);
            if (s.lifeLicense) life = true;
        });
        const o = (function () {
            try { return JSON.parse(localStorage.getItem('kok_selected_ota') || 'null'); } catch (e) { return null; }
        })();
        let addr = '';
        try { addr = localStorage.getItem('kok_last_address') || ''; } catch (e) {}
        const now = new Date();
        const days = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];

        const L = [];
        if (o) L.push('ΔΗΜΟΣ / ΟΤΑ: ' + o.name + ' · ' + o.code);
        L.push('ΗΜΕΡΟΜΗΝΙΑ: ' + days[now.getDay()] + ' ' + now.toLocaleDateString('el-GR') + ' · ΩΡΑ: ' + now.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }));
        if (addr) L.push('ΣΗΜΕΙΟ: ' + addr);
        L.push('');
        L.push('Α) ΑΡΘΡΑ / ΠΡΟΣΤΙΜΑ:');
        sel.forEach(function (v) {
            const f = fineOf(v);
            L.push('  ' + v.article + ' — ' + v.name + ' — ' + (typeof f === 'number' ? fmt(f) : f) +
                (beneficiaryOf(v) === 'dou' ? ' [υπέρ Δημοσίου]' : ''));
        });
        L.push('');
        L.push('Β) ΣΕΣΟ (107): ' + (pts > 0 ? 'ΝΑΙ — ' + pts + ' βαθμοί' : 'ΟΧΙ'));
        L.push('');
        L.push('Ε) ΑΦΑΙΡΕΘΗΚΑΝ ΕΠΙ ΤΟΠΟΥ:');
        L.push('  Άδεια οδήγησης: ' + (life ? 'δια βίου' : (lic > 0 ? lic + ' ημέρες' : '—')));
        L.push('  Άδεια κυκλοφορίας + πινακίδες: ' + (doc > 0 ? doc + ' ημέρες' : '—'));
        L.push('');
        if (ota.length) L.push('ΣΥΝΟΛΟ ΥΠΕΡ ΟΤΑ (107§9): ' + fmt(groupFine(ota)));
        if (dou.length) L.push('ΣΥΝΟΛΟ ΥΠΕΡ ΔΗΜΟΣΙΟΥ: ' + fmt(groupFine(dou)));
        const cr = sel.filter(function (v) { return v.criminal; });
        if (cr.length) L.push('ΠΛΗΜΜΕΛΗΜΑ — απαιτείται δικογραφία: ' + cr.map(function (v) { return v.article; }).join(', '));

        const text = L.join('\n');
        try {
            navigator.clipboard.writeText(text).then(function () { toast('Αντιγράφηκε με τη σειρά του εντύπου.'); })
                .catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    // ------------------------------------------------------------
    // INIT
    // ------------------------------------------------------------
    function prefetchLegal() {
        fetch('./legal-meta.json', { cache: 'default' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                legal = j;
                if (els) { paintInfo(); if (openSheet === 'sum') paintSum(); }
            })
            .catch(function () {});
    }

    function init() {
        build();
        prefetchLegal();
        let queued = false;
        document.addEventListener('click', function () {
            if (queued) return;
            queued = true;
            setTimeout(function () {
                queued = false;
                paintBadge();
                if (openSheet === 'sum') paintSum();
            }, 110);
        });
        window.addEventListener('focus', paintBadge);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 520); });
    else setTimeout(init, 520);

    window.klTools = function () { build(); paintTools(); show('tools'); };
    window.klSummary = function () { build(); paintSum(); show('sum'); };
    window.klInfo = function () { build(); paintInfo(); show('info'); };
})();