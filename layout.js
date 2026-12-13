// ============================================================
// layout.js — Διάταξη πεδίου (v15, FINAL)
// ΟΛΟΚΛΗΡΗ η πάνω μπάρα φεύγει (μαζί με το logo).
// Διακριτικό branding + copyright στο τέλος της λίστας.
// Αρχική: κατάσταση + φίλτρα + ταξινόμηση + κάρτες.
// Αναζήτηση στην κάτω μπάρα · Εργαλεία & Ρυθμίσεις σε sheets.
// ΣΕΣΟ κατά ΚΥΑ 21504/2601/2007 (114§3).
// ============================================================

(function () {
    'use strict';

    const AUTHOR = 'Σιάκος Φιλάρετος';
    const APPNAME = 'ΚΟΚ Τσέπης';

    const VEH = {
        car:   { short: 'ΙΧ',      full: 'Επιβατικό Ι.Χ.' },
        moto:  { short: 'Μοτο',    full: 'Μοτοσικλέτα / Μοτοποδήλατο' },
        truck: { short: 'Φορτηγό', full: 'Φορτηγό' },
        epho:  { short: 'ΕΠΗΟ',    full: 'Ελαφρό Προσωπικό Ηλεκτρικό Όχημα' }
    };

    const THEME_KEY = 'kok_theme_mode';
    const SCALE_KEY = 'kok_text_scale';
    const FAST_KEY  = 'kok_fast_mode';
    const SORT_KEY  = 'kok_sort_mode';

    const THEMES = [
        { id: 'auto',  label: 'Αυτόματο', hint: 'Ακολουθεί το σύστημα' },
        { id: 'light', label: 'Φωτεινό',  hint: 'Εσωτερικό, συννεφιά' },
        { id: 'sun',   label: 'Ήλιος',    hint: 'Μέγιστη αντίθεση στον ήλιο' },
        { id: 'dark',  label: 'Σκούρο',   hint: 'Βράδυ, χαμηλός φωτισμός' },
        { id: 'night', label: 'Νύχτα',    hint: 'Χωρίς λευκές αναλαμπές' }
    ];

    const SCALE_MIN = 0.85, SCALE_MAX = 1.6;

    const RECIDIVE_RULES = [
        { key: 'alc_low',  label: 'Αλκοόλ 0,50 – 1,10',       tokens: ['46§7α', '46§7β'], find: { any: ['0,50', '050'] } },
        { key: 'alc_high', label: 'Αλκοόλ άνω 1,10 / ουσίες', tokens: ['46§7γ', '46§8'],  find: { any: ['ουσι', '1,10', '110'] } },
        { key: 'red',      label: 'Ερυθρός σηματοδότης',      tokens: ['9§3'],            find: { any: ['ερυθρ'] } },
        { key: 'stop',     label: 'STOP / Ρ-1 / Ρ-29',        tokens: ['7§11α', '7§11β', '7§11γ'], find: { any: ['stop', 'ρ1', 'ρ29'] } },
        { key: 'mobile',   label: 'Χρήση κινητού',            tokens: ['17§2', '44§1ε', '44§1στ', '44§1ζ'], find: { any: ['κινητ', 'ακουστικ'] } },
        { key: 'lea',      label: 'Κίνηση στη ΛΕΑ',           tokens: ['33§9'],           find: { any: ['λεα'] } },
        { key: 'racing',   label: 'Κόντρες / άνω 200 χλμ/ω',  tokens: ['24§9δ', '16§8', '23§5'], find: { any: ['κοντρ', 'επιδειξ', '200', 'αγων'] } },
        { key: 'speed50',  label: 'Υπέρβαση άνω 50 χλμ/ω',    tokens: ['24§9γ'],          find: { all: ['50'], any: ['ταχυτ', 'υπερβ', 'χλμ'] } },
        { key: 'abandon',  label: 'Εγκατάλειψη ατυχήματος',   tokens: ['47§2'],           find: { any: ['εγκαταλειψ'] } },
        { key: 'nolic',    label: 'Οδήγηση χωρίς άδεια',      tokens: ['98§4'],           find: { all: ['αδεια'], any: ['χωρις', 'ανυπαρξ'] } },
        { key: 'rail',     label: 'Σιδηροδρομική διάβαση',    tokens: ['31§1'],           find: { any: ['σιδηροδρομ'] } },
        { key: 'stopcmd',  label: 'Άρνηση ακινητοποίησης',    tokens: ['50§2'],           find: { any: ['αρνησ', 'ακινητοποι'] } },
        { key: 'child',    label: 'Παιδικά καθίσματα',        tokens: ['16§5'],           find: { any: ['παιδικ', 'καθισμ'] } },
        { key: 'belt',     label: 'Ζώνη / κράνος',            tokens: ['16§6'],           find: { any: ['κραν', 'ζων'] } },
        { key: 'amea',     label: 'Στάθμευση σε χώρο ΑμεΑ',   tokens: ['38§2ιζ', '38§2ιστ'], find: { any: ['αμεα', 'ραμπα'] } }
    ];

    const COMMON_ARTICLES = [
        /^9§3/, /^7§11/, /^16§[56]/, /^17§2/, /^24§9/, /^46§7/, /^46§8/,
        /^38§2/, /^90§/, /^98§/, /^94§/, /^31§1/, /^33§9/, /^50§2/
    ];

    let st = { theme: 'auto', scale: 1, fast: false, sort: 'frequent', pop: null };
    let els = null, built = false, geoWatch = null;
    let linkCache = null, linkStamp = '';
    let legal = null, legalApplied = false;
    let installEvt = null;
    const openAtt = {};

    try {
        const t = localStorage.getItem(THEME_KEY); if (t && THEMES.some(function (x) { return x.id === t; })) st.theme = t;
        const s = parseFloat(localStorage.getItem(SCALE_KEY)); if (s >= SCALE_MIN && s <= SCALE_MAX) st.scale = s;
        st.fast = localStorage.getItem(FAST_KEY) === '1';
        const so = localStorage.getItem(SORT_KEY); if (so) st.sort = so;
    } catch (e) {}

    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault(); installEvt = e; paintBrand();
    });
    window.addEventListener('appinstalled', function () { installEvt = null; paintBrand(); });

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
    function setHtml(el, h) { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } }
    function setTxt(el, t) { if (el && el.__t !== t) { el.__t = t; el.textContent = t; } }
    function toast(m, d) { if (typeof window.showToast === 'function') window.showToast(m, d); }
    function nz(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

    function vehicleKey() {
        try { if (typeof currentVehicle !== 'undefined' && VEH[currentVehicle]) return currentVehicle; } catch (e) {}
        try { const v = localStorage.getItem('kok_vehicle'); if (VEH[v]) return v; } catch (e) {}
        return 'car';
    }
    function currentOta() {
        try { if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) return selectedOta; } catch (e) {}
        try { const o = JSON.parse(localStorage.getItem('kok_selected_ota') || 'null'); if (o && o.code) return o; } catch (e) {}
        return null;
    }
    function otaCatalog() {
        try { if (typeof window.otaListRef === 'function') { const r = window.otaListRef(); if (Array.isArray(r) && r.length) return r; } } catch (e) {}
        try { if (typeof otaList !== 'undefined' && Array.isArray(otaList)) return otaList; } catch (e) {}
        return [];
    }
    function currentAddress() { try { return (localStorage.getItem('kok_last_address') || '').trim(); } catch (e) { return ''; } }
    function catalog() {
        try { if (typeof data !== 'undefined' && Array.isArray(data)) return data; } catch (e) {}
        return [];
    }
    function sanctionsOf(v) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(v.suspend);
        return { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false };
    }
    function fineOf(v) {
        if (typeof window.effectiveFine === 'function') return window.effectiveFine(v);
        return v ? v.fine : 0;
    }
    function halfOn(v) {
        if (typeof window.isHalfApplied === 'function') return window.isHalfApplied(v);
        return false;
    }
    function scaleLabel(v) {
        if (typeof window.getSeverityLabel === 'function') { try { return window.getSeverityLabel(v); } catch (e) {} }
        return '';
    }
    function stripSigns(t) {
        if (typeof window.stripSignCodesForDisplay === 'function') { try { return window.stripSignCodesForDisplay(t); } catch (e) {} }
        return t;
    }
    function selection() {
        try {
            const rows = catalog();
            if (!rows.length || typeof selectedIds === 'undefined' || !selectedIds) return [];
            return rows.filter(function (v) { return selectedIds.has(v.id); });
        } catch (e) { return []; }
    }
    function ledgerCounts() {
        const map = {};
        try {
            const rows = JSON.parse(localStorage.getItem('kok_ledger_v1') || '[]');
            if (Array.isArray(rows)) rows.forEach(function (r) {
                (r.items || []).forEach(function (i) { map[i.id] = (map[i.id] || 0) + 1; });
            });
        } catch (e) {}
        return map;
    }
    function byId(id) { return catalog().find(function (v) { return v.id === id; }) || null; }
    function dataVersion() {
        try { if (typeof DATA_VERSION !== 'undefined') return String(DATA_VERSION); } catch (e) {}
        try { if (typeof window.DATA_VERSION !== 'undefined') return String(window.DATA_VERSION); } catch (e) {}
        return '';
    }
    function standalone() {
        try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; }
    }

    // ------------------------------------------------------------
    // ΑΠΟΚΡΥΨΗ ΟΛΟΚΛΗΡΗΣ ΠΑΝΩ ΜΠΑΡΑΣ
    // ------------------------------------------------------------
    function hideHeader() {
        document.body.classList.add('kl-nohead');
        ['.header', '#header', 'header.header', 'body > header', '.app-header', '.top-bar'].forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                if (el && !el.classList.contains('kl-gone')) el.classList.add('kl-gone');
            });
        });
        const si = document.getElementById('searchInput') ||
                   document.querySelector('input[type="search"]') ||
                   document.querySelector('.search-input');
        if (si) {
            let box = si.closest('.search-wrapper, .search-container, .search-box, .search-bar, .search-area, .search-row');
            if (!box) {
                box = si.parentElement;
                let hops = 0;
                while (box && hops < 3) {
                    if (/search/i.test(String(box.className || ''))) break;
                    if (box.tagName === 'HEADER' || box.tagName === 'BODY' || box.id === 'app') { box = null; break; }
                    box = box.parentElement; hops++;
                }
            }
            if (box && box.tagName !== 'BODY' && box.tagName !== 'HEADER') box.classList.add('kl-search-hidden');
            si.setAttribute('tabindex', '-1');
            si.setAttribute('aria-hidden', 'true');
        }
    }

    function applySearch(q) {
        const si = document.getElementById('searchInput') ||
                   document.querySelector('input[type="search"]') ||
                   document.querySelector('.search-input');
        const text = String(q == null ? '' : q);
        if (si) {
            si.value = text;
            try { si.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
            try { si.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
        }
        if (!text && typeof window.clearSearch === 'function') { try { window.clearSearch(); } catch (e) {} }
        if (typeof window.render === 'function') { try { window.render(); } catch (e) {} }
        try { window.dispatchEvent(new CustomEvent('klsearchchange', { detail: { q: text } })); } catch (e) {}
        return text;
    }
    function currentQuery() {
        const si = document.getElementById('searchInput') ||
                   document.querySelector('input[type="search"]') ||
                   document.querySelector('.search-input');
        return si ? String(si.value || '') : '';
    }

    // ------------------------------------------------------------
    // ΝΟΜΙΚΟ ΣΤΡΩΜΑ
    // ------------------------------------------------------------
    function loadLegal() {
        if (legal) return Promise.resolve(legal);
        return fetch('./legal-meta.json', { cache: 'default' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) { legal = j || {}; applyLegal(); return legal; })
            .catch(function () { legal = {}; return legal; });
    }

    function applyLegal() {
        if (legalApplied || !legal) return;
        const rows = catalog();
        if (!rows.length) return;
        legalApplied = true;
        (legal.hide || []).forEach(function (id) {
            const i = rows.findIndex(function (v) { return v.id === id; });
            if (i >= 0) rows.splice(i, 1);
        });
        (legal.additions || []).forEach(function (a) {
            if (!rows.some(function (v) { return v.id === a.id; })) rows.push(Object.assign({}, a));
        });
        const ent = legal.entries || {};
        rows.forEach(function (v) {
            const m = ent[v.id];
            if (!m) return;
            if (m.title) v.name = m.title;
            if (m.desc) v.fullDescription = m.desc;
        });
        linkCache = null;
    }

    function metaFor(v) { return (legal && legal.entries && legal.entries[v.id]) || {}; }
    function articleMatch(article, patterns) {
        const a = nz(article).replace(/\s*§\s*/g, '§');
        return patterns.some(function (p) { return a.indexOf(nz(p).replace(/\s*§\s*/g, '§')) === 0; });
    }
    function beneficiaryOf(v) {
        if (!legal || !legal.beneficiary) return 'ota';
        const hay = nz(v.article) + ' ' + nz(v.name);
        return (legal.beneficiary.publicLaws || []).some(function (l) { return hay.indexOf(nz(l)) >= 0; }) ? 'dou' : 'ota';
    }

    function attentionItems(v) {
        const out = [];
        if (!legal) return out;
        const m = metaFor(v);
        const R = legal.rules || {};
        const s = sanctionsOf(v);
        const art = String(v.article || '');

        if (m.reduction) out.push({ tone: 'ok', title: 'Έκπτωση ' + fmt(m.reduction.amount) + ' εντός ' + m.reduction.days + ' ημερών', text: m.reduction.text });
        if (m.noReduction) out.push({ tone: 'warn', title: 'Δεν ισχύει η έκπτωση των 45 €', text: m.noReduction });
        if (m.indefinite) out.push({ tone: 'danger', title: 'Αφαίρεση χωρίς ορισμένη διάρκεια', text: m.indefinite });
        if (R.extension && articleMatch(art, R.extension.articles) &&
            (s.documentDays > 0 || s.immobilizationDays > 0 || /90§|85§|19§2|36§6/.test(art))) {
            out.push({ tone: R.extension.tone, title: R.extension.title, text: R.extension.text });
        }
        if (R.returnPayment && articleMatch(art, R.returnPayment.articles)) {
            out.push({ tone: R.returnPayment.tone, title: R.returnPayment.title, text: R.returnPayment.text });
        } else if (R.returnPaymentE4 && /Ε4/.test(String(v.details || ''))) {
            out.push({ tone: R.returnPaymentE4.tone, title: R.returnPaymentE4.title, text: R.returnPaymentE4.text });
        }
        if (R.taxiExempt && articleMatch(art, R.taxiExempt.articles)) {
            if ((R.taxiExempt.signs || []).some(function (sg) { return String(v.name).indexOf(sg) >= 0; })) {
                out.push({ tone: R.taxiExempt.tone, title: R.taxiExempt.title, text: R.taxiExempt.text });
            }
        }
        if (R.parkingRepeat && v.category === R.parkingRepeat.category && s.licenseDays > 0) {
            out.push({ tone: R.parkingRepeat.tone, title: R.parkingRepeat.title, text: R.parkingRepeat.text });
        }
        if (R.parkingDocs && v.category === R.parkingDocs.category && s.licenseDays > 0) {
            out.push({ tone: R.parkingDocs.tone, title: R.parkingDocs.title, text: R.parkingDocs.text });
        }
        if (m.pair) {
            const p = byId(m.pair);
            out.push({ tone: 'warn', title: 'Βεβαίωσε και τη δεύτερη εγγραφή',
                text: 'Η κύρωση κατανέμεται σε δύο πρόσωπα: ' + (p ? p.name + ' (' + p.article + ')' : '#' + m.pair) + '.' });
        }
        if (m.exclusive && m.exclusive.length) {
            const names = m.exclusive.map(function (id) { const p = byId(id); return p ? p.name : '#' + id; }).join(' · ');
            out.push({ tone: 'danger', title: 'Μην επιλέξεις και τις δύο', text: (m.exclusiveNote || '') + ' Εναλλακτικές: ' + names + '.' });
        }
        if (m.sibling) {
            const p = byId(m.sibling);
            out.push({ tone: 'warn', title: 'Υπάρχει ελαφρύτερη περίπτωση',
                text: (m.siblingNote || '') + (p ? ' → ' + p.name + ' (' + p.article + ')' : '') });
        }
        if (m.pair && R.ownerDriver) out.push({ tone: R.ownerDriver.tone, title: R.ownerDriver.title, text: R.ownerDriver.text });
        if (v.criminal) out.push({ tone: 'danger', title: 'Απαιτείται δικογραφία', text: 'Πέραν της διοικητικής βεβαίωσης σχηματίζεται δικογραφία.' });
        if (m.note) out.push({ tone: 'info', title: 'Σημείωση', text: m.note });

        const seen = {};
        return out.filter(function (i) { if (seen[i.title]) return false; seen[i.title] = true; return true; });
    }

    // ------------------------------------------------------------
    // ΥΠΟΤΡΟΠΗ
    // ------------------------------------------------------------
    function articleTokens(raw) {
        let s = nz(raw).replace(/^αρθρο\s*/, '').replace(/\s*§\s*/g, '§');
        if (!s) return [];
        const parts = s.split(/[,;+]|\sκαι\s|\s\/\s/).map(function (x) { return x.trim(); }).filter(Boolean);
        const out = []; let base = null;
        parts.forEach(function (p) {
            let m = p.match(/^(\d+)§(\d+)([α-ωa-z]*)$/);
            if (m) { base = m[1] + '§' + m[2]; out.push(base + m[3]); return; }
            m = p.match(/^(\d+)([α-ωa-z]*)$/);
            if (m && base) { out.push(base + m[2]); return; }
            m = p.match(/^([α-ωa-z]+)$/);
            if (m && base) { out.push(base + m[1]); return; }
            m = p.match(/^(\d+)$/);
            if (m) { base = null; out.push(m[1]); }
        });
        return out;
    }

    function recidiveLinks() {
        const rows = catalog();
        const stamp = rows.length + ':' + (rows[0] ? rows[0].id : 0);
        if (linkCache && linkStamp === stamp) return linkCache;
        const recs = rows.filter(function (r) { return r && r.category === 'υποτροπή'; });
        const claimed = {}, byToken = {};
        RECIDIVE_RULES.forEach(function (rule) {
            const hits = recs.filter(function (r) {
                if (claimed[r.id]) return false;
                const hay = nz(r.name), flat = hay.replace(/[^0-9a-zα-ω]/g, '');
                const hit = function (k) { const n = nz(k); return hay.indexOf(n) >= 0 || flat.indexOf(n.replace(/[^0-9a-zα-ω]/g, '')) >= 0; };
                if (rule.find.all && !rule.find.all.every(hit)) return false;
                if (rule.find.any && !rule.find.any.some(hit)) return false;
                return true;
            });
            if (!hits.length) return;
            hits.forEach(function (r) { claimed[r.id] = true; });
            const times = [];
            hits.forEach(function (r) {
                const n = nz(r.name);
                if (/4η|τεταρτη/.test(n)) { if (times.indexOf('4η+') < 0) times.push('4η+'); }
                else if (/3η|τριτη/.test(n)) { if (times.indexOf('3η') < 0) times.push('3η'); }
                else if (/2η|δευτερη/.test(n)) { if (times.indexOf('2η') < 0) times.push('2η'); }
            });
            const info = { key: rule.key, label: rule.label, times: times };
            rule.tokens.forEach(function (t) { if (!byToken[t]) byToken[t] = info; });
        });
        linkCache = byToken; linkStamp = stamp;
        return byToken;
    }

    function recidiveInfo(v) {
        if (!v || v.category === 'υποτροπή') return null;
        const tokens = articleTokens(v.article);
        if (!tokens.length) return null;
        const links = recidiveLinks();
        for (let i = 0; i < tokens.length; i++) { const h = links[tokens[i]]; if (h) return h; }
        return null;
    }
    function openRecidive(key) {
        if (typeof window.openRecidivism === 'function') { window.openRecidivism(key); return; }
        toast('Ο υπολογιστής υποτροπής δεν είναι διαθέσιμος.');
    }

    // ------------------------------------------------------------
    // ΕΙΚΟΝΙΔΙΑ
    // ------------------------------------------------------------
    const I = {
        pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
        target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
        bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/></svg>',
        wheel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M4.5 17l5-3M19.5 17l-5-3"/></svg>',
        card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6 10h5M6 14h8"/></svg>',
        plate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="19" height="10" rx="2"/><path d="M7 11v2M11 11v2M15 11v2M19 11v2"/></svg>',
        star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z"/></svg>',
        starOn: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>',
        sos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9.5 17H2.5z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor"/></svg>',
        repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5v6h6"/><path d="M4.2 15a8.5 8.5 0 1 0 2-8.9L2 11"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
        doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9.5 17H2.5z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor"/></svg>',
        pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
        cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/></svg>',
        clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
        down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>',
        mark: '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="klMk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0D9A8"/><stop offset="1" stop-color="#C79A4E"/></linearGradient></defs><path d="M16 2.2l11.9 6.9v13.8L16 29.8 4.1 22.9V9.1z" fill="url(#klMk)" stroke="#8A6D33" stroke-width="1.4"/><path d="M16 8.4l6.6 3.8v7.6L16 23.6l-6.6-3.8v-7.6z" fill="none" stroke="#0B1F3A" stroke-width="1.6" opacity=".55"/><circle cx="16" cy="16" r="2.6" fill="#0B1F3A"/></svg>'
    };

    // ------------------------------------------------------------
    // CSS
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('klStyles')) return;
        const s = document.createElement('style');
        s.id = 'klStyles';
        s.textContent = [
            ':root{--kl-navy:#0B1F3A;--kl-navy2:#12294A;--kl-navy3:#1B3A63;--kl-gold:#D9B36C;--kl-gold2:#F0D9A8;--kl-goldd:#A8762F;--kl-red:#DC2626;--kl-blue:#1E5AA8;--kl-amber:#D97706;--kl-green:#16A34A;--kl-scale:1}',

            /* ΟΛΟΚΛΗΡΗ η πάνω μπάρα φεύγει */
            'body.kl-on .header,body.kl-on #header,body.kl-on header.header,body.kl-on .app-header,body.kl-on .top-bar,body.kl-on .kl-gone{display:none!important}',
            'body.kl-nohead{padding-top:0!important;margin-top:0!important}',
            'body.kl-nohead main,body.kl-nohead #app,body.kl-nohead .container,body.kl-nohead .app-body,body.kl-nohead .content{padding-top:0!important;margin-top:0!important}',
            'body.kl-on .kl-search-hidden{display:none!important}',
            'body.kl-on .search-wrapper,body.kl-on .search-container,body.kl-on .search-box,body.kl-on .search-bar,body.kl-on .search-area{display:none!important}',
            'body.kl-on .auto-suggest,body.kl-on .suggest-keywords,body.kl-on .alpha-btn{display:none!important}',

            'body.kl-on .emergency-bar{display:none!important}',
            'body.kl-on #lpWrap{display:none!important}',
            'body.kl-on #kokVehicleBar{display:none!important}',
            'body.kl-on .ota-section-toggle{display:none!important}',
            'body.kl-on .ota-section-body{display:none!important}',
            'body.kl-on .ota-card{display:none!important}',
            'body.kl-on .ota-section{padding:0!important;margin:0!important}',
            'body.kl-on .violation-card .card-top{display:none!important}',
            'body.kl-on .violation-card .card-expand-toggle{display:none!important}',
            'body.kl-on #klThemeBtn,body.kl-on #klFastBtn,body.kl-on .kl-vt{display:none!important}',
            'body.kl-on .active-keyword-indicator{margin:6px 12px 0!important;padding:6px 10px!important;font-size:11.5px!important;border-radius:10px!important}',

            '.kl-bar{margin:calc(8px + env(safe-area-inset-top)) 12px 0;padding:8px;background:linear-gradient(118deg,var(--kl-navy) 0%,var(--kl-navy2) 58%,#2A2145 100%);border:1px solid rgba(217,179,108,.42);border-radius:15px;box-shadow:0 4px 16px rgba(11,31,58,.24);max-width:776px}',
            '@media(min-width:800px){.kl-bar{margin-left:auto;margin-right:auto}}',
            '.kl-row{display:flex;align-items:center;gap:6px;min-width:0}',
            '.kl-chip{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:46px;padding:0 10px;border-radius:12px;border:1.5px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#DCE7F5;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;min-width:0;touch-action:manipulation;transition:transform .12s}',
            '.kl-chip:active{transform:scale(.96)}',
            '.kl-chip svg{width:16px;height:16px;flex:0 0 auto;opacity:.9}',
            '.kl-chip .tx{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
            '.kl-chip .cv{width:11px;height:11px;flex:0 0 auto;opacity:.65}',
            '.kl-chip.veh{flex:1 1 0;border-color:rgba(217,179,108,.62);background:rgba(217,179,108,.2);color:var(--kl-gold2)}',
            '.kl-chip.ota{flex:1 1 0}',
            '.kl-chip.empty{border-color:rgba(251,191,36,.6);background:rgba(217,119,6,.22);color:#FCD34D}',
            '.kl-chip.sos{flex:0 0 auto;width:56px;padding:0;background:linear-gradient(135deg,var(--kl-red),#991B1B);border-color:rgba(255,255,255,.4);color:#fff}',
            '.kl-chip.sos svg{width:22px;height:22px;opacity:1}',
            '.kl-addr{display:flex;align-items:flex-start;gap:7px;width:100%;margin-top:6px;padding:5px 4px 2px;border:0;background:transparent;color:#CFE0F2;font:inherit;font-size:12.5px;font-weight:700;line-height:1.35;cursor:pointer;text-align:left;touch-action:manipulation}',
            '.kl-addr svg{width:14px;height:14px;flex:0 0 auto;margin-top:2px;color:var(--kl-gold)}',
            '.kl-addr .tx{flex:1;min-width:0;white-space:normal;word-break:break-word}',
            '.kl-addr .cv{width:12px;height:12px;flex:0 0 auto;margin-top:2px;opacity:.55;color:#CFE0F2}',
            '.kl-addr.gps{align-items:center;justify-content:center;margin-top:7px;padding:0 12px;min-height:44px;border-radius:12px;border:1.5px solid rgba(47,128,237,.7);background:linear-gradient(135deg,var(--kl-blue),#123F7A);color:#fff;font-size:14px;font-weight:800}',
            '.kl-addr.gps svg{width:18px;height:18px;margin-top:0;color:#fff}',
            '.kl-addr.gps .tx{flex:0 1 auto;text-align:center;white-space:nowrap}',

            '.kl-pop{position:absolute;z-index:10040;background:var(--bg2,#fff);border:1.5px solid var(--kl-gold);border-radius:15px;box-shadow:0 16px 44px rgba(11,31,58,.4);display:none;overflow:hidden;width:min(330px,calc(100vw - 20px))}',
            '.kl-pop.on{display:block}',
            '.kl-pop-h{padding:10px 13px;background:linear-gradient(110deg,var(--kl-navy),var(--kl-navy2));color:var(--kl-gold2);font-size:10.5px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase}',
            '.kl-pop-b{padding:6px;max-height:min(360px,52vh);overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--kl-gold) rgba(0,0,0,.06)}',
            '.kl-pop-b::-webkit-scrollbar{width:10px}',
            '.kl-pop-b::-webkit-scrollbar-track{background:rgba(0,0,0,.05);border-radius:8px}',
            '.kl-pop-b::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--kl-gold),var(--kl-goldd));border-radius:8px;border:2px solid transparent;background-clip:padding-box}',
            '.kl-pop-b::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,var(--kl-gold2),var(--kl-gold));background-clip:padding-box}',
            '.kl-opt{display:block;width:100%;min-height:50px;padding:9px 13px;border:0;border-radius:11px;background:transparent;color:var(--text,#0B1F3A);font:inherit;font-size:14px;font-weight:700;cursor:pointer;text-align:left;touch-action:manipulation}',
            '.kl-opt:hover{background:var(--surface2,rgba(0,0,0,.05))}',
            '.kl-opt.on{background:var(--kl-navy);color:#fff}',
            '.kl-opt small{display:block;font-size:11.5px;font-weight:600;color:var(--text2,#64748B);margin-top:2px}',
            '.kl-opt.on small{color:#B9CBE2}',
            '.kl-opt.act{display:flex;align-items:center;justify-content:center;gap:9px;background:linear-gradient(135deg,var(--kl-blue),#123F7A);color:#fff;margin-bottom:6px}',
            '.kl-opt.act svg{width:18px;height:18px}',
            '.kl-in{width:100%;height:48px;padding:0 13px;border-radius:11px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0B1F3A);font:inherit;font-size:15px;margin-bottom:6px}',
            '.kl-in:focus{outline:0;border-color:var(--kl-gold);box-shadow:0 0 0 3px rgba(217,179,108,.22)}',
            '.kl-note{padding:9px 13px;font-size:12px;line-height:1.5;color:var(--text2,#64748B)}',
            '.kl-note.err{color:var(--kl-red)}',
            '.kl-note.ok{color:var(--kl-green)}',

            '#klSos{position:fixed;inset:0;z-index:10050;background:rgba(4,14,28,.82);display:none;align-items:flex-end;justify-content:center}',
            '#klSos.on{display:flex}',
            '.kl-sos-card{width:100%;max-width:520px;background:linear-gradient(170deg,#12294A,#0B1F3A);border-top:4px solid var(--kl-red);border-radius:22px 22px 0 0;padding:16px 14px calc(18px + env(safe-area-inset-bottom))}',
            '.kl-sos-h{display:flex;align-items:center;gap:10px;margin-bottom:12px;color:#fff}',
            '.kl-sos-h b{flex:1;font-size:17px;font-weight:800}',
            '.kl-sos-h button{width:44px;height:44px;border-radius:12px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center}',
            '.kl-sos-h button svg{width:18px;height:18px}',
            '.kl-sos-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}',
            '.kl-call{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:88px;border-radius:16px;text-decoration:none;border:2px solid rgba(255,255,255,.28);cursor:pointer;font:inherit}',
            '.kl-call b{font-size:34px;font-weight:900;line-height:1}',
            '.kl-call span{font-size:11px;font-weight:800;letter-spacing:.9px}',
            '.kl-call.c166{background:linear-gradient(140deg,#DC2626,#991B1B);color:#fff}',
            '.kl-call.c112{background:#fff;color:#B91C1C;border-color:#DC2626}',
            '.kl-call.c199{background:linear-gradient(140deg,#D97706,#9A3412);color:#fff}',
            '.kl-call.caid{background:linear-gradient(140deg,#1E5AA8,#123F7A);color:#fff}',
            '.kl-call.caid b{font-size:26px}',
            '.kl-sos-note{margin-top:11px;font-size:11.5px;line-height:1.5;color:#9FB6D4;text-align:center}',

            'body.kl-on .filters{flex-wrap:nowrap!important;justify-content:flex-start!important;overflow-x:auto;overflow-y:hidden;padding:4px 2px 8px!important;scrollbar-width:thin;scrollbar-color:var(--kl-gold) rgba(0,0,0,.06)}',
            'body.kl-on .filters::-webkit-scrollbar{height:7px}',
            'body.kl-on .filters::-webkit-scrollbar-track{background:rgba(0,0,0,.05);border-radius:6px}',
            'body.kl-on .filters::-webkit-scrollbar-thumb{background:linear-gradient(90deg,var(--kl-gold),var(--kl-goldd));border-radius:6px}',
            'body.kl-on .filters button{height:44px!important;min-height:44px!important;flex:0 0 auto!important}',
            'body.kl-on .filters-wrapper{padding-top:6px!important;padding-bottom:6px!important}',
            'body.kl-on .sort-wrapper{flex-wrap:nowrap!important;align-items:center;overflow-x:auto;overflow-y:hidden;gap:9px!important;padding-bottom:8px!important;scrollbar-width:thin;scrollbar-color:var(--kl-gold) rgba(0,0,0,.06)}',
            'body.kl-on .sort-wrapper::-webkit-scrollbar{height:7px}',
            'body.kl-on .sort-wrapper::-webkit-scrollbar-track{background:rgba(0,0,0,.05);border-radius:6px}',
            'body.kl-on .sort-wrapper::-webkit-scrollbar-thumb{background:linear-gradient(90deg,var(--kl-gold),var(--kl-goldd));border-radius:6px}',
            'body.kl-on .sort-label{flex:0 0 auto!important;color:var(--text2,#475569)!important}',
            'body.kl-on #sortSelect{flex:0 0 auto!important;width:186px;min-width:186px;height:44px}',

            'body.kl-on .violation-card{padding:0;overflow:hidden}',
            'body.kl-on .violation-card.kl-crim{border-left:5px solid #7F1D1D}',
            '.kl-c{padding:10px 13px 9px}',
            '.kl-r1{display:flex;align-items:flex-start;gap:10px}',
            '.kl-hd{flex:1;min-width:0}',
            '.kl-art{display:inline-block;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:calc(13.5px * var(--kl-scale));font-weight:800;color:var(--kl-navy);background:linear-gradient(135deg,var(--kl-gold2),var(--kl-gold));border-radius:7px;padding:2px 8px;margin-bottom:4px}',
            'body.dark .kl-art,body.kl-night .kl-art{color:#0B1F3A}',
            '.kl-ttl{font-size:calc(14.5px * var(--kl-scale));font-weight:700;line-height:1.3;color:var(--text,#0F172A)}',
            '.kl-fine{flex:0 0 auto;text-align:right;font-size:calc(27px * var(--kl-scale));font-weight:900;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}',
            '.kl-fine s{display:block;font-size:calc(12px * var(--kl-scale));font-weight:600;color:var(--muted,#94A3B8);margin-top:3px}',
            '.kl-fine .off{display:block;font-size:10px;font-weight:800;color:#9A3412;margin-top:3px}',

            '.kl-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}',
            '.kc{display:inline-flex;align-items:center;gap:5px;font-size:calc(11.5px * var(--kl-scale));font-weight:800;padding:4px 9px;border-radius:8px;border:1px solid transparent;white-space:nowrap;line-height:1.2}',
            '.kc svg{width:13px;height:13px;flex:0 0 auto}',
            '.kc.lic{background:rgba(220,38,38,.13);color:#9F1239;border-color:rgba(220,38,38,.34)}',
            '.kc.doc{background:rgba(124,58,237,.13);color:#5B21B6;border-color:rgba(124,58,237,.32)}',
            '.kc.pts{background:rgba(30,90,168,.13);color:#1E3A8A;border-color:rgba(30,90,168,.32)}',
            '.kc.imm{background:rgba(217,119,6,.15);color:#92400E;border-color:rgba(217,119,6,.36)}',
            '.kc.none{background:rgba(22,163,74,.13);color:#15803D;border-color:rgba(22,163,74,.32)}',
            '.kc.life{background:#7F1D1D;color:#fff;border-color:#7F1D1D}',
            '.kc.inf{background:#7F1D1D;color:#fff;border-color:#7F1D1D}',
            '.kc.crim{background:#7F1D1D;color:#fff;border-color:#7F1D1D;letter-spacing:.4px}',
            '.kc.half{background:rgba(22,163,74,.18);color:#14532D;border-color:rgba(22,163,74,.45)}',
            '.kc.dou{background:rgba(124,58,237,.16);color:#4C1D95;border-color:rgba(124,58,237,.4)}',
            '.kc.scale{background:var(--surface2,rgba(0,0,0,.05));color:var(--text2,#475569);border-color:var(--border,rgba(0,0,0,.1))}',
            'body.dark .kc.lic,body.kl-night .kc.lic{color:#FCA5A5}',
            'body.dark .kc.doc,body.kl-night .kc.doc{color:#C4B5FD}',
            'body.dark .kc.pts,body.kl-night .kc.pts{color:#93C5FD}',
            'body.dark .kc.imm,body.kl-night .kc.imm{color:#FCD34D}',
            'body.dark .kc.none,body.kl-night .kc.none{color:#86EFAC}',
            'body.dark .kc.half,body.kl-night .kc.half{color:#86EFAC}',
            'body.dark .kc.dou,body.kl-night .kc.dou{color:#C4B5FD}',

            '.kl-rec{display:inline-flex;align-items:center;gap:6px;margin-top:7px;min-height:36px;padding:0 12px;border-radius:10px;border:1.5px solid rgba(217,119,6,.5);background:linear-gradient(120deg,rgba(217,119,6,.16),rgba(217,179,108,.1));color:#8A4B08;font:inherit;font-size:calc(11.5px * var(--kl-scale));font-weight:800;cursor:pointer}',
            '.kl-rec svg{width:15px;height:15px;flex:0 0 auto}',
            '.kl-rec .rt{opacity:.75;font-weight:700}',
            '.kl-rec .rc{width:14px;height:14px;opacity:.6}',
            'body.dark .kl-rec,body.kl-night .kl-rec{color:#FCD34D;border-color:rgba(217,119,6,.6)}',

            '.kl-att{margin-top:7px}',
            '.kl-att-b{display:flex;align-items:center;gap:7px;width:100%;min-height:36px;padding:0 11px;border-radius:10px;border:1.5px solid rgba(220,38,38,.55);background:linear-gradient(120deg,rgba(220,38,38,.12),rgba(217,119,6,.1));color:#7F1D1D;font:inherit;font-size:calc(11px * var(--kl-scale));font-weight:900;letter-spacing:.9px;cursor:pointer;text-align:left;touch-action:manipulation}',
            '.kl-att-b svg{width:15px;height:15px;flex:0 0 auto;color:#DC2626}',
            '.kl-att-b .n{margin-left:auto;display:inline-flex;align-items:center;font-size:10px;font-weight:800;letter-spacing:.2px;background:#DC2626;color:#fff;border-radius:999px;padding:2px 8px}',
            '.kl-att-b .cv{width:13px;height:13px;flex:0 0 auto;transition:transform .2s}',
            '.kl-att-b.on .cv{transform:rotate(180deg)}',
            '.kl-att-b.on{background:linear-gradient(120deg,rgba(220,38,38,.2),rgba(217,119,6,.16))}',
            'body.dark .kl-att-b,body.kl-night .kl-att-b{color:#FCA5A5}',
            '.kl-att-p{display:none;margin-top:6px;border-left:3px solid #DC2626;border-radius:0 10px 10px 0;background:var(--surface2,rgba(0,0,0,.04));padding:8px 10px}',
            '.kl-att-p.open{display:block;animation:fadeSlideDown .18s ease}',
            '.kl-ai{padding:7px 0;border-top:1px solid var(--border,rgba(0,0,0,.07))}',
            '.kl-ai:first-child{border-top:0;padding-top:0}',
            '.kl-ai:last-child{padding-bottom:0}',
            '.kl-ai b{display:flex;align-items:center;gap:6px;font-size:calc(11.5px * var(--kl-scale));font-weight:800;line-height:1.3}',
            '.kl-ai b i{width:6px;height:6px;border-radius:50%;flex:0 0 auto;font-style:normal}',
            '.kl-ai p{margin:3px 0 0;font-size:calc(11px * var(--kl-scale));line-height:1.5;color:var(--text2,#42536B)}',
            '.kl-ai.danger b{color:#9F1239}.kl-ai.danger b i{background:#DC2626}',
            '.kl-ai.warn b{color:#92400E}.kl-ai.warn b i{background:#D97706}',
            '.kl-ai.info b{color:#1E3A8A}.kl-ai.info b i{background:#1E5AA8}',
            '.kl-ai.ok b{color:#14532D}.kl-ai.ok b i{background:#16A34A}',
            'body.dark .kl-ai.danger b,body.kl-night .kl-ai.danger b{color:#FCA5A5}',
            'body.dark .kl-ai.warn b,body.kl-night .kl-ai.warn b{color:#FCD34D}',
            'body.dark .kl-ai.info b,body.kl-night .kl-ai.info b{color:#93C5FD}',
            'body.dark .kl-ai.ok b,body.kl-night .kl-ai.ok b{color:#86EFAC}',

            '.kl-r3{display:flex;align-items:center;gap:6px;margin-top:8px}',
            '.kl-r3 .sp{flex:1;min-width:0}',
            '.kl-desc-b{display:inline-flex;align-items:center;gap:6px;height:44px;padding:0 12px;border-radius:11px;border:1px solid var(--border,rgba(0,0,0,.1));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);font:inherit;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '.kl-desc-b svg{width:14px;height:14px}',
            '.kl-desc-b.on{background:var(--kl-navy);border-color:var(--kl-navy);color:#fff}',
            '.kl-ib{flex:0 0 auto;width:48px;height:48px;border-radius:12px;border:1.5px solid var(--border,rgba(0,0,0,.1));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);cursor:pointer;display:grid;place-items:center;padding:0}',
            '.kl-ib svg{width:21px;height:21px}',
            '.kl-ib.fav.on{background:linear-gradient(135deg,#FFF3D6,#FDE9BE);border-color:var(--kl-gold);color:#B8860B}',
            '.kl-ib.sel.on{background:linear-gradient(135deg,var(--kl-navy),var(--kl-navy3));border-color:var(--kl-navy);color:#fff}',
            '.kl-hidden-check{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important}',
            'body.kl-on .sign-icons-row{margin:8px 0 0!important}',
            '.kl-fulldesc{display:none;font-size:calc(12.5px * var(--kl-scale));line-height:1.6;color:var(--text2,#42536B);background:var(--surface2,rgba(0,0,0,.04));border-left:3px solid var(--kl-gold);border-radius:0 10px 10px 0;padding:10px 12px;margin-top:9px}',
            '.kl-fulldesc.open{display:block;animation:fadeSlideDown .2s ease}',

            '.violation-card.kl-hit{animation:klHit 1.5s ease}',
            '@keyframes klHit{0%{box-shadow:0 0 0 0 rgba(217,179,108,.9)}35%{box-shadow:0 0 0 6px rgba(217,179,108,.55)}100%{box-shadow:0 0 0 0 rgba(217,179,108,0)}}',

            /* ΔΙΑΚΡΙΤΙΚΟ BRANDING + COPYRIGHT στο τέλος της λίστας */
            '#klBrand{max-width:776px;margin:22px auto 26px;padding:16px 18px 14px;display:flex;align-items:center;gap:12px;border-top:1px solid var(--border,rgba(0,0,0,.09));opacity:.92}',
            '#klBrand .mk{flex:0 0 auto;width:34px;height:34px;opacity:.85}',
            '#klBrand .mk svg{width:34px;height:34px;display:block}',
            '#klBrand .tx{flex:1;min-width:0}',
            '#klBrand .nm{font-size:13px;font-weight:800;letter-spacing:.3px;color:var(--text2,#475569);line-height:1.25}',
            '#klBrand .cr{display:block;margin-top:3px;font-size:11.5px;font-weight:700;color:var(--muted,#94A3B8);letter-spacing:.2px}',
            '#klBrand .vr{display:block;margin-top:2px;font-size:10px;font-weight:700;letter-spacing:.5px;color:var(--muted,#94A3B8);opacity:.8}',
            '#klBrand .inst{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 12px;border-radius:10px;border:1px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '#klBrand .inst svg{width:15px;height:15px}',
            '#klBrand .inst:active{transform:scale(.97)}',
            'body.dark #klBrand,body.kl-night #klBrand{border-top-color:rgba(217,179,108,.18)}',
            'body.dark #klBrand .nm,body.kl-night #klBrand .nm{color:#C0A876}',
            '@media(max-width:380px){#klBrand{padding:14px 14px 12px;gap:10px}#klBrand .mk,#klBrand .mk svg{width:30px;height:30px}#klBrand .nm{font-size:12px}#klBrand .cr{font-size:11px}}',

            '.kl-tot{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:2px 0 6px;min-width:0}',
            '.kl-tot .amt{font-size:22px;font-weight:900;color:var(--kl-red);line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}',
            '.kl-tot .amt.dou{color:#5B21B6}',
            '.kl-tot .lbl{display:block;font-size:9px;font-weight:800;letter-spacing:.7px;color:var(--text2,#5B6B80);text-transform:uppercase;margin-bottom:3px}',
            '.kl-tot .meta{flex:1 1 100%;font-size:11.5px;font-weight:700;color:var(--text2,#5B6B80);line-height:1.35}',
            'body.kl-on .selection-footer .actions .pdf-btn{background:linear-gradient(135deg,var(--kl-gold),var(--kl-goldd))!important;color:var(--kl-navy)!important;font-weight:800!important;padding:9px 18px!important;min-height:44px}',
            'body.kl-on .selection-footer .actions .clear-btn-sel{min-height:44px}',
            'body.kl-on #pfBadge{font-size:10.5px;padding:5px 9px}',

            'body.kl-sun{--bg:#FFFFFF;--bg2:#FFFFFF;--bg3:#F0F3F7;--surface:#FFFFFF;--surface2:rgba(0,0,0,.06);--border:rgba(0,0,0,.28);--text:#000000;--text2:#1A1A1A;--muted:#3A3A3A;--card-bg:#FFFFFF;--blur:0px}',
            'body.kl-sun .violation-card{border-width:2px;box-shadow:none}',
            'body.kl-sun .kc{border-width:1.5px;font-weight:900}',
            'body.kl-sun .kl-att-b{border-width:2px}',
            'body.kl-night{--bg:#050D1A;--bg2:#0A1526;--bg3:#10203A;--surface:rgba(10,21,38,.9);--surface2:rgba(217,179,108,.08);--border:rgba(217,179,108,.18);--text:#E8D5A8;--text2:#C0A876;--muted:#8A7648;--card-bg:rgba(10,21,38,.92);--red:#E05252;--blue:#5A8FC7;--purple:#B79BE0;--green:#6FBF87;--orange:#D9A05B}',
            'body.kl-night .kl-bar{background:linear-gradient(118deg,#0A1526,#10203A)}',
            'body.kl-night .kl-art{background:linear-gradient(135deg,#C9A96A,#9A7B3F);color:#0A1526}',
            'body.kl-night .kl-fine{color:#E05252!important}',
            'body.kl-night .kl-tot .amt{color:#E05252}',
            'body.kl-night .selection-footer,body.kl-night .bottom-nav{background:#0A1526}',
            'body.kl-fast *{animation:none!important;transition:none!important;backdrop-filter:none!important}',

            '#klIab{display:none;margin:calc(8px + env(safe-area-inset-top)) 12px 0;padding:12px 13px;background:linear-gradient(120deg,#7F1D1D,#991B1B);border:1.5px solid rgba(255,255,255,.28);border-radius:14px;color:#fff;max-width:776px}',
            '#klIab.on{display:block}',
            '#klIab b{display:block;font-size:13.5px;font-weight:800;margin-bottom:5px}',
            '#klIab p{margin:0 0 9px;font-size:12px;line-height:1.5;color:#FEE2E2}',
            '#klIab .row{display:flex;gap:7px}',
            '#klIab button{flex:1;min-height:44px;border-radius:11px;border:0;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer}',
            '#klIab .cp{background:#fff;color:#991B1B}',
            '#klIab .ds{background:rgba(255,255,255,.16);color:#fff;border:1.5px solid rgba(255,255,255,.35)}',

            '@media(max-width:380px){.kl-chip{font-size:12px;padding:0 8px}.kl-chip.sos{width:50px}.kl-addr{font-size:12px}.kl-fine{font-size:calc(24px * var(--kl-scale))}.kl-bar{margin-left:8px;margin-right:8px}.kl-ib{width:46px;height:46px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ------------------------------------------------------------
    // ΘΕΜΑ / ΚΛΙΜΑΚΑ / ΑΠΟΔΟΣΗ
    // ------------------------------------------------------------
    function applyTheme() {
        const b = document.body;
        b.classList.remove('kl-sun', 'kl-night');
        let dark = false;
        if (st.theme === 'dark') dark = true;
        else if (st.theme === 'night') { dark = true; b.classList.add('kl-night'); }
        else if (st.theme === 'sun') b.classList.add('kl-sun');
        else if (st.theme === 'auto') { try { dark = window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {} }
        b.classList.toggle('dark', dark);
        try { localStorage.setItem('kok_dark_mode', dark ? 'true' : 'false'); } catch (e) {}
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', st.theme === 'night' ? '#050D1A' : (dark ? '#04152E' : '#0B1F3A'));
    }
    function applyScale() { document.documentElement.style.setProperty('--kl-scale', String(st.scale)); }
    function applyFast() { document.body.classList.toggle('kl-fast', st.fast); }
    function savePrefs() {
        try {
            localStorage.setItem(THEME_KEY, st.theme);
            localStorage.setItem(SCALE_KEY, String(st.scale));
            localStorage.setItem(FAST_KEY, st.fast ? '1' : '0');
            localStorage.setItem(SORT_KEY, st.sort);
        } catch (e) {}
    }
    function notifyView() { try { window.dispatchEvent(new CustomEvent('klviewchange', { detail: getView() })); } catch (e) {} }
    function rerender() { if (typeof window.render === 'function') { try { window.render(); } catch (e) {} } }

    function getView() { return { theme: st.theme, scale: st.scale, fast: st.fast, sort: st.sort, themes: THEMES.slice(), scaleMin: SCALE_MIN, scaleMax: SCALE_MAX }; }
    function setTheme(id) {
        if (!THEMES.some(function (t) { return t.id === id; })) return getView();
        st.theme = id; applyTheme(); savePrefs(); rerender(); notifyView(); return getView();
    }
    function setScale(n) {
        let v = parseFloat(n);
        if (!isFinite(v)) return getView();
        if (v > 3) v = v / 100;
        v = Math.max(SCALE_MIN, Math.min(SCALE_MAX, Math.round(v * 100) / 100));
        st.scale = v; applyScale(); savePrefs(); notifyView(); return getView();
    }
    function setFast(on) { st.fast = !!on; applyFast(); savePrefs(); notifyView(); return getView(); }
    function resetView() {
        st.theme = 'auto'; st.scale = 1; st.fast = false;
        applyTheme(); applyScale(); applyFast(); savePrefs(); rerender(); notifyView(); return getView();
    }

    function canInstall() { return !!installEvt && !standalone(); }
    function doInstall() {
        if (!installEvt) { toast('Η εγκατάσταση γίνεται από το μενού του browser: «Προσθήκη στην αρχική οθόνη».'); return; }
        try {
            installEvt.prompt();
            installEvt.userChoice.then(function () { installEvt = null; paintBrand(); }).catch(function () {});
        } catch (e) { toast('Η εγκατάσταση γίνεται από το μενού του browser.'); }
    }
    function brandInfo() {
        return { app: APPNAME, author: AUTHOR, version: dataVersion(), installed: standalone(), canInstall: canInstall() };
    }

    // ------------------------------------------------------------
    // BAR
    // ------------------------------------------------------------
    function buildBar() {
        if (document.getElementById('klBar')) return;
        const anchor = document.querySelector('.filters-wrapper') || document.querySelector('.ota-section') || document.querySelector('.sort-wrapper');
        if (!anchor || !anchor.parentNode) return;

        const bar = document.createElement('div');
        bar.className = 'kl-bar'; bar.id = 'klBar';
        bar.innerHTML =
            '<div class="kl-row">' +
            '<button type="button" class="kl-chip veh" data-pop="veh" aria-label="Τύπος οχήματος"></button>' +
            '<button type="button" class="kl-chip ota" data-pop="ota" aria-label="Δήμος και κωδικός ΟΤΑ"></button>' +
            '<button type="button" class="kl-chip sos" data-sos aria-label="Έκτακτη ανάγκη">' + I.sos + '</button>' +
            '</div>' +
            '<button type="button" class="kl-addr" data-pop="addr" aria-label="Σημείο ελέγχου"></button>';
        anchor.parentNode.insertBefore(bar, anchor);

        const pop = document.createElement('div');
        pop.className = 'kl-pop'; pop.id = 'klPop';
        document.body.appendChild(pop);

        const sos = document.createElement('div');
        sos.id = 'klSos';
        sos.setAttribute('role', 'dialog');
        sos.innerHTML =
            '<div class="kl-sos-card"><div class="kl-sos-h">' + I.sos + '<b>Έκτακτη ανάγκη</b>' +
            '<button type="button" data-sos-close aria-label="Κλείσιμο">' + I.close + '</button></div>' +
            '<div class="kl-sos-grid">' +
            '<a class="kl-call c166" href="tel:166"><b>166</b><span>ΕΚΑΒ</span></a>' +
            '<a class="kl-call c112" href="tel:112"><b>112</b><span>ΕΥΡΩΠΑΪΚΟ</span></a>' +
            '<a class="kl-call c199" href="tel:199"><b>199</b><span>ΠΥΡΟΣΒΕΣΤΙΚΗ</span></a>' +
            '<button type="button" class="kl-call caid" data-aid><b>ΠΡΩΤΕΣ</b><span>ΒΟΗΘΕΙΕΣ</span></button>' +
            '</div><p class="kl-sos-note">Η κλήση ξεκινά αμέσως.</p></div>';
        document.body.appendChild(sos);

        els = {
            bar: bar, pop: pop, sos: sos,
            veh: bar.querySelector('[data-pop="veh"]'),
            ota: bar.querySelector('[data-pop="ota"]'),
            addr: bar.querySelector('[data-pop="addr"]')
        };

        bar.addEventListener('click', function (e) {
            const t = e.target;
            const c = t.closest ? t.closest('[data-pop]') : null;
            if (c) { e.stopPropagation(); showPop(c.getAttribute('data-pop'), c); return; }
            if (t.closest && t.closest('[data-sos]')) openSos();
        });

        sos.addEventListener('click', function (e) {
            const t = e.target;
            if (t === sos || (t.closest && t.closest('[data-sos-close]'))) { closeSos(); return; }
            if (t.closest && t.closest('[data-aid]')) {
                closeSos();
                setTimeout(function () { if (typeof window.openFirstAidLightbox === 'function') window.openFirstAidLightbox(); }, 180);
            }
        });

        pop.addEventListener('click', onPopClick);
        pop.addEventListener('input', function (e) { if (e.target.matches('[data-ota-q]')) renderOtaOptions(e.target.value); });
        pop.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.target.matches('[data-addr-in]')) { e.preventDefault(); saveAddress(e.target.value); }
        });
        document.addEventListener('click', function (e) {
            if (!st.pop) return;
            if (pop.contains(e.target) || (e.target.closest && e.target.closest('[data-pop]'))) return;
            closePop();
        });
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            if (sos.classList.contains('on')) { closeSos(); return; }
            if (st.pop) closePop();
        });
        window.addEventListener('scroll', function () { if (st.pop) closePop(); }, { passive: true });

        buildSort();
        paintBar();
    }

    function openSos() {
        els.sos.classList.add('on');
        document.body.classList.add('modal-open');
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }
    function closeSos() {
        els.sos.classList.remove('on');
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
        else document.body.classList.remove('modal-open');
    }
    function closePop() { if (els && els.pop) { els.pop.classList.remove('on'); els.pop.onclick = null; } st.pop = null; }

    function showPop(kind, anchor) {
        if (st.pop === kind) { closePop(); return; }
        st.pop = kind;
        const p = els.pop;
        p.onclick = null;
        if (kind === 'veh') {
            p.innerHTML = '<div class="kl-pop-h">Τύπος οχήματος</div><div class="kl-pop-b">' +
                Object.keys(VEH).map(function (k) {
                    return '<button type="button" class="kl-opt' + (vehicleKey() === k ? ' on' : '') + '" data-veh="' + k + '">' +
                        esc(VEH[k].full) + (k === 'moto' ? '<small>Ήμισυ προστίμων στάθμευσης — 38§11</small>' : '') + '</button>';
                }).join('') + '</div>';
        } else if (kind === 'ota') {
            p.innerHTML = '<div class="kl-pop-h">Δήμος · κωδικός ΟΤΑ</div><div class="kl-pop-b">' +
                '<button type="button" class="kl-opt act" data-geo-ota>' + I.target + ' Αυτόματος εντοπισμός δήμου</button>' +
                '<input class="kl-in" data-ota-q placeholder="Αναζήτηση δήμου…" autocomplete="off"><div data-ota-list></div></div>';
            renderOtaOptions('');
        } else {
            const a = currentAddress();
            p.innerHTML = '<div class="kl-pop-h">Σημείο ελέγχου</div><div class="kl-pop-b">' +
                '<button type="button" class="kl-opt act" data-geo-addr>' + I.target + ' Πού βρίσκομαι τώρα</button>' +
                '<input class="kl-in" data-addr-in placeholder="Οδός και αριθμός / Ε.Ο. χλμ / ύψος…" value="' + esc(a) + '" autocomplete="off">' +
                '<button type="button" class="kl-opt" data-addr-save style="text-align:center;background:var(--surface2,rgba(0,0,0,.05))">Αποθήκευση</button>' +
                '<div class="kl-note" data-geo-note>Ο δήμος προέρχεται από τα τοπικά όρια. Η διεύθυνση μένει μόνο στη συσκευή.</div></div>';
        }
        p.classList.add('on');
        const r = anchor.getBoundingClientRect();
        p.style.top = (r.bottom + window.scrollY + 6) + 'px';
        const w = p.offsetWidth || 320;
        p.style.left = Math.max(10, Math.min(r.left, window.innerWidth - w - 10)) + 'px';
        if (kind === 'ota') { const i = p.querySelector('[data-ota-q]'); if (i) setTimeout(function () { i.focus(); }, 80); }
    }

    function renderOtaOptions(q) {
        const box = els.pop.querySelector('[data-ota-list]');
        if (!box) return;
        const list = otaCatalog();
        if (!list.length) { setHtml(box, '<div class="kl-note">Η λίστα δήμων φορτώνει ακόμη.</div>'); return; }
        const nq = nz(q);
        const hits = list.filter(function (o) { return !nq || nz((o.name || '') + ' ' + (o.code || '')).indexOf(nq) >= 0; }).slice(0, 50);
        if (!hits.length) { setHtml(box, '<div class="kl-note">Δεν βρέθηκε δήμος.</div>'); return; }
        const cur = currentOta();
        setHtml(box, hits.map(function (o) {
            return '<button type="button" class="kl-opt' + (cur && cur.code === o.code ? ' on' : '') + '" data-ota="' + esc(o.code) + '">' +
                esc(o.name) + '<small>Κωδικός ' + esc(o.code) + '</small></button>';
        }).join(''));
    }

    function onPopClick(e) {
        const t = e.target;
        const hit = function (s) { return t.closest ? t.closest(s) : null; };
        const v = hit('[data-veh]');
        if (v) {
            const k = v.getAttribute('data-veh');
            closePop();
            if (typeof window.setVehicle === 'function') window.setVehicle(k);
            else { try { localStorage.setItem('kok_vehicle', k); } catch (err) {} rerender(); }
            paintBar(); return;
        }
        const o = hit('[data-ota]');
        if (o) { applyOta(o.getAttribute('data-ota')); return; }
        if (hit('[data-geo-ota]')) { runGeo('ota'); return; }
        if (hit('[data-geo-addr]')) { runGeo('addr'); return; }
        if (hit('[data-addr-save]')) { const i = els.pop.querySelector('[data-addr-in]'); saveAddress(i ? i.value : ''); }
    }

    function applyOta(code) {
        const o = otaCatalog().find(function (x) { return String(x.code) === String(code); });
        if (!o) return;
        if (typeof window.selectOta === 'function') { try { window.selectOta(o, true); } catch (e) {} }
        else { try { localStorage.setItem('kok_selected_ota', JSON.stringify(o)); } catch (e) {} }
        closePop(); paintBar();
        toast('Δήμος: ' + o.name + ' (' + o.code + ')');
    }

    function saveAddress(text) {
        const t = String(text || '').trim();
        if (typeof window.updateAddress === 'function') { try { window.updateAddress(t); } catch (e) {} }
        else { try { localStorage.setItem('kok_last_address', t); } catch (e) {} }
        closePop(); paintBar();
        toast(t ? 'Σημείο: ' + t : 'Το σημείο καθαρίστηκε.');
    }

    function runGeo(kind) {
        const note = els.pop.querySelector('[data-geo-note]');
        const say = function (m, c) { if (note) { note.textContent = m; note.className = 'kl-note' + (c ? ' ' + c : ''); } };
        const fn = kind === 'ota' ? 'detectLocation' : 'detectAddress';
        let started = false;
        try { if (typeof window[fn] === 'function') { window[fn](); started = true; } } catch (e) {}
        if (!started) { say('Ο εντοπισμός δεν είναι διαθέσιμος.', 'err'); return; }
        say('Λήψη τοποθεσίας…');
        const before = { ota: JSON.stringify(currentOta()), addr: currentAddress() };
        let ticks = 0;
        if (geoWatch) clearInterval(geoWatch);
        geoWatch = setInterval(function () {
            ticks++;
            const nO = JSON.stringify(currentOta()), nA = currentAddress();
            paintBar();
            if (nO !== before.ota || nA !== before.addr) {
                clearInterval(geoWatch); geoWatch = null;
                const i = els.pop.querySelector('[data-addr-in]');
                if (i && nA) i.value = nA;
                say('Ενημερώθηκε.', 'ok');
                setTimeout(function () { closePop(); paintBar(); }, 900);
            } else if (ticks > 50) { clearInterval(geoWatch); geoWatch = null; say('Δεν ελήφθη τοποθεσία.', 'err'); }
        }, 400);
    }

    function paintBar() {
        if (!els) return;
        setHtml(els.veh, I.wheel + '<span class="tx">' + esc(VEH[vehicleKey()].short) + '</span><span class="cv">' + I.chev + '</span>');
        const o = currentOta();
        setHtml(els.ota, I.bank + '<span class="tx">' + (o ? esc(o.code) : 'ΟΤΑ') + '</span><span class="cv">' + I.chev + '</span>');
        els.ota.classList.toggle('empty', !o);
        els.ota.title = o ? o.name + ' (' + o.code + ')' : 'Επιλογή δήμου';
        const a = currentAddress();
        if (a) {
            els.addr.className = 'kl-addr';
            setHtml(els.addr, I.pin + '<span class="tx">' + esc(a) + '</span><span class="cv">' + I.pencil + '</span>');
        } else {
            els.addr.className = 'kl-addr gps';
            setHtml(els.addr, I.target + '<span class="tx">Πού βρίσκομαι τώρα</span>');
        }
    }

    // ------------------------------------------------------------
    // BRANDING — διακριτικά στο τέλος της λίστας
    // ------------------------------------------------------------
    function brandAnchor() {
        const lm = document.getElementById('loadMore') || document.querySelector('.load-more');
        if (lm && lm.parentNode) return { node: lm, where: 'after' };
        const list = document.getElementById('list') || document.querySelector('.list');
        if (list && list.parentNode) return { node: list, where: 'after' };
        const main = document.querySelector('main') || document.getElementById('app');
        if (main) return { node: main, where: 'append' };
        return null;
    }

    function buildBrand() {
        if (document.getElementById('klBrand')) return;
        const a = brandAnchor();
        if (!a) return;
        const el = document.createElement('div');
        el.id = 'klBrand';
        el.innerHTML =
            '<span class="mk">' + I.mark + '</span>' +
            '<span class="tx"><span class="nm">' + esc(APPNAME) + '</span>' +
            '<span class="cr">© ' + esc(AUTHOR) + '</span>' +
            '<span class="vr" data-kl-ver></span></span>' +
            '<button type="button" class="inst" data-kl-inst hidden>' + I.down + 'Εγκατάσταση</button>';
        if (a.where === 'after') a.node.parentNode.insertBefore(el, a.node.nextSibling);
        else a.node.appendChild(el);
        el.addEventListener('click', function (e) {
            if (e.target.closest && e.target.closest('[data-kl-inst]')) doInstall();
        });
        paintBrand();
    }

    function paintBrand() {
        const el = document.getElementById('klBrand');
        if (!el) return;
        const v = dataVersion();
        const vr = el.querySelector('[data-kl-ver]');
        if (vr) vr.textContent = v ? 'Δεδομένα ' + v : '';
        const inst = el.querySelector('[data-kl-inst]');
        if (inst) inst.hidden = !canInstall();
    }

    // ------------------------------------------------------------
    // ΤΑΞΙΝΟΜΗΣΗ
    // ------------------------------------------------------------
    function buildSort() {
        const sel = document.getElementById('sortSelect');
        if (!sel) return;
        if (!sel.querySelector('option[value="frequent"]')) {
            const opt = document.createElement('option');
            opt.value = 'frequent'; opt.textContent = 'Συχνές στο πεδίο';
            sel.insertBefore(opt, sel.firstChild);
        }
        sel.value = st.sort;
        if (sel.value !== st.sort) { st.sort = 'severity-asc'; sel.value = st.sort; }
        if (!sel.__kl) {
            sel.__kl = true;
            sel.addEventListener('change', function () {
                st.sort = this.value; savePrefs(); notifyView();
                if (typeof window.setSort === 'function') window.setSort(this.value);
            });
        }
        if (st.sort === 'frequent') { try { currentSort = 'frequent'; } catch (e) {} }
        ['klThemeBtn', 'klFastBtn'].forEach(function (id) {
            const el = document.getElementById(id);
            if (el && el.parentNode) el.parentNode.removeChild(el);
        });
        const host = document.querySelector('.sort-wrapper');
        if (host) host.querySelectorAll('.kl-vt').forEach(function (el) { el.parentNode.removeChild(el); });
    }

    function frequentScore(v, counts) {
        let s = 0;
        try { if (typeof favorites !== 'undefined' && favorites[v.id]) s += 100000; } catch (e) {}
        s += (counts[v.id] || 0) * 1000;
        const tokens = articleTokens(v.article);
        for (let i = 0; i < COMMON_ARTICLES.length; i++) {
            if (tokens.some(function (t) { return COMMON_ARTICLES[i].test(t); })) { s += 5000 - i * 100; break; }
        }
        if (v.category === 'υποτροπή') s -= 3000;
        s += (typeof v.severity === 'number' ? v.severity : 0) * 10;
        return s;
    }

    function hookSort() {
        if (typeof window.sortData !== 'function' || window.sortData.__kl) return;
        const orig = window.sortData;
        const w = function (items, boostIds) {
            let mode = st.sort;
            try { if (typeof currentSort !== 'undefined') mode = currentSort; } catch (e) {}
            if (mode !== 'frequent') return orig(items, boostIds);
            const counts = ledgerCounts();
            const boost = boostIds && boostIds.size ? boostIds : null;
            return items.slice().sort(function (a, b) {
                if (boost) { const ba = boost.has(a.id) ? 0 : 1, bb = boost.has(b.id) ? 0 : 1; if (ba !== bb) return ba - bb; }
                const d = frequentScore(b, counts) - frequentScore(a, counts);
                return d !== 0 ? d : a.id - b.id;
            });
        };
        w.__kl = true; window.sortData = w;
    }

    function hookToast() {
        if (typeof window.showToast !== 'function' || window.showToast.__kl) return;
        const orig = window.showToast;
        const w = function (msg) {
            const r = orig.apply(this, arguments);
            try {
                if (typeof msg === 'string' && msg.indexOf('Κοντά σε όριο') === 0) {
                    setTimeout(function () { if (els && els.ota && !st.pop) showPop('ota', els.ota); }, 500);
                }
            } catch (e) {}
            return r;
        };
        w.__kl = true; window.showToast = w;
    }

    // ------------------------------------------------------------
    // ΚΑΡΤΑ
    // ------------------------------------------------------------
    function fineColor(v, s) {
        const total = s.licenseDays + s.documentDays;
        if (v.criminal || s.lifeLicense) return '#7F1D1D';
        if (total >= 180) return 'var(--kl-red)';
        if (total >= 70) return '#EA580C';
        if (total >= 40) return 'var(--kl-amber)';
        if (total > 0) return '#B45309';
        return 'var(--kl-green)';
    }

    function sanctionChips(v, s, m) {
        const chips = [];
        if (s.lifeLicense) chips.push('<span class="kc life">' + I.card + 'Δίπλωμα δια βίου</span>');
        else if (s.licenseDays > 0) chips.push('<span class="kc lic">' + I.card + 'Δίπλ. ' + s.licenseDays + ' ημ.</span>');
        if (s.documentDays > 0) chips.push('<span class="kc doc">' + I.plate + 'Στοιχ. ' + s.documentDays + ' ημ.</span>');
        if (s.immobilizationDays > 0) chips.push('<span class="kc imm">' + I.warn + 'Ακινητ. ' + s.immobilizationDays + ' ημ.</span>');
        if (m.immobilizationHours) chips.push('<span class="kc imm">' + I.clock + 'Ακινητ. ' + m.immobilizationHours + ' ωρών</span>');
        if (m.indefinite) chips.push('<span class="kc inf">' + I.warn + 'Αόριστη αφαίρεση</span>');
        if (v.points > 0) chips.push('<span class="kc pts">' + I.star + 'ΣΕΣΟ ' + v.points + '</span>');
        if (!chips.length) chips.push('<span class="kc none">' + I.check + 'Καμία αφαίρεση</span>');
        if (v.criminal) chips.push('<span class="kc crim">ΠΛΗΜΜΕΛΗΜΑ</span>');
        if (halfOn(v)) chips.push('<span class="kc half">½ 38§11</span>');
        if (beneficiaryOf(v) === 'dou') chips.push('<span class="kc dou">' + I.cash + 'υπέρ Δημοσίου</span>');
        const sev = scaleLabel(v);
        if (sev) chips.push('<span class="kc scale">' + esc(sev) + '</span>');
        return chips.join('');
    }

    function renderCardKL(v) {
        const s = sanctionsOf(v);
        const m = metaFor(v);
        const half = halfOn(v);
        const f = fineOf(v);
        const isSel = (typeof selectedIds !== 'undefined' && selectedIds.has(v.id));
        const isFav = (typeof favorites !== 'undefined' && favorites[v.id]);
        const descOpen = (typeof openDescriptions !== 'undefined' && openDescriptions[v.id]) || false;
        const rec = recidiveInfo(v);
        const items = attentionItems(v);
        const attOpen = !!openAtt[v.id];

        let fineHtml = typeof f === 'number' ? fmt(f) + (half ? '<s>' + fmt(v.fine) + '</s>' : '') : esc(f);
        if (m.offloader) fineHtml += '<span class="off">+' + fmt(m.offloader) + ' φόρτ.</span>';
        else if (m.offloaderRange) fineHtml += '<span class="off">+' + m.offloaderRange[0] + '–' + m.offloaderRange[1] + '€ φόρτ.</span>';

        const recBadge = rec
            ? '<button type="button" class="kl-rec" onclick="klOpenRecidive(\'' + rec.key + '\')">' + I.repeat +
              '<span>Έλεγχος υποτροπής</span>' + (rec.times.length ? '<span class="rt">' + rec.times.join(' · ') + '</span>' : '') +
              '<span class="rc">' + I.chev + '</span></button>' : '';

        let attHtml = '';
        if (items.length) {
            const critical = items.some(function (i) { return i.tone === 'danger'; });
            attHtml = '<div class="kl-att">' +
                '<button type="button" class="kl-att-b' + (attOpen ? ' on' : '') + '" onclick="klToggleAtt(' + v.id + ')" aria-expanded="' + (attOpen ? 'true' : 'false') + '">' +
                I.warn + '<span>ΠΡΟΣΟΧΗ</span><span class="n">' + items.length + (critical ? ' · κρίσιμο' : '') + '</span>' +
                '<span class="cv">' + I.chev + '</span></button>' +
                '<div class="kl-att-p' + (attOpen ? ' open' : '') + '">' +
                items.map(function (i) { return '<div class="kl-ai ' + i.tone + '"><b><i></i>' + esc(i.title) + '</b><p>' + esc(i.text) + '</p></div>'; }).join('') +
                '</div></div>';
        }

        const signs = (typeof window.safeRenderSignIcons === 'function') ? window.safeRenderSignIcons(v.name, v.id) : '';
        const hasDesc = !!v.fullDescription;

        return '<div class="violation-card' + (isSel ? ' selected' : '') + (v.criminal ? ' kl-crim' : '') + '" data-vid="' + v.id + '">' +
            '<input type="checkbox" class="select-check kl-hidden-check" data-id="' + v.id + '"' + (isSel ? ' checked' : '') + ' tabindex="-1" aria-hidden="true">' +
            '<div class="kl-c">' +
            '<div class="kl-r1"><div class="kl-hd"><span class="kl-art">' + esc(v.article) + '</span>' +
            '<div class="kl-ttl">' + esc(stripSigns(v.name)) + '</div></div>' +
            '<div class="kl-fine" style="color:' + fineColor(v, s) + '">' + fineHtml + '</div></div>' +
            '<div class="kl-chips">' + sanctionChips(v, s, m) + '</div>' +
            recBadge + attHtml + signs +
            '<div class="kl-r3">' +
            (hasDesc ? '<button type="button" class="kl-desc-b' + (descOpen ? ' on' : '') + '" onclick="toggleDescription(' + v.id + ')">' +
                I.doc + '<span>' + (descOpen ? 'Απόκρυψη' : 'Περιγραφή') + '</span></button>' : '') +
            '<span class="sp"></span>' +
            '<button type="button" class="kl-ib fav' + (isFav ? ' on' : '') + '" onclick="toggleFavorite(' + v.id + ')" aria-label="Αγαπημένο">' + (isFav ? I.starOn : I.star) + '</button>' +
            '<button type="button" class="kl-ib sel' + (isSel ? ' on' : '') + '" onclick="toggleSelection(' + v.id + ')" aria-label="Προσθήκη στη σύνοψη">' + (isSel ? I.check : I.plus) + '</button>' +
            '</div>' +
            (hasDesc ? '<div class="kl-fulldesc' + (descOpen ? ' open' : '') + '">' + esc(v.fullDescription) + '</div>' : '') +
            '</div></div>';
    }

    function toggleAtt(id) { openAtt[id] = !openAtt[id]; rerender(); }

    // ------------------------------------------------------------
    // ΣΥΝΟΛΑ
    // ------------------------------------------------------------
    function groupFine(list) {
        const fines = list.map(function (v) { const f = fineOf(v); return typeof f === 'number' ? f : 0; })
            .filter(function (n) { return n > 0; }).sort(function (a, b) { return b - a; });
        if (!fines.length) return 0;
        let total = fines[0];
        for (let i = 1; i < fines.length; i++) total += fines[i] / 2;
        return Math.round(total * 100) / 100;
    }

    function paintFooter() {
        const footer = document.getElementById('selectionFooter');
        if (!footer) return;
        const pdf = footer.querySelector('.actions .pdf-btn');
        if (pdf) setTxt(pdf, 'Σύνοψη');
        const sel = selection();
        let box = document.getElementById('klTot');
        if (!sel.length) { if (box && box.parentNode) box.parentNode.removeChild(box); return; }

        let lic = 0, doc = 0, life = false, pts = 0, indef = 0;
        const ota = [], dou = [];
        sel.forEach(function (v) {
            const s = sanctionsOf(v), m = metaFor(v);
            lic += s.licenseDays; doc += s.documentDays;
            if (s.lifeLicense) life = true;
            if (m.indefinite) indef++;
            pts += (v.points || 0);
            (beneficiaryOf(v) === 'dou' ? dou : ota).push(v);
        });

        let html = '';
        if (ota.length) html += '<div><span class="lbl">Υπέρ ΟΤΑ · 107§9</span><span class="amt">' + fmt(groupFine(ota)) + '</span></div>';
        if (dou.length) html += '<div><span class="lbl">Υπέρ Δημοσίου</span><span class="amt dou">' + fmt(groupFine(dou)) + '</span></div>';
        html += '<span class="meta">' + (life ? 'Δίπλωμα δια βίου' : 'Δίπλ. ' + lic + ' ημ.') +
            ' · Στοιχ. ' + doc + ' ημ.' + (indef ? ' · ' + indef + ' αόριστη' : '') + ' · ΣΕΣΟ ' + pts + '</span>';

        if (!box) {
            box = document.createElement('div');
            box.id = 'klTot'; box.className = 'kl-tot';
            footer.insertBefore(box, footer.firstChild);
        }
        setHtml(box, html);
        const names = document.getElementById('selectedNames');
        if (names && names.style.display !== 'none') names.style.display = 'none';
    }

    // ------------------------------------------------------------
    // IN-APP BROWSER
    // ------------------------------------------------------------
    function buildIab() {
        const ua = navigator.userAgent || '';
        const inApp = /FBAN|FBAV|Instagram|Line\/|Viber|WhatsApp|MicroMessenger/i.test(ua);
        if (!inApp || standalone() || document.getElementById('klIab')) return;
        try { if (localStorage.getItem('kok_iab_dismiss') === '1') return; } catch (e) {}
        const box = document.createElement('div');
        box.id = 'klIab'; box.className = 'on';
        box.innerHTML = '<b>Άνοιξε την εφαρμογή στον browser</b>' +
            '<p>Βρίσκεσαι μέσα στο Viber / WhatsApp. Εδώ δεν γίνεται εγκατάσταση. Αντίγραψε τον σύνδεσμο και άνοιξέ τον στον Chrome ή τον Safari.</p>' +
            '<div class="row"><button type="button" class="cp" data-iab-copy>Αντιγραφή συνδέσμου</button>' +
            '<button type="button" class="ds" data-iab-dismiss>Συνέχεια εδώ</button></div>';
        const bar = document.getElementById('klBar');
        if (bar && bar.parentNode) bar.parentNode.insertBefore(box, bar);
        else document.body.insertBefore(box, document.body.firstChild);
        box.addEventListener('click', function (e) {
            const t = e.target;
            if (t.closest && t.closest('[data-iab-copy]')) {
                const url = location.origin + location.pathname;
                try { navigator.clipboard.writeText(url).then(function () { toast('Αντιγράφηκε.'); }).catch(function () { window.prompt('Αντιγραφή:', url); }); }
                catch (err) { window.prompt('Αντιγραφή:', url); }
            } else if (t.closest && t.closest('[data-iab-dismiss]')) {
                box.classList.remove('on');
                try { localStorage.setItem('kok_iab_dismiss', '1'); } catch (err) {}
            }
        });
    }

    // ------------------------------------------------------------
    // HOOKS + INIT
    // ------------------------------------------------------------
    function ensure() {
        hideHeader();
        buildBrand();
        paintBrand();
    }

    function hook() {
        hookSort(); hookToast();
        if (typeof window.renderCard === 'function' && !window.renderCard.__kl) {
            const orig = window.renderCard;
            const w = function (v) { try { return renderCardKL(v); } catch (e) { return orig(v); } };
            w.__kl = true; window.renderCard = w;
        }
        if (typeof window.render === 'function' && !window.render.__kl) {
            const orig = window.render;
            const w = function () {
                const r = orig.apply(this, arguments);
                try { ensure(); paintBar(); paintFooter(); } catch (e) {}
                return r;
            };
            w.__kl = true; window.render = w;
        }
    }

    function init() {
        if (built) return;
        built = true;
        styles();
        document.body.classList.add('kl-on');
        applyTheme(); applyScale(); applyFast();
        hideHeader();
        buildBar(); buildIab(); hook(); ensure();
        try { if (st.sort === 'frequent' && typeof currentSort !== 'undefined') currentSort = 'frequent'; } catch (e) {}
        paintBar(); paintFooter();
        rerender();

        loadLegal().then(function () { rerender(); paintFooter(); ensure(); });

        try {
            const mq = window.matchMedia('(prefers-color-scheme: dark)');
            const onCh = function () { if (st.theme === 'auto') { applyTheme(); rerender(); notifyView(); } };
            if (mq.addEventListener) mq.addEventListener('change', onCh);
            else if (mq.addListener) mq.addListener(onCh);
        } catch (e) {}

        let queued = false;
        document.addEventListener('click', function () {
            if (queued) return;
            queued = true;
            setTimeout(function () { queued = false; hook(); ensure(); paintBar(); paintFooter(); }, 90);
        });
        window.addEventListener('focus', function () { ensure(); paintBar(); paintFooter(); });
        setInterval(function () { paintBar(); }, 5000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 430); });
    else setTimeout(init, 430);

    window.klPaintBar = paintBar;
    window.klToggleAtt = toggleAtt;
    window.klOpenRecidive = openRecidive;
    window.klOpenPlace = function () { if (els && els.addr) showPop('addr', els.addr); };
    window.klOpenVehicle = function () { if (els && els.veh) showPop('veh', els.veh); };
    window.klOpenOta = function () { if (els && els.ota) showPop('ota', els.ota); };
    window.klLegal = function () { return legal; };
    window.klMetaFor = metaFor;
    window.klBeneficiary = beneficiaryOf;
    window.klApplySearch = applySearch;
    window.klCurrentQuery = currentQuery;
    window.klBrand = brandInfo;
    window.klInstall = doInstall;
    window.klMark = function () { return I.mark; };

    window.klGetView = getView;
    window.klSetTheme = setTheme;
    window.klSetScale = setScale;
    window.klSetFast = setFast;
    window.klResetView = resetView;
})();