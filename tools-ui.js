// ============================================================
// tools-ui.js — Μενού πεδίου, Αναζήτηση, Ρυθμίσεις (v6, FINAL)
// Κάτω μπάρα: Αρχική / Αναζήτηση / Σύνοψη / Εργαλεία.
// Πληροφορίες & Ρυθμίσεις → Ρυθμίσεις · Νόμοι · Υπηρεσίες ·
// Ειδοποιήσεις · Οδηγός · Σχετικά (branding + copyright).
// ============================================================

(function () {
    'use strict';

    const SHEET_Z = 10060;
    const RECENT_KEY = 'kok_recent_searches';
    const AUTHOR = 'Σιάκος Φιλάρετος';
    const APPNAME = 'ΚΟΚ Τσέπης';
    let built = false, els = null, legal = null, openSheet = null, infoTab = 'set';
    let sq = '', scat = 'all', searchTimer = null;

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
    function nz(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/ς/g, 'σ').replace(/\s+/g, ' ').trim();
    }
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
    function isSel(id) { try { return selectedIds.has(id); } catch (e) { return false; } }
    function sanctionsOf(v) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(v.suspend);
        return { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false };
    }
    function fineOf(v) {
        if (typeof window.effectiveFine === 'function') return window.effectiveFine(v);
        return v ? v.fine : 0;
    }
    function metaFor(v) {
        if (typeof window.klMetaFor === 'function') { try { return window.klMetaFor(v) || {}; } catch (e) {} }
        return {};
    }
    function beneficiaryOf(v) {
        if (typeof window.klBeneficiary === 'function') { try { return window.klBeneficiary(v); } catch (e) {} }
        if (!legal || !legal.beneficiary) return 'ota';
        const hay = String(v.article || '').toLowerCase() + ' ' + String(v.name || '').toLowerCase();
        return (legal.beneficiary.publicLaws || []).some(function (l) { return hay.indexOf(String(l).toLowerCase()) >= 0; }) ? 'dou' : 'ota';
    }
    function brand() {
        if (typeof window.klBrand === 'function') { try { return window.klBrand(); } catch (e) {} }
        return { app: APPNAME, author: AUTHOR, version: '', installed: false, canInstall: false };
    }
    function mark() {
        if (typeof window.klMark === 'function') { try { return window.klMark(); } catch (e) {} }
        return '<svg viewBox="0 0 32 32"><path d="M16 2.2l11.9 6.9v13.8L16 29.8 4.1 22.9V9.1z" fill="#D9B36C" stroke="#8A6D33" stroke-width="1.4"/><circle cx="16" cy="16" r="2.6" fill="#0B1F3A"/></svg>';
    }
    function call(names, arg) {
        for (let i = 0; i < names.length; i++) {
            const fn = window[names[i]];
            if (typeof fn === 'function') { try { fn(arg); return true; } catch (e) { return false; } }
        }
        toast('Η λειτουργία δεν είναι διαθέσιμη σε αυτή την έκδοση.');
        return false;
    }
    function groupFine(list) {
        const f = list.map(function (v) { const x = fineOf(v); return typeof x === 'number' ? x : 0; })
            .filter(function (n) { return n > 0; }).sort(function (a, b) { return b - a; });
        if (!f.length) return 0;
        let t = f[0];
        for (let i = 1; i < f.length; i++) t += f[i] / 2;
        return Math.round(t * 100) / 100;
    }
    function toggleSel(id) {
        if (typeof window.toggleSelection === 'function') { try { window.toggleSelection(id); return; } catch (e) {} }
        try {
            if (selectedIds.has(id)) selectedIds.delete(id); else selectedIds.add(id);
            if (typeof window.updateSelectionUI === 'function') window.updateSelectionUI();
            if (typeof window.render === 'function') window.render();
        } catch (e) {}
    }

    const QUICK = ['ΚΤΕΟ', 'Αλκοόλ', 'Κράνος', 'Ζώνη', 'ΑμεΑ', 'Ταχύτητα', 'Κινητό', 'STOP',
        'Ερυθρός', 'Ανασφάλιστο', 'Πινακίδες', 'Φορτηγά', 'ΕΠΗΟ', 'Υποτροπή', 'ΛΕΑ', 'Φώτα', 'Διάβαση', 'Άδεια'];
    const CATS = [
        { id: 'all', label: 'Όλες' }, { id: 'στάθμευση', label: 'Στάθμευση' }, { id: 'σήμανση', label: 'Σήμανση' },
        { id: 'κίνηση', label: 'Κίνηση' }, { id: 'ταχύτητα', label: 'Ταχύτητα' }, { id: 'αλκοόλ', label: 'Αλκοόλ' },
        { id: 'ασφάλεια', label: 'Ασφάλεια' }, { id: 'δίκυκλα', label: 'Δίκυκλα' }, { id: 'ΕΠΗΟ', label: 'ΕΠΗΟ' },
        { id: 'φορτηγά', label: 'Φορτηγά' }, { id: 'έγγραφα', label: 'Έγγραφα' }, { id: 'υποτροπή', label: 'Υποτροπή' }
    ];

    const VIEW_FALLBACK = {
        theme: 'auto', scale: 1, fast: false, sort: 'frequent', scaleMin: 0.85, scaleMax: 1.6,
        themes: [
            { id: 'auto', label: 'Αυτόματο', hint: 'Ακολουθεί το σύστημα' },
            { id: 'light', label: 'Φωτεινό', hint: 'Εσωτερικό, συννεφιά' },
            { id: 'sun', label: 'Ήλιος', hint: 'Μέγιστη αντίθεση στον ήλιο' },
            { id: 'dark', label: 'Σκούρο', hint: 'Βράδυ, χαμηλός φωτισμός' },
            { id: 'night', label: 'Νύχτα', hint: 'Χωρίς λευκές αναλαμπές' }
        ]
    };
    function view() {
        try { if (typeof window.klGetView === 'function') return window.klGetView(); } catch (e) {}
        return VIEW_FALLBACK;
    }

    const S = {
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M10 21v-6h4v6"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
        list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
        grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/></svg>',
        gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4.5-6"/><circle cx="12" cy="18" r="1.4" fill="currentColor"/></svg>',
        repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5v6h6"/><path d="M4.2 15a8.5 8.5 0 1 0 2-8.9L2 11"/></svg>',
        card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6 10h5M6 14h8"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2.5 2.5L16 9"/><rect x="3" y="3" width="18" height="18" rx="3"/></svg>',
        book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M8 7h7M8 11h7"/></svg>',
        folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A2 2 0 0 1 5 5.5h3.8l2 2.5H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h3l1.6 4-2 1.4a12 12 0 0 0 5.5 5.5l1.4-2 4 1.6v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 5.7 2 2 0 0 1 5 3.5z"/></svg>',
        bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8.5a6 6 0 1 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 14.5 18 8.5"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>',
        sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
        printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9V3h11v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6.5 14h11v7h-11z"/></svg>',
        doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/></svg>',
        chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
        undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5v6h6"/><path d="M5.2 15a8 8 0 1 0 1.9-8.4L3 11"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
        ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>',
        star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z"/></svg>',
        bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9.5 17H2.5z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor"/></svg>',
        clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
        target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
        down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>',
        link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
        shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8.2-8 9-4.5-.8-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>'
    };

    function styles() {
        if (document.getElementById('tuStyles')) return;
        const s = document.createElement('style');
        s.id = 'tuStyles';
        s.textContent = [
            'body.kl-tools #moreSheet{display:none!important}',
            'body.kl-tools .alpha-btn{display:none!important}',
            'body.kl-tools #alphaSheet{display:none!important}',
            'body.kl-tools .bottom-nav{display:none!important}',

            '#tuNav{position:fixed;left:0;right:0;bottom:0;z-index:210;display:flex;background:var(--bg2,#fff);border-top:1px solid var(--border,rgba(0,0,0,.1));padding:5px 4px calc(5px + env(safe-area-inset-bottom));box-shadow:0 -4px 18px rgba(11,31,58,.1)}',
            '#tuNav button{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:54px;border:0;background:transparent;color:var(--text2,#5B6B80);font:inherit;font-size:10.5px;font-weight:800;letter-spacing:.2px;cursor:pointer;border-radius:12px;padding:4px 2px;touch-action:manipulation;position:relative}',
            '#tuNav button svg{width:23px;height:23px}',
            '#tuNav button:active{transform:scale(.94)}',
            '#tuNav button.on{color:#0B1F3A;background:rgba(217,179,108,.18)}',
            '#tuNav .badge{position:absolute;top:1px;right:calc(50% - 23px);min-width:18px;height:18px;border-radius:999px;background:#DC2626;color:#fff;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;padding:0 4px}',
            '#tuNav .dot{position:absolute;top:5px;right:calc(50% - 19px);width:9px;height:9px;border-radius:50%;background:#D9B36C;box-shadow:0 0 0 2px var(--bg2,#fff)}',
            'body.kl-tools{padding-bottom:calc(70px + env(safe-area-inset-bottom))}',
            'body.kl-tools .selection-footer{bottom:calc(66px + env(safe-area-inset-bottom))!important}',
            'body.kl-tools #klBrand{margin-bottom:96px}',
            'body.dark #tuNav,body.kl-night #tuNav{background:#0A1526;border-top-color:rgba(217,179,108,.2)}',
            'body.dark #tuNav button,body.kl-night #tuNav button{color:#C0A876}',
            'body.dark #tuNav button.on,body.kl-night #tuNav button.on{color:#F0D9A8;background:rgba(217,179,108,.16)}',
            'body.dark #tuNav .dot,body.kl-night #tuNav .dot{box-shadow:0 0 0 2px #0A1526}',

            '.tu-ov{position:fixed;inset:0;z-index:' + SHEET_Z + ';background:rgba(4,21,46,.68);display:none;align-items:flex-end;justify-content:center}',
            '.tu-ov.on{display:flex}',
            '.tu-card{width:100%;max-width:560px;max-height:94vh;display:flex;flex-direction:column;background:var(--bg,#f4f7fb);border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 58px rgba(4,21,46,.5)}',
            '.tu-head{display:flex;align-items:center;gap:10px;padding:13px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 60%,#2A2145);color:#fff}',
            '.tu-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2;flex:1;min-width:0}',
            '.tu-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:700;letter-spacing:.7px;color:#D9B36C}',
            '.tu-x{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center}',
            '.tu-x svg{width:18px;height:18px}',
            '.tu-body{flex:1;overflow-y:auto;padding:13px;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(0,0,0,.07)}',
            '.tu-body::-webkit-scrollbar{width:11px}',
            '.tu-body::-webkit-scrollbar-track{background:rgba(0,0,0,.06);border-radius:8px}',
            '.tu-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid transparent;background-clip:padding-box}',
            '.tu-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',

            '.tu-sbox{position:sticky;top:-13px;z-index:3;margin:-13px -13px 11px;padding:12px 13px 10px;background:var(--bg,#f4f7fb);border-bottom:1px solid var(--border,rgba(0,0,0,.08))}',
            '.tu-sfield{display:flex;align-items:center;gap:9px;height:54px;padding:0 12px;border-radius:14px;border:2px solid #D9B36C;background:var(--bg2,#fff);box-shadow:0 3px 12px rgba(11,31,58,.1)}',
            '.tu-sfield svg{width:21px;height:21px;flex:0 0 auto;color:#A8762F}',
            '.tu-sfield input{flex:1;min-width:0;height:100%;border:0;background:transparent;color:var(--text,#0B1F3A);font:inherit;font-size:16px;font-weight:700}',
            '.tu-sfield input:focus{outline:0}',
            '.tu-sfield input::placeholder{color:var(--muted,#94A3B8);font-weight:600}',
            '.tu-clr{flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:0;background:var(--surface2,rgba(0,0,0,.06));color:var(--text2,#475569);cursor:pointer;display:grid;place-items:center}',
            '.tu-clr svg{width:15px;height:15px}',
            '.tu-chipsrow{display:flex;gap:6px;overflow-x:auto;margin-top:9px;padding-bottom:3px;scrollbar-width:none}',
            '.tu-chipsrow::-webkit-scrollbar{display:none}',
            '.tu-qk{flex:0 0 auto;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--border,rgba(0,0,0,.12));background:var(--bg2,#fff);color:var(--text2,#475569);font:inherit;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '.tu-qk.on{background:linear-gradient(135deg,#0B1F3A,#1B3A63);border-color:#D9B36C;color:#F0D9A8}',
            '.tu-cats{display:flex;gap:6px;overflow-x:auto;margin-top:7px;padding-bottom:3px;scrollbar-width:none}',
            '.tu-cats::-webkit-scrollbar{display:none}',
            '.tu-ct{flex:0 0 auto;min-height:34px;padding:0 11px;border-radius:9px;border:1px solid var(--border,rgba(0,0,0,.1));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#5B6B80);font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '.tu-ct.on{background:#D9B36C;border-color:#A8762F;color:#0B1F3A}',
            '.tu-smeta{display:flex;align-items:center;gap:9px;margin-top:9px}',
            '.tu-smeta .cnt{flex:1;min-width:0;font-size:11.5px;font-weight:800;color:var(--text2,#5B6B80)}',
            '.tu-smeta .cnt b{color:#DC2626;font-size:14px}',
            '.tu-apply{flex:0 0 auto;min-height:38px;padding:0 13px;border-radius:10px;border:1.5px solid #A8762F;background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A;font:inherit;font-size:12px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px}',
            '.tu-apply svg{width:15px;height:15px}',
            '.tu-res{display:flex;align-items:flex-start;gap:10px;width:100%;padding:11px 12px;margin-bottom:8px;border-radius:13px;border:1px solid var(--border,rgba(0,0,0,.08));background:var(--bg2,#fff);text-align:left;font:inherit;cursor:pointer;touch-action:manipulation;transition:transform .1s}',
            '.tu-res:active{transform:scale(.99)}',
            '.tu-res.sel{border-color:#0B1F3A;box-shadow:inset 3px 0 0 #0B1F3A}',
            '.tu-res.crim{border-left:4px solid #7F1D1D}',
            '.tu-res .bd{flex:1;min-width:0}',
            '.tu-res .art{display:inline-block;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;font-weight:800;background:linear-gradient(135deg,#F0D9A8,#D9B36C);color:#0B1F3A;border-radius:6px;padding:2px 7px;margin-bottom:4px}',
            '.tu-res .nm{font-size:13px;font-weight:700;line-height:1.35;color:var(--text,#0F172A)}',
            '.tu-res .mt{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}',
            '.tu-res .tg{font-size:10px;font-weight:800;padding:2px 7px;border-radius:6px;border:1px solid transparent;white-space:nowrap}',
            '.tu-res .tg.l{background:rgba(220,38,38,.12);color:#9F1239;border-color:rgba(220,38,38,.3)}',
            '.tu-res .tg.d{background:rgba(124,58,237,.12);color:#5B21B6;border-color:rgba(124,58,237,.3)}',
            '.tu-res .tg.p{background:rgba(30,90,168,.12);color:#1E3A8A;border-color:rgba(30,90,168,.3)}',
            '.tu-res .tg.i{background:rgba(217,119,6,.14);color:#92400E;border-color:rgba(217,119,6,.32)}',
            '.tu-res .tg.c{background:#7F1D1D;color:#fff}',
            '.tu-res .tg.u{background:rgba(124,58,237,.16);color:#4C1D95;border-color:rgba(124,58,237,.36)}',
            '.tu-res .tg.n{background:rgba(22,163,74,.12);color:#15803D;border-color:rgba(22,163,74,.3)}',
            'body.dark .tu-res .tg.l,body.kl-night .tu-res .tg.l{color:#FCA5A5}',
            'body.dark .tu-res .tg.d,body.kl-night .tu-res .tg.d{color:#C4B5FD}',
            'body.dark .tu-res .tg.p,body.kl-night .tu-res .tg.p{color:#93C5FD}',
            'body.dark .tu-res .tg.i,body.kl-night .tu-res .tg.i{color:#FCD34D}',
            'body.dark .tu-res .tg.n,body.kl-night .tu-res .tg.n{color:#86EFAC}',
            'body.dark .tu-res .tg.u,body.kl-night .tu-res .tg.u{color:#C4B5FD}',
            '.tu-res .rt{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:7px}',
            '.tu-res .fn{font-size:16px;font-weight:900;color:#DC2626;white-space:nowrap;line-height:1}',
            '.tu-add{width:40px;height:40px;border-radius:11px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);cursor:pointer;display:grid;place-items:center}',
            '.tu-add svg{width:19px;height:19px}',
            '.tu-add.on{background:linear-gradient(135deg,#0B1F3A,#1B3A63);border-color:#0B1F3A;color:#fff}',
            '.tu-mark{background:rgba(217,179,108,.45);border-radius:3px;padding:0 1px}',
            '.tu-empty{text-align:center;color:var(--text2,#5B6B80);font-size:13px;padding:26px 16px;background:var(--bg2,#fff);border:2px dashed var(--border,rgba(0,0,0,.12));border-radius:14px;line-height:1.6}',
            '.tu-sect{margin:15px 0 9px;font-size:10px;font-weight:800;letter-spacing:1.1px;color:var(--text2,#5B6B80);text-transform:uppercase;border-bottom:2px solid #D9B36C;padding-bottom:5px;display:flex;align-items:center;gap:8px}',
            '.tu-sect:first-child{margin-top:0}',
            '.tu-sect .sp{flex:1}',
            '.tu-sect button{border:0;background:transparent;color:#B91C1C;font:inherit;font-size:10px;font-weight:800;letter-spacing:.4px;cursor:pointer;text-transform:none}',
            '.tu-rec{display:flex;flex-wrap:wrap;gap:6px}',
            '.tu-rc{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--border,rgba(0,0,0,.1));background:var(--bg2,#fff);color:var(--text2,#475569);font:inherit;font-size:12px;font-weight:700;cursor:pointer}',
            '.tu-rc svg{width:13px;height:13px;opacity:.6}',
            '.tu-note{font-size:11.5px;color:var(--text2,#5B6B80);line-height:1.55;margin:10px 2px 0}',

            '.tu-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
            '.tu-tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:112px;padding:12px 8px;border-radius:16px;border:1.5px solid var(--border,rgba(0,0,0,.1));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:13px;font-weight:800;line-height:1.3;text-align:center;cursor:pointer;touch-action:manipulation;transition:transform .12s}',
            '.tu-tile:active{transform:scale(.96)}',
            '.tu-tile svg{width:32px;height:32px;flex:0 0 auto}',
            '.tu-tile.gold{background:linear-gradient(140deg,#F0D9A8,#D9B36C);border-color:#A8762F;color:#0B1F3A}',
            '.tu-tile.navy{background:linear-gradient(140deg,#2C4E7E,#16305A);border-color:rgba(217,179,108,.5);color:#EAF0F8}',
            '.tu-tile.blue{background:linear-gradient(140deg,#1E5AA8,#123F7A);border-color:#123F7A;color:#fff}',
            '.tu-tile.red{background:linear-gradient(140deg,#DC2626,#991B1B);border-color:#991B1B;color:#fff}',
            '.tu-tile .sub{font-size:10px;font-weight:700;opacity:.75;letter-spacing:.3px}',
            '.tu-wide{display:flex;align-items:center;gap:11px;width:100%;min-height:58px;margin-top:10px;padding:10px 14px;border-radius:14px;border:1.5px solid var(--border,rgba(0,0,0,.1));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:13.5px;font-weight:800;cursor:pointer;text-align:left;touch-action:manipulation}',
            '.tu-wide:active{transform:scale(.99)}',
            '.tu-wide svg{width:22px;height:22px;flex:0 0 auto;color:#1E5AA8}',
            '.tu-wide .tx{flex:1;min-width:0}',
            '.tu-wide .tx small{display:block;font-size:11px;font-weight:600;color:var(--text2,#64748B);margin-top:2px}',
            '.tu-wide .cv{width:16px;height:16px;flex:0 0 auto;color:var(--muted,#94A3B8)}',
            '.tu-hint{margin-top:12px;padding:11px 13px;border-radius:12px;background:rgba(30,90,168,.08);border:1px solid rgba(30,90,168,.25);font-size:11.5px;line-height:1.55;color:var(--text,#1E3A8A)}',
            '.tu-hint b{display:block;font-weight:800;margin-bottom:4px}',

            '.tu-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:9px;margin-bottom:11px;scrollbar-width:none}',
            '.tu-tabs::-webkit-scrollbar{display:none}',
            '.tu-tab{flex:0 0 auto;min-height:42px;padding:0 14px;border-radius:11px;border:1px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '.tu-tab.on{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.tu-pane{display:none}',
            '.tu-pane.on{display:block}',
            '.tu-row{display:flex;align-items:center;gap:11px;width:100%;min-height:56px;padding:10px 13px;border-radius:13px;border:1px solid var(--border,rgba(0,0,0,.08));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;text-align:left;margin-bottom:8px;touch-action:manipulation}',
            '.tu-row:active{transform:scale(.99)}',
            '.tu-row svg{width:21px;height:21px;flex:0 0 auto;color:#1E5AA8}',
            '.tu-row .tx{flex:1;min-width:0}',
            '.tu-row .tx small{display:block;font-size:11px;font-weight:600;color:var(--text2,#64748B);margin-top:2px;line-height:1.4}',

            '.tu-themes{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
            '.tu-th{display:flex;flex-direction:column;gap:3px;min-height:66px;padding:10px 12px;border-radius:13px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:13px;font-weight:800;cursor:pointer;text-align:left;touch-action:manipulation;transition:transform .12s}',
            '.tu-th:active{transform:scale(.97)}',
            '.tu-th small{font-size:10.5px;font-weight:600;color:var(--text2,#64748B);line-height:1.35}',
            '.tu-th.on{background:linear-gradient(140deg,#0B1F3A,#1B3A63);border-color:#D9B36C;color:#F0D9A8}',
            '.tu-th.on small{color:#B9CBE2}',
            '.tu-th.wide{grid-column:1 / -1}',
            '.tu-size{display:flex;align-items:center;gap:9px}',
            '.tu-sq{flex:0 0 auto;width:54px;height:54px;border-radius:14px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:17px;font-weight:900;cursor:pointer;display:grid;place-items:center;touch-action:manipulation}',
            '.tu-sq:active{transform:scale(.94)}',
            '.tu-sq:disabled{opacity:.35;cursor:not-allowed}',
            '.tu-sizeval{flex:1;min-width:0;text-align:center}',
            '.tu-sizeval b{display:block;font-size:26px;font-weight:900;color:#0B1F3A;line-height:1;font-variant-numeric:tabular-nums}',
            '.tu-sizeval span{display:block;font-size:10px;font-weight:800;letter-spacing:.7px;color:var(--text2,#5B6B80);text-transform:uppercase;margin-top:4px}',
            'body.dark .tu-sizeval b,body.kl-night .tu-sizeval b{color:#F0D9A8}',
            '.tu-range{-webkit-appearance:none;appearance:none;width:100%;height:34px;background:transparent;margin-top:8px;cursor:pointer}',
            '.tu-range::-webkit-slider-runnable-track{height:10px;border-radius:6px;background:linear-gradient(90deg,#1E5AA8,#D9B36C,#DC2626)}',
            '.tu-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:28px;height:28px;border-radius:50%;background:#fff;border:3px solid #0B1F3A;margin-top:-9px;box-shadow:0 2px 8px rgba(11,31,58,.35)}',
            '.tu-range::-moz-range-track{height:10px;border-radius:6px;background:linear-gradient(90deg,#1E5AA8,#D9B36C,#DC2626)}',
            '.tu-range::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#fff;border:3px solid #0B1F3A;box-shadow:0 2px 8px rgba(11,31,58,.35)}',
            '.tu-ticks{display:flex;justify-content:space-between;font-size:10px;font-weight:700;color:var(--muted,#94A3B8);margin-top:-2px}',
            '.tu-toggle{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:11px 13px;border-radius:13px;border:1.5px solid var(--border,rgba(0,0,0,.1));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;cursor:pointer;text-align:left;touch-action:manipulation}',
            '.tu-toggle svg.ic{width:22px;height:22px;flex:0 0 auto;color:#D97706}',
            '.tu-toggle .tx{flex:1;min-width:0;font-size:13.5px;font-weight:800}',
            '.tu-toggle .tx small{display:block;font-size:11px;font-weight:600;color:var(--text2,#64748B);margin-top:3px;line-height:1.4}',
            '.tu-sw{flex:0 0 auto;width:54px;height:32px;border-radius:999px;background:var(--surface2,rgba(0,0,0,.14));border:1.5px solid var(--border,rgba(0,0,0,.14));position:relative;transition:background .18s}',
            '.tu-sw i{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3);transition:transform .18s}',
            '.tu-toggle.on .tu-sw{background:linear-gradient(135deg,#16A34A,#15803D);border-color:#15803D}',
            '.tu-toggle.on .tu-sw i{transform:translateX(22px)}',
            '.tu-preview{border:1.5px solid var(--border,rgba(0,0,0,.1));border-radius:14px;background:var(--card-bg,var(--bg2,#fff));padding:11px 13px;margin-top:9px}',
            '.tu-preview .p1{display:flex;align-items:flex-start;gap:10px}',
            '.tu-preview .p1 .l{flex:1;min-width:0}',
            '.tu-preview .art{display:inline-block;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:calc(13.5px * var(--kl-scale,1));font-weight:800;color:#0B1F3A;background:linear-gradient(135deg,#F0D9A8,#D9B36C);border-radius:7px;padding:2px 8px;margin-bottom:4px}',
            '.tu-preview .ttl{font-size:calc(14.5px * var(--kl-scale,1));font-weight:700;line-height:1.3;color:var(--text,#0F172A)}',
            '.tu-preview .fine{flex:0 0 auto;font-size:calc(27px * var(--kl-scale,1));font-weight:900;color:#DC2626;line-height:1;white-space:nowrap}',
            '.tu-preview .chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}',
            '.tu-preview .pc{display:inline-flex;align-items:center;gap:5px;font-size:calc(11.5px * var(--kl-scale,1));font-weight:800;padding:4px 9px;border-radius:8px;border:1px solid transparent;white-space:nowrap;line-height:1.2}',
            '.tu-preview .pc svg{width:13px;height:13px}',
            '.tu-preview .pc.a{background:rgba(220,38,38,.13);color:#9F1239;border-color:rgba(220,38,38,.34)}',
            '.tu-preview .pc.b{background:rgba(30,90,168,.13);color:#1E3A8A;border-color:rgba(30,90,168,.32)}',
            'body.dark .tu-preview .pc.a,body.kl-night .tu-preview .pc.a{color:#FCA5A5}',
            'body.dark .tu-preview .pc.b,body.kl-night .tu-preview .pc.b{color:#93C5FD}',
            '.tu-preview .att{display:flex;align-items:center;gap:7px;margin-top:8px;min-height:34px;padding:0 11px;border-radius:10px;border:1.5px solid rgba(220,38,38,.55);background:linear-gradient(120deg,rgba(220,38,38,.12),rgba(217,119,6,.1));color:#7F1D1D;font-size:calc(11px * var(--kl-scale,1));font-weight:900;letter-spacing:.9px}',
            '.tu-preview .att svg{width:15px;height:15px;color:#DC2626}',
            'body.dark .tu-preview .att,body.kl-night .tu-preview .att{color:#FCA5A5}',
            '.tu-reset{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;margin-top:14px;border-radius:13px;border:1.5px solid rgba(220,38,38,.4);background:rgba(220,38,38,.08);color:#991B1B;font:inherit;font-size:13px;font-weight:800;cursor:pointer}',
            '.tu-reset svg{width:17px;height:17px}',
            'body.dark .tu-reset,body.kl-night .tu-reset{color:#FCA5A5}',

            /* ΣΧΕΤΙΚΑ */
            '.tu-about{display:flex;flex-direction:column;align-items:center;text-align:center;padding:22px 16px 18px;border-radius:16px;background:linear-gradient(160deg,#0B1F3A,#173257 58%,#2A2145);border:1.5px solid rgba(217,179,108,.45);color:#fff}',
            '.tu-about .lg{width:64px;height:64px;margin-bottom:12px}',
            '.tu-about .lg svg{width:64px;height:64px;display:block}',
            '.tu-about h3{margin:0;font-size:20px;font-weight:900;letter-spacing:.4px}',
            '.tu-about .tl{margin-top:6px;font-size:11.5px;font-weight:700;letter-spacing:.6px;color:#D9B36C;text-transform:uppercase}',
            '.tu-about .ds{margin-top:11px;font-size:12.5px;line-height:1.6;color:#C7D6EA;max-width:340px}',
            '.tu-about .cr{margin-top:15px;padding:9px 16px;border-radius:999px;background:rgba(217,179,108,.16);border:1px solid rgba(217,179,108,.5);font-size:13px;font-weight:800;color:#F0D9A8;letter-spacing:.3px}',
            '.tu-about .vr{margin-top:9px;font-size:10.5px;font-weight:700;letter-spacing:.6px;color:#9FB6D4}',
            '.tu-abtn{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
            '.tu-ab{flex:1 1 auto;min-height:50px;padding:0 14px;border-radius:13px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--bg2,#fff);color:var(--text,#0B1F3A);font:inherit;font-size:13px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px}',
            '.tu-ab svg{width:17px;height:17px}',
            '.tu-ab.p{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.tu-legal{margin-top:12px;padding:11px 13px;border-radius:12px;background:var(--surface2,rgba(0,0,0,.04));border:1px solid var(--border,rgba(0,0,0,.08));font-size:11.5px;line-height:1.6;color:var(--text2,#42536B)}',
            '.tu-legal b{display:block;font-size:10px;font-weight:800;letter-spacing:1px;color:var(--text2,#5B6B80);text-transform:uppercase;margin-bottom:6px}',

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
            '.tu-pay{background:rgba(30,90,168,.08);border:1px solid rgba(30,90,168,.28);border-radius:12px;padding:11px 13px;font-size:12px;line-height:1.55;color:var(--text,#1E3A8A);margin-top:11px}',
            '.tu-pay b{display:block;font-weight:800;margin-bottom:4px}',
            '.tu-pay details{margin-top:7px}',
            '.tu-pay summary{cursor:pointer;font-size:11.5px;font-weight:700;color:#1E5AA8}',
            '.tu-pay details p{margin:6px 0 0;font-size:11.5px;color:var(--text2,#42536B)}',

            '@media(max-width:380px){.tu-tile{min-height:100px;font-size:12px}.tu-tile svg{width:28px;height:28px}#tuNav button{font-size:10px;min-height:50px}.tu-sq{width:48px;height:48px;font-size:15px}.tu-res .nm{font-size:12.5px}.tu-about h3{font-size:18px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    function sheet(id, title, sub) {
        const ov = document.createElement('div');
        ov.className = 'tu-ov'; ov.id = id;
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.innerHTML = '<div class="tu-card"><div class="tu-head"><div><h2>' + esc(title) + '</h2>' +
            (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>' +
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
            '<button type="button" data-tu-nav="search">' + S.search + '<span>Αναζήτηση</span><span class="dot" data-tu-qdot hidden></span></button>' +
            '<button type="button" data-tu-nav="sum">' + S.list + '<span>Σύνοψη</span><span class="badge" data-tu-badge hidden>0</span></button>' +
            '<button type="button" data-tu-nav="tools">' + S.grid + '<span>Εργαλεία</span></button>';
        document.body.appendChild(nav);

        els = {
            nav: nav,
            badge: nav.querySelector('[data-tu-badge]'),
            qdot: nav.querySelector('[data-tu-qdot]'),
            search: sheet('tuSearch', 'Αναζήτηση παράβασης', 'ΑΡΘΡΟ · ΛΕΞΗ · ΚΩΔΙΚΟΣ'),
            tools: sheet('tuTools', 'Εργαλεία', 'ΟΛΑ ΣΕ ΕΝΑ ΣΗΜΕΙΟ'),
            info: sheet('tuInfo', 'Πληροφορίες & Ρυθμίσεις', 'ΕΜΦΑΝΙΣΗ · ΝΟΜΟΙ · ΣΧΕΤΙΚΑ'),
            sum: sheet('tuSum', 'Σύνοψη βεβαίωσης', 'ΠΡΟΣ ΕΝΤΥΠΟ')
        };

        nav.addEventListener('click', onNav);
        els.search.addEventListener('click', onSearchClick);
        els.search.addEventListener('input', onSearchInput);
        els.search.addEventListener('keydown', onSearchKey);
        els.tools.addEventListener('click', onTools);
        els.info.addEventListener('click', onInfo);
        els.info.addEventListener('input', onInfoInput);
        els.sum.addEventListener('click', onSum);
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openSheet) close(); });
        window.addEventListener('klviewchange', function () { if (openSheet === 'info' && infoTab === 'set') syncSettings(); });
        window.addEventListener('klsearchchange', paintNavState);

        paintTools(); paintInfo(); paintNavState(); setActiveTab('home');
    }

    function setActiveTab(k) {
        if (!els) return;
        els.nav.querySelectorAll('[data-tu-nav]').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-tu-nav') === k);
        });
    }
    function paintNavState() {
        if (!els) return;
        const n = selection().length;
        els.badge.textContent = String(n);
        els.badge.hidden = n === 0;
        let q = '';
        try { q = typeof window.klCurrentQuery === 'function' ? window.klCurrentQuery() : ''; } catch (e) {}
        els.qdot.hidden = !String(q || '').trim();
    }
    function onNav(e) {
        const b = e.target.closest ? e.target.closest('[data-tu-nav]') : null;
        if (!b) return;
        const k = b.getAttribute('data-tu-nav');
        if (k === 'home') { close(); setActiveTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        if (k === 'search') { setActiveTab('search'); openSearch(); return; }
        if (k === 'sum') { setActiveTab('sum'); paintSum(); show('sum'); return; }
        if (k === 'tools') { setActiveTab('tools'); paintTools(); show('tools'); return; }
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
        ['search', 'tools', 'info', 'sum'].forEach(function (k) { if (els && els[k]) els[k].classList.remove('on'); });
        openSheet = null;
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
        else document.body.classList.remove('modal-open');
        if (!keepTab) setActiveTab('home');
    }

    // ------------------------------------------------------------
    // ΑΝΑΖΗΤΗΣΗ
    // ------------------------------------------------------------
    function recent() { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(r) ? r : []; } catch (e) { return []; } }
    function pushRecent(q) {
        const t = String(q || '').trim();
        if (t.length < 2) return;
        let r = recent().filter(function (x) { return nz(x) !== nz(t); });
        r.unshift(t); r = r.slice(0, 8);
        try { localStorage.setItem(RECENT_KEY, JSON.stringify(r)); } catch (e) {}
    }
    function clearRecent() { try { localStorage.removeItem(RECENT_KEY); } catch (e) {} }

    function score(v, tokens) {
        const name = nz(v.name), art = nz(v.article), det = nz(v.details), desc = nz(v.fullDescription), cat = nz(v.category);
        let total = 0;
        for (let i = 0; i < tokens.length; i++) {
            const t = tokens[i];
            let s = 0;
            if (art === t) s = 120;
            else if (art.indexOf(t) === 0) s = 90;
            else if (art.indexOf(t) >= 0) s = 70;
            if (!s) { if (name.indexOf(t) === 0) s = 60; else if (name.indexOf(t) >= 0) s = 45; }
            if (!s && cat.indexOf(t) >= 0) s = 30;
            if (!s && det.indexOf(t) >= 0) s = 20;
            if (!s && desc.indexOf(t) >= 0) s = 12;
            if (!s) return 0;
            total += s;
        }
        if (v.category === 'υποτροπή') total -= 8;
        total += (typeof v.severity === 'number' ? v.severity : 0);
        return total;
    }
    function results() {
        const rows = catalog();
        const tokens = nz(sq).split(' ').filter(Boolean);
        let out = rows.filter(function (v) { return scat === 'all' || v.category === scat; });
        if (tokens.length) {
            out = out.map(function (v) { return { v: v, s: score(v, tokens) }; })
                .filter(function (x) { return x.s > 0; })
                .sort(function (a, b) { return b.s - a.s || a.v.id - b.v.id; })
                .map(function (x) { return x.v; });
        } else {
            out = out.slice().sort(function (a, b) {
                const sa = typeof a.severity === 'number' ? a.severity : 0;
                const sb = typeof b.severity === 'number' ? b.severity : 0;
                return sb - sa || a.id - b.id;
            });
        }
        return out;
    }
    function highlight(text) {
        const tokens = nz(sq).split(' ').filter(function (t) { return t.length >= 2; });
        const raw = String(text || '');
        if (!tokens.length) return esc(raw);
        const flat = nz(raw), marks = [];
        tokens.forEach(function (t) {
            let i = flat.indexOf(t);
            while (i >= 0 && marks.length < 24) { marks.push([i, i + t.length]); i = flat.indexOf(t, i + t.length); }
        });
        if (!marks.length) return esc(raw);
        marks.sort(function (a, b) { return a[0] - b[0]; });
        const merged = [];
        marks.forEach(function (m) {
            if (merged.length && m[0] <= merged[merged.length - 1][1]) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], m[1]);
            else merged.push([m[0], m[1]]);
        });
        let out = '', pos = 0;
        merged.forEach(function (m) {
            out += esc(raw.slice(pos, m[0])) + '<span class="tu-mark">' + esc(raw.slice(m[0], m[1])) + '</span>';
            pos = m[1];
        });
        return out + esc(raw.slice(pos));
    }
    function resTags(v) {
        const s = sanctionsOf(v), m = metaFor(v), t = [];
        if (s.lifeLicense) t.push('<span class="tg c">Δίπλωμα δια βίου</span>');
        else if (s.licenseDays > 0) t.push('<span class="tg l">Δίπλ. ' + s.licenseDays + ' ημ.</span>');
        if (s.documentDays > 0) t.push('<span class="tg d">Στοιχ. ' + s.documentDays + ' ημ.</span>');
        if (s.immobilizationDays > 0) t.push('<span class="tg i">Ακινητ. ' + s.immobilizationDays + ' ημ.</span>');
        if (m.immobilizationHours) t.push('<span class="tg i">Ακινητ. ' + m.immobilizationHours + ' ωρών</span>');
        if (m.indefinite) t.push('<span class="tg c">Αόριστη</span>');
        if (v.points > 0) t.push('<span class="tg p">ΣΕΣΟ ' + v.points + '</span>');
        if (v.criminal) t.push('<span class="tg c">ΠΛΗΜΜΕΛΗΜΑ</span>');
        if (beneficiaryOf(v) === 'dou') t.push('<span class="tg u">υπέρ Δημοσίου</span>');
        if (!t.length) t.push('<span class="tg n">Καμία αφαίρεση</span>');
        return t.join('');
    }
    function openSearch() {
        let cur = '';
        try { cur = typeof window.klCurrentQuery === 'function' ? window.klCurrentQuery() : ''; } catch (e) {}
        sq = cur || '';
        paintSearch(true);
        show('search');
        setTimeout(function () {
            const i = els.search.querySelector('[data-tu-sq]');
            if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) {} }
        }, 120);
    }
    function paintSearch(full) {
        const body = els.search.querySelector('[data-tu-body]');
        if (full || !body.querySelector('[data-tu-sq]')) {
            setHtml(body,
                '<div class="tu-sbox"><div class="tu-sfield">' + S.search +
                '<input type="search" data-tu-sq placeholder="π.χ. ΚΤΕΟ, 46§7, κράνος, ΑμεΑ…" autocomplete="off" enterkeyhint="search" value="' + esc(sq) + '" aria-label="Αναζήτηση παράβασης">' +
                '<button type="button" class="tu-clr" data-tu-sclr aria-label="Καθαρισμός">' + S.close + '</button></div>' +
                '<div class="tu-chipsrow" data-tu-quick></div><div class="tu-cats" data-tu-cats></div>' +
                '<div class="tu-smeta"><span class="cnt" data-tu-cnt></span>' +
                '<button type="button" class="tu-apply" data-tu-sapply>' + S.target + 'Δείξε στη λίστα</button></div></div>' +
                '<div data-tu-sres></div>');
            paintQuick(); paintCats();
        }
        paintResults();
    }
    function paintQuick() {
        const box = els.search.querySelector('[data-tu-quick]');
        if (!box) return;
        setHtml(box, QUICK.map(function (q) {
            return '<button type="button" class="tu-qk' + (nz(sq) === nz(q) ? ' on' : '') + '" data-tu-q="' + esc(q) + '">' + esc(q) + '</button>';
        }).join(''));
    }
    function paintCats() {
        const box = els.search.querySelector('[data-tu-cats]');
        if (!box) return;
        const rows = catalog(), present = {};
        rows.forEach(function (v) { present[v.category] = (present[v.category] || 0) + 1; });
        setHtml(box, CATS.filter(function (c) { return c.id === 'all' || present[c.id]; }).map(function (c) {
            const n = c.id === 'all' ? rows.length : (present[c.id] || 0);
            return '<button type="button" class="tu-ct' + (scat === c.id ? ' on' : '') + '" data-tu-cat="' + esc(c.id) + '">' + esc(c.label) + ' ' + n + '</button>';
        }).join(''));
    }
    function paintResults() {
        const box = els.search.querySelector('[data-tu-sres]');
        const cnt = els.search.querySelector('[data-tu-cnt]');
        if (!box) return;
        const list = results(), shown = list.slice(0, 40);
        if (cnt) cnt.innerHTML = list.length
            ? '<b>' + list.length + '</b> ' + (list.length === 1 ? 'παράβαση' : 'παραβάσεις') + (list.length > shown.length ? ' · εμφανίζονται ' + shown.length : '')
            : 'Κανένα αποτέλεσμα';
        if (!list.length) {
            const rec = recent();
            setHtml(box, '<div class="tu-empty">Δεν βρέθηκε παράβαση για «' + esc(sq) + '».<br>Δοκίμασε άλλη λέξη, άρθρο χωρίς τόνους, ή καθάρισε την κατηγορία.</div>' +
                (rec.length ? '<div class="tu-sect">Πρόσφατες<span class="sp"></span><button type="button" data-tu-rclr>Διαγραφή</button></div><div class="tu-rec">' +
                    rec.map(function (r) { return '<button type="button" class="tu-rc" data-tu-q="' + esc(r) + '">' + S.clock + esc(r) + '</button>'; }).join('') + '</div>' : ''));
            return;
        }
        let html = shown.map(function (v) {
            const f = fineOf(v), sel = isSel(v.id);
            return '<div class="tu-res' + (sel ? ' sel' : '') + (v.criminal ? ' crim' : '') + '" data-tu-open="' + v.id + '" role="button" tabindex="0">' +
                '<div class="bd"><span class="art">' + esc(v.article) + '</span><div class="nm">' + highlight(v.name) + '</div>' +
                '<div class="mt">' + resTags(v) + '</div></div>' +
                '<div class="rt"><span class="fn">' + (typeof f === 'number' ? fmt(f) : esc(f)) + '</span>' +
                '<button type="button" class="tu-add' + (sel ? ' on' : '') + '" data-tu-add="' + v.id + '" aria-label="' + (sel ? 'Αφαίρεση από σύνοψη' : 'Προσθήκη στη σύνοψη') + '">' + (sel ? S.ok : S.plus) + '</button></div></div>';
        }).join('');
        if (!sq.trim()) {
            const rec = recent();
            if (rec.length) {
                html = '<div class="tu-sect">Πρόσφατες<span class="sp"></span><button type="button" data-tu-rclr>Διαγραφή</button></div><div class="tu-rec">' +
                    rec.map(function (r) { return '<button type="button" class="tu-rc" data-tu-q="' + esc(r) + '">' + S.clock + esc(r) + '</button>'; }).join('') +
                    '</div><div class="tu-sect">Όλος ο κατάλογος κατά βαρύτητα</div>' + html;
            }
        }
        if (list.length > shown.length) html += '<p class="tu-note">Εμφανίζονται τα 40 πιο σχετικά. Πρόσθεσε λέξη ή διάλεξε κατηγορία για να περιορίσεις τα αποτελέσματα.</p>';
        setHtml(box, html);
    }
    function onSearchInput(e) {
        const i = e.target.closest ? e.target.closest('[data-tu-sq]') : null;
        if (!i) return;
        sq = i.value;
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { searchTimer = null; paintQuick(); paintResults(); }, 90);
    }
    function onSearchKey(e) {
        const i = e.target.closest ? e.target.closest('[data-tu-sq]') : null;
        if (i && e.key === 'Enter') { e.preventDefault(); pushRecent(sq); applyToList(); }
    }
    function applyToList() {
        pushRecent(sq);
        if (typeof window.klApplySearch === 'function') window.klApplySearch(sq);
        close(); setActiveTab('home'); paintNavState();
        setTimeout(function () {
            const list = document.getElementById('list') || document.querySelector('.list');
            if (list) list.scrollIntoView({ block: 'start', behavior: 'smooth' });
            else window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 160);
        toast(sq.trim() ? 'Φίλτρο: ' + sq.trim() : 'Εμφανίζονται όλες οι παραβάσεις.');
    }
    function focusCard(id) {
        pushRecent(sq);
        if (typeof window.klApplySearch === 'function') window.klApplySearch('');
        close(); setActiveTab('home'); paintNavState();
        setTimeout(function () {
            if (typeof window.focusViolation === 'function') { try { window.focusViolation(id); } catch (e) {} }
            let card = document.querySelector('.violation-card[data-vid="' + id + '"]');
            if (!card) { const cb = document.querySelector('.select-check[data-id="' + id + '"]'); if (cb) card = cb.closest('.violation-card'); }
            if (card) {
                card.scrollIntoView({ block: 'center', behavior: 'smooth' });
                card.classList.remove('kl-hit'); void card.offsetWidth; card.classList.add('kl-hit');
                setTimeout(function () { card.classList.remove('kl-hit'); }, 1700);
            }
        }, 180);
    }
    function onSearchClick(e) {
        const t = e.target;
        const add = t.closest ? t.closest('[data-tu-add]') : null;
        if (add) {
            e.stopPropagation();
            toggleSel(parseInt(add.getAttribute('data-tu-add'), 10));
            paintResults(); paintNavState();
            if (openSheet === 'sum') paintSum();
            return;
        }
        const open = t.closest ? t.closest('[data-tu-open]') : null;
        if (open) { focusCard(parseInt(open.getAttribute('data-tu-open'), 10)); return; }
        const q = t.closest ? t.closest('[data-tu-q]') : null;
        if (q) {
            sq = q.getAttribute('data-tu-q');
            const i = els.search.querySelector('[data-tu-sq]');
            if (i) { i.value = sq; i.focus(); }
            paintQuick(); paintResults(); return;
        }
        const c = t.closest ? t.closest('[data-tu-cat]') : null;
        if (c) { scat = c.getAttribute('data-tu-cat'); paintCats(); paintResults(); return; }
        if (t.closest && t.closest('[data-tu-sclr]')) {
            sq = '';
            const i = els.search.querySelector('[data-tu-sq]');
            if (i) { i.value = ''; i.focus(); }
            paintQuick(); paintResults(); return;
        }
        if (t.closest && t.closest('[data-tu-rclr]')) { clearRecent(); paintResults(); return; }
        if (t.closest && t.closest('[data-tu-sapply]')) applyToList();
    }

    // ------------------------------------------------------------
    // ΕΡΓΑΛΕΙΑ
    // ------------------------------------------------------------
    function paintTools() {
        const body = els.tools.querySelector('[data-tu-body]');
        setHtml(body,
            '<div class="tu-grid">' +
            '<button type="button" class="tu-tile gold" data-tu-tool="calc">' + S.gauge + '<span>Ταχύτητα / Αλκοόλ</span><span class="sub">Υπολογισμός κλιμάκωσης</span></button>' +
            '<button type="button" class="tu-tile navy" data-tu-tool="recid">' + S.repeat + '<span>Υποτροπή</span><span class="sub">2η · 3η διάπραξη</span></button>' +
            '<button type="button" class="tu-tile blue" data-tu-tool="vehicle">' + S.card + '<span>Άδεια Κυκλοφορίας</span><span class="sub">Μητρώο οχημάτων</span></button>' +
            '<button type="button" class="tu-tile red" data-tu-tool="preflight">' + S.check + '<span>Πριν φύγεις</span><span class="sub">Έλεγχος σημείου</span></button>' +
            '<button type="button" class="tu-tile" data-tu-tool="ledger">' + S.book + '<span>Ημερολόγιο</span><span class="sub">Καταγραφές βάρδιας</span></button>' +
            '<button type="button" class="tu-tile" data-tu-tool="docket">' + S.folder + '<span>Εκκρεμότητες</span><span class="sub">Αναμένουν ενέργεια</span></button>' +
            '</div>' +
            '<button type="button" class="tu-wide" data-tu-tool="settings">' + S.sliders +
            '<span class="tx">Ρυθμίσεις<small>Θέμα · Μέγεθος γραμμάτων · Απόδοση</small></span><span class="cv">' + S.chev + '</span></button>' +
            '<button type="button" class="tu-wide" data-tu-tool="info">' + S.info +
            '<span class="tx">Πληροφορίες<small>Νόμοι · Υπηρεσίες · Οδηγός · Σχετικά</small></span><span class="cv">' + S.chev + '</span></button>' +
            '<div class="tu-hint"><b>Η αρχική οθόνη μένει καθαρή</b>Όχημα, δήμος, σημείο ελέγχου και οι κάρτες των παραβάσεων. Η αναζήτηση είναι στην κάτω μπάρα, όλοι οι υπολογισμοί και οι ρυθμίσεις εδώ.</div>');
    }
    function onTools(e) {
        const b = e.target.closest ? e.target.closest('[data-tu-tool]') : null;
        if (!b) return;
        const k = b.getAttribute('data-tu-tool');
        if (k === 'info') { infoTab = 'law'; paintInfo(); show('info'); return; }
        if (k === 'settings') { infoTab = 'set'; paintInfo(); show('info'); return; }
        close();
        if (k === 'calc') call(['openSanctionCalc', 'openCalculator']);
        else if (k === 'recid') call(['openRecidivism']);
        else if (k === 'vehicle') call(['openVehicleCheck', 'openVehicleSheet']);
        else if (k === 'preflight') call(['openPreflight', 'openPreflightSheet', 'klPreflight', 'openChecklist']);
        else if (k === 'ledger') call(['openLedger', 'openLedgerSheet']);
        else if (k === 'docket') call(['openDocket', 'openDocketSheet']);
    }

    // ------------------------------------------------------------
    // ΠΛΗΡΟΦΟΡΙΕΣ & ΡΥΘΜΙΣΕΙΣ
    // ------------------------------------------------------------
    function settingsHtml() {
        const v = view();
        const pct = Math.round(v.scale * 100);
        const min = Math.round((v.scaleMin || 0.85) * 100);
        const max = Math.round((v.scaleMax || 1.6) * 100);
        const themes = v.themes || VIEW_FALLBACK.themes;
        return '<div class="tu-sect">Θέμα οθόνης</div><div class="tu-themes">' +
            themes.map(function (t, i) {
                return '<button type="button" class="tu-th' + (v.theme === t.id ? ' on' : '') + (i === 0 ? ' wide' : '') +
                    '" data-tu-theme="' + esc(t.id) + '" aria-pressed="' + (v.theme === t.id ? 'true' : 'false') + '">' +
                    esc(t.label) + '<small>' + esc(t.hint) + '</small></button>';
            }).join('') + '</div>' +
            '<div class="tu-sect">Μέγεθος γραμμάτων</div>' +
            '<div class="tu-size"><button type="button" class="tu-sq" data-tu-size="-" aria-label="Μικρότερα γράμματα">A−</button>' +
            '<div class="tu-sizeval"><b data-tu-pct>' + pct + '%</b><span>Κλιμάκωση</span></div>' +
            '<button type="button" class="tu-sq" data-tu-size="+" aria-label="Μεγαλύτερα γράμματα">A+</button></div>' +
            '<input type="range" class="tu-range" data-tu-range min="' + min + '" max="' + max + '" step="5" value="' + pct + '" aria-label="Μέγεθος γραμμάτων">' +
            '<div class="tu-ticks"><span>' + min + '%</span><span>100%</span><span>' + max + '%</span></div>' +
            '<div class="tu-sect">Ζωντανή προεπισκόπηση</div>' +
            '<div class="tu-preview"><div class="p1"><div class="l"><span class="art">9§3</span>' +
            '<div class="ttl">Παραβίαση ερυθρού σηματοδότη</div></div><div class="fine">700€</div></div>' +
            '<div class="chips"><span class="pc a">' + S.card + 'Δίπλ. 60 ημ.</span><span class="pc b">' + S.star + 'ΣΕΣΟ 9</span></div>' +
            '<div class="att">' + S.warn + '<span>ΠΡΟΣΟΧΗ</span></div></div>' +
            '<div class="tu-sect">Απόδοση</div>' +
            '<button type="button" class="tu-toggle' + (v.fast ? ' on' : '') + '" data-tu-fast aria-pressed="' + (v.fast ? 'true' : 'false') + '">' +
            '<span class="ic">' + S.bolt + '</span><span class="tx">Γρήγορη λειτουργία<small>Χωρίς εφέ, θόλωμα και κινήσεις. Πιο άμεση απόκριση σε παλαιότερες συσκευές και σε δυνατό ήλιο.</small></span>' +
            '<span class="tu-sw"><i></i></span></button>' +
            '<button type="button" class="tu-reset" data-tu-reset>' + S.undo + 'Επαναφορά προεπιλογών εμφάνισης</button>' +
            '<p class="tu-note">Οι ρυθμίσεις αποθηκεύονται μόνο σε αυτή τη συσκευή και ισχύουν αμέσως σε όλη την εφαρμογή.</p>';
    }

    function aboutHtml() {
        const b = brand();
        return '<div class="tu-about">' +
            '<span class="lg">' + mark() + '</span>' +
            '<h3>' + esc(b.app || APPNAME) + '</h3>' +
            '<span class="tl">Βοηθητικό εργαλείο πεδίου</span>' +
            '<span class="ds">Κώδικας Οδικής Κυκλοφορίας, κυρώσεις, υποτροπές και αυτόματος εντοπισμός δήμου — όλα διαθέσιμα χωρίς σύνδεση, στη στιγμή της βεβαίωσης.</span>' +
            '<span class="cr">© ' + esc(b.author || AUTHOR) + '</span>' +
            (b.version ? '<span class="vr">Δεδομένα ' + esc(b.version) + '</span>' : '') +
            '</div>' +
            '<div class="tu-abtn">' +
            (b.canInstall ? '<button type="button" class="tu-ab p" data-tu-do="install">' + S.down + 'Εγκατάσταση</button>' : '') +
            '<button type="button" class="tu-ab" data-tu-do="share">' + S.link + 'Αντιγραφή συνδέσμου</button>' +
            '</div>' +
            (b.installed ? '<p class="tu-note">Η εφαρμογή είναι εγκατεστημένη στη συσκευή και λειτουργεί πλήρως χωρίς σύνδεση.</p>' :
                '<p class="tu-note">Για εγκατάσταση: μενού browser → «Προσθήκη στην αρχική οθόνη». Μετά λειτουργεί χωρίς σύνδεση.</p>') +
            '<div class="tu-legal"><b>Νομική βάση</b><span data-tu-basis2>Φόρτωση…</span></div>' +
            '<div class="tu-legal"><b>Σημείωση χρήσης</b>Το εργαλείο υποβοηθά τη βεβαίωση και δεν υποκαθιστά το ισχύον νομικό κείμενο ούτε την υπηρεσιακή εγκύκλιο. Η ευθύνη της ορθής βεβαίωσης παραμένει στο βεβαιούν όργανο.</div>';
    }

    function paintInfo() {
        const body = els.info.querySelector('[data-tu-body]');
        const tabs = [
            { id: 'set', label: 'Ρυθμίσεις' }, { id: 'law', label: 'Νόμοι' },
            { id: 'svc', label: 'Υπηρεσίες' }, { id: 'push', label: 'Ειδοποιήσεις' },
            { id: 'guide', label: 'Οδηγός' }, { id: 'about', label: 'Σχετικά' }
        ];
        setHtml(body,
            '<div class="tu-tabs">' + tabs.map(function (t) {
                return '<button type="button" class="tu-tab' + (infoTab === t.id ? ' on' : '') + '" data-tu-itab="' + t.id + '">' + esc(t.label) + '</button>';
            }).join('') + '</div>' +
            '<div class="tu-pane' + (infoTab === 'set' ? ' on' : '') + '" data-tu-ipane="set">' + settingsHtml() + '</div>' +
            '<div class="tu-pane' + (infoTab === 'law' ? ' on' : '') + '" data-tu-ipane="law">' +
            '<button type="button" class="tu-row" data-tu-do="dashboard">' + S.info + '<span class="tx">Πίνακας ενημέρωσης<small>Τι ισχύει τώρα και τι εκκρεμεί</small></span></button>' +
            '<button type="button" class="tu-row" data-tu-do="laws">' + S.book + '<span class="tx">Νομοθεσία & ενημερώσεις<small>Πηγές, ΦΕΚ, εκκρεμότητες ενσωμάτωσης</small></span></button>' +
            '<div class="tu-sect">Τρέχουσα νομική βάση</div><div class="tu-pay" data-tu-basis>Φόρτωση…</div></div>' +
            '<div class="tu-pane' + (infoTab === 'svc' ? ' on' : '') + '" data-tu-ipane="svc">' +
            '<button type="button" class="tu-row" data-tu-do="services">' + S.phone + '<span class="tx">Υπηρεσίες & τηλέφωνα<small>Τροχαία, ΚΤΕΟ, τελωνεία, υπηρεσίες μεταφορών</small></span></button>' +
            '<p class="tu-note">Για έκτακτη ανάγκη χρησιμοποίησε το SOS στην αρχική οθόνη — καλεί αμέσως.</p></div>' +
            '<div class="tu-pane' + (infoTab === 'push' ? ' on' : '') + '" data-tu-ipane="push">' +
            '<button type="button" class="tu-row" data-tu-do="push">' + S.bell + '<span class="tx">Ειδοποιήσεις & διάγνωση<small>Ενεργοποίηση, έλεγχος συνδρομής, δοκιμαστική αποστολή</small></span></button>' +
            '<p class="tu-note">Λειτουργούν μόνο σε εγκατεστημένη εφαρμογή, όχι μέσα από Viber ή WhatsApp.</p></div>' +
            '<div class="tu-pane' + (infoTab === 'guide' ? ' on' : '') + '" data-tu-ipane="guide">' +
            '<button type="button" class="tu-row" data-tu-do="guide">' + S.doc + '<span class="tx">Οδηγός χρήσης<small>Πώς δουλεύει η εφαρμογή στο πεδίο</small></span></button>' +
            '<button type="button" class="tu-row" data-tu-do="print">' + S.printer + '<span class="tx">Εκτύπωση σελίδας<small>Για αρχειοθέτηση ή αναφορά</small></span></button>' +
            '<button type="button" class="tu-row" data-tu-do="privacy">' + S.shield + '<span class="tx">Απόρρητο<small>Τι μένει στη συσκευή και τι διαβιβάζεται</small></span></button></div>' +
            '<div class="tu-pane' + (infoTab === 'about' ? ' on' : '') + '" data-tu-ipane="about">' + aboutHtml() + '</div>');

        const basisTxt = (legal && legal.basis)
            ? legal.basis.map(function (b) { return '· ' + esc(b); }).join('<br>') +
              (legal.seso ? '<details><summary>ΣΕΣΟ — τι ισχύει</summary><p>' + esc(legal.seso.inForce || '') + '<br>' + esc(legal.seso.note || '') + '</p></details>' : '')
            : 'Ν.5209/2025 (ΚΟΚ) όπως ισχύει.<br>ΣΕΣΟ κατά ΚΥΑ 21504/2601/2007 (μεταβατικά, 114§3).';
        const b1 = els.info.querySelector('[data-tu-basis]');
        if (b1) setHtml(b1, '<b>Νομική βάση</b>' + basisTxt);
        const b2 = els.info.querySelector('[data-tu-basis2]');
        if (b2) setHtml(b2, basisTxt);
        syncSettings();
    }

    function syncSettings() {
        const pane = els.info.querySelector('[data-tu-ipane="set"]');
        if (!pane) return;
        const v = view();
        const pct = Math.round(v.scale * 100);
        const min = Math.round((v.scaleMin || 0.85) * 100);
        const max = Math.round((v.scaleMax || 1.6) * 100);
        pane.querySelectorAll('[data-tu-theme]').forEach(function (b) {
            const on = b.getAttribute('data-tu-theme') === v.theme;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const pv = pane.querySelector('[data-tu-pct]'); if (pv) pv.textContent = pct + '%';
        const rg = pane.querySelector('[data-tu-range]'); if (rg && document.activeElement !== rg) rg.value = String(pct);
        const mi = pane.querySelector('[data-tu-size="-"]'); if (mi) mi.disabled = pct <= min;
        const pl = pane.querySelector('[data-tu-size="+"]'); if (pl) pl.disabled = pct >= max;
        const ft = pane.querySelector('[data-tu-fast]');
        if (ft) { ft.classList.toggle('on', !!v.fast); ft.setAttribute('aria-pressed', v.fast ? 'true' : 'false'); }
    }
    function onInfoInput(e) {
        const rg = e.target.closest ? e.target.closest('[data-tu-range]') : null;
        if (!rg) return;
        if (typeof window.klSetScale === 'function') window.klSetScale(parseInt(rg.value, 10));
        syncSettings();
    }
    function onInfo(e) {
        const t = e.target;
        const tab = t.closest ? t.closest('[data-tu-itab]') : null;
        if (tab) {
            infoTab = tab.getAttribute('data-tu-itab');
            els.info.querySelectorAll('[data-tu-itab]').forEach(function (b) { b.classList.toggle('on', b === tab); });
            els.info.querySelectorAll('[data-tu-ipane]').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-tu-ipane') === infoTab); });
            syncSettings(); return;
        }
        const th = t.closest ? t.closest('[data-tu-theme]') : null;
        if (th) { if (typeof window.klSetTheme === 'function') window.klSetTheme(th.getAttribute('data-tu-theme')); syncSettings(); return; }
        const sz = t.closest ? t.closest('[data-tu-size]') : null;
        if (sz) {
            const v = view(), step = sz.getAttribute('data-tu-size') === '+' ? 0.1 : -0.1;
            if (typeof window.klSetScale === 'function') window.klSetScale(Math.round((v.scale + step) * 100));
            syncSettings(); return;
        }
        if (t.closest && t.closest('[data-tu-fast]')) {
            const v = view();
            if (typeof window.klSetFast === 'function') window.klSetFast(!v.fast);
            syncSettings();
            toast(!v.fast ? 'Γρήγορη λειτουργία: χωρίς εφέ και θόλωμα.' : 'Γρήγορη λειτουργία: ανενεργή.');
            return;
        }
        if (t.closest && t.closest('[data-tu-reset]')) {
            if (typeof window.klResetView === 'function') window.klResetView();
            syncSettings(); toast('Οι ρυθμίσεις εμφάνισης επανήλθαν στις προεπιλογές.');
            return;
        }
        const d = t.closest ? t.closest('[data-tu-do]') : null;
        if (!d) return;
        const k = d.getAttribute('data-tu-do');
        if (k === 'install') {
            if (typeof window.klInstall === 'function') window.klInstall();
            setTimeout(function () { if (openSheet === 'info' && infoTab === 'about') paintInfo(); }, 700);
            return;
        }
        if (k === 'share') {
            const url = location.origin + location.pathname;
            try {
                navigator.clipboard.writeText(url).then(function () { toast('Ο σύνδεσμος αντιγράφηκε.'); })
                    .catch(function () { window.prompt('Αντιγραφή συνδέσμου:', url); });
            } catch (err) { window.prompt('Αντιγραφή συνδέσμου:', url); }
            return;
        }
        if (k === 'print') { close(); setTimeout(function () { window.print(); }, 200); return; }
        if (k === 'privacy') { close(); window.open('./privacy.html', '_blank', 'noopener'); return; }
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
            setHtml(body, '<div class="tu-empty">Δεν έχεις επιλέξει παραβάσεις.<br>Πάτα το <b>+</b> σε μια κάρτα ή μέσα στα αποτελέσματα της αναζήτησης.</div>');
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
            ' · Στοιχεία κυκλοφορίας: ' + doc + ' ημέρες · ΣΕΣΟ: ' + pts + ' βαθμοί</div></div>';
        html += '<div class="tu-sect">Παραβάσεις προς μεταφορά στο έντυπο</div>';
        html += sel.map(function (v) {
            const s = sanctionsOf(v), bits = [];
            if (s.lifeLicense) bits.push('δίπλωμα δια βίου');
            else if (s.licenseDays) bits.push('δίπλωμα ' + s.licenseDays + ' ημ.');
            if (s.documentDays) bits.push('στοιχεία ' + s.documentDays + ' ημ.');
            if (s.immobilizationDays) bits.push('ακινητοποίηση ' + s.immobilizationDays + ' ημ.');
            if (v.points) bits.push('ΣΕΣΟ ' + v.points);
            if (v.criminal) bits.push('ΠΛΗΜΜΕΛΗΜΑ');
            if (beneficiaryOf(v) === 'dou') bits.push('υπέρ Δημοσίου');
            const f = fineOf(v);
            return '<div class="tu-item"><span class="art">' + esc(v.article) + '</span>' +
                '<span class="nm">' + esc(v.name) + (bits.length ? '<em>' + esc(bits.join(' · ')) + '</em>' : '') + '</span>' +
                '<span class="fn">' + (typeof f === 'number' ? fmt(f) : esc(f)) + '</span>' +
                '<button type="button" class="rm" data-tu-rm="' + v.id + '" aria-label="Αφαίρεση">' + S.trash + '</button></div>';
        }).join('');
        const pay = (legal && legal.payment) || null;
        html += '<div class="tu-pay"><b>Πληρωμή</b>' +
            (pay ? esc(pay.practice.label) + '<br>' + esc(pay.practice.note) : '2 μήνες · ΕΛΤΑ ή Ταμείο Δήμου') +
            (pay && pay.statutory ? '<details><summary>Νομικό πλαίσιο — ηλεκτρονική διαδικασία</summary><p>' +
                esc(pay.statutory.basis) + '<br>Προθεσμία ' + pay.statutory.months + ' μήνες, ' + esc(pay.statutory.method) +
                '. ' + esc(pay.statutory.note) + '</p></details>' : '') + '</div>';
        html += '<div class="tu-acts">' +
            '<button type="button" class="tu-act p" data-tu-sum="copy">' + S.doc + 'Αντιγραφή για έντυπο</button>' +
            '<button type="button" class="tu-act" data-tu-sum="pdf">' + S.printer + 'PDF</button>' +
            '<button type="button" class="tu-act d" data-tu-sum="clear">' + S.trash + 'Καθαρισμός</button></div>' +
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
            paintSum(); paintNavState(); return;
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
            paintSum(); paintNavState(); toast('Η σύνοψη καθαρίστηκε.'); return;
        }
        if (k === 'pdf') {
            close();
            if (!call(['exportSelectedToPDF', 'exportToPDF', 'generatePDF'])) setTimeout(function () { window.print(); }, 200);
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
        const o = (function () { try { return JSON.parse(localStorage.getItem('kok_selected_ota') || 'null'); } catch (e) { return null; } })();
        let addr = ''; try { addr = localStorage.getItem('kok_last_address') || ''; } catch (e) {}
        const now = new Date();
        const days = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
        const L = [];
        if (o) L.push('ΔΗΜΟΣ / ΟΤΑ: ' + o.name + ' · ' + o.code);
        L.push('ΗΜΕΡΟΜΗΝΙΑ: ' + days[now.getDay()] + ' ' + now.toLocaleDateString('el-GR') +
            ' · ΩΡΑ: ' + now.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }));
        if (addr) L.push('ΣΗΜΕΙΟ: ' + addr);
        L.push(''); L.push('Α) ΑΡΘΡΑ / ΠΡΟΣΤΙΜΑ:');
        sel.forEach(function (v) {
            const f = fineOf(v);
            L.push('  ' + v.article + ' — ' + v.name + ' — ' + (typeof f === 'number' ? fmt(f) : f) +
                (beneficiaryOf(v) === 'dou' ? ' [υπέρ Δημοσίου]' : ''));
        });
        L.push(''); L.push('Β) ΣΕΣΟ (107): ' + (pts > 0 ? 'ΝΑΙ — ' + pts + ' βαθμοί' : 'ΟΧΙ'));
        L.push(''); L.push('Ε) ΑΦΑΙΡΕΘΗΚΑΝ ΕΠΙ ΤΟΠΟΥ:');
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
                if (els) { paintInfo(); if (openSheet === 'sum') paintSum(); if (openSheet === 'search') paintResults(); }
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
                paintNavState();
                if (openSheet === 'sum') paintSum();
                if (openSheet === 'search') paintResults();
            }, 120);
        });
        window.addEventListener('focus', paintNavState);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 520); });
    else setTimeout(init, 520);

    window.klTools = function () { build(); paintTools(); show('tools'); setActiveTab('tools'); };
    window.klSummary = function () { build(); paintSum(); show('sum'); setActiveTab('sum'); };
    window.klInfo = function () { build(); infoTab = 'law'; paintInfo(); show('info'); };
    window.klSettings = function () { build(); infoTab = 'set'; paintInfo(); show('info'); };
    window.klAbout = function () { build(); infoTab = 'about'; paintInfo(); show('info'); };
    window.klSearch = function () { build(); setActiveTab('search'); openSearch(); };
})();