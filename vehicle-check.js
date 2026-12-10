// ============================================================
// vehicle-check.js — Άδεια Κυκλοφορίας & Μητρώο Οχημάτων (final)
// OpenCar public API: ασφάλιση, ΚΤΕΟ, κατάσταση, ταυτοποίηση.
// Βοηθητικό πεδίο — ποτέ πρώτο βήμα. Διασταύρωση με το χαρτί.
// ============================================================

(function () {
    'use strict';

    const API = 'https://opencar.data.gov.gr/api/v1/vehicles/';
    const SITE = 'https://opencar.data.gov.gr/';
    const SAMPLE = 'XXX1234';
    const MIN_GAP = 1100;
    const CACHE_TTL = 600000;
    const PLATE_KEY = 'kok_last_vehicle_plate';

    const VEH = {
        car:   { short: 'ΙΧ',      full: 'Επιβατικό Ι.Χ.' },
        moto:  { short: 'Μοτο',    full: 'Μοτοσικλέτα / Μοτοποδήλατο' },
        truck: { short: 'Φορτηγό', full: 'Φορτηγό' },
        epho:  { short: 'ΕΠΗΟ',    full: 'Ελαφρό Προσωπικό Ηλεκτρικό Όχημα' }
    };

    // Ελληνικά ομόγλυφα που επιτρέπονται στις ελληνικές πινακίδες
    const HOMO = {
        'Α':'A','Β':'B','Ε':'E','Ζ':'Z','Η':'H','Ι':'I','Κ':'K',
        'Μ':'M','Ν':'N','Ο':'O','Ρ':'P','Τ':'T','Υ':'Y','Χ':'X'
    };

    let els = null, built = false, lastCall = 0, busy = false;
    let current = null, manual = null, showCross = false;
    let cooldown = 0, coolTimer = null;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(s);
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function setHtml(el, h) { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } }
    function setTxt(el, t) { if (el && el.__t !== t) { el.__t = t; el.textContent = t; } }
    function toast(m) { if (typeof window.showToast === 'function') window.showToast(m); }

    function normalizePlate(raw) {
        const up = String(raw || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        let out = '';
        for (let i = 0; i < up.length; i++) {
            const c = up[i];
            if (HOMO[c]) out += HOMO[c];
            else if (/[A-Z0-9]/.test(c)) out += c;
        }
        return out;
    }

    function validatePlate(p) {
        if (!p) return { ok: false, tone: 'idle', msg: 'Γράψε τον πλήρη αριθμό: γράμματα και ψηφία, π.χ. ΝΚΑ3801.' };
        const letters = (p.match(/[A-Z]/g) || []).length;
        const digits = (p.match(/[0-9]/g) || []).length;
        if (letters === 0) return { ok: false, tone: 'bad', msg: 'Λείπουν τα γράμματα. Το «' + p + '» είναι μόνο το αριθμητικό μέρος — γράψε π.χ. ΝΚΑ' + p + '.' };
        if (digits < 2) return { ok: false, tone: 'bad', msg: 'Λείπουν τα ψηφία. Γράψε και τον αριθμό, π.χ. ' + p + '3801.' };
        if (p.length < 5) return { ok: false, tone: 'warn', msg: 'Πολύ σύντομο. Οι πινακίδες έχουν συνήθως 3 γράμματα και 4 ψηφία.' };
        if (p === SAMPLE) return { ok: true, tone: 'sample', msg: 'Ενδεικτικό όχημα — δεν αφορά πραγματικό όχημα.' };
        return { ok: true, tone: 'ok', msg: letters + ' γράμματα · ' + digits + ' ψηφία' + (/[ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ]/.test(String(raw0 || '')) ? '' : '') };
    }
    let raw0 = '';

    function normTxt(s) {
        return String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    }
    function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function parseDate(s) {
        if (!s) return null;
        const d = new Date(String(s) + 'T00:00:00');
        return isNaN(d.getTime()) ? null : d;
    }
    function fmtDate(s) { const d = parseDate(s); return d ? d.toLocaleDateString('el-GR') : '—'; }
    function daysFromToday(s) {
        const d = parseDate(s);
        return d ? Math.round((d.getTime() - today().getTime()) / 86400000) : null;
    }
    function num(n) { return typeof n === 'number' ? n.toLocaleString('el-GR') : null; }

    const SVG = {
        card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6 10h5M6 14h8"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
        ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>',
        bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9.5 17H2.5z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor"/></svg>',
        unknown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.4"/><circle cx="12" cy="17" r=".9" fill="currentColor"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/></svg>',
        swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3l4 4-4 4"/><path d="M20 7H4"/><path d="M8 21l-4-4 4-4"/><path d="M4 17h16"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
        copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
        flask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v5l4.5 9A2 2 0 0 1 17.7 20H6.3a2 2 0 0 1-1.8-3L9 8z"/><path d="M7.5 14h9"/></svg>'
    };

    // ------------------------------------------------------------
    // ΚΑΤΑΣΤΑΣΗ ΑΠΟ ΤΙΣ ΤΙΜΕΣ ΤΟΥ ΜΗΤΡΩΟΥ
    // ------------------------------------------------------------
    function insuranceState(v) {
        const raw = v && v.is_insured;
        if (raw === null || raw === undefined || String(raw).trim() === '') {
            return { tone: 'unknown', label: 'Άγνωστο', detail: 'Το μητρώο δεν δίνει πληροφορία ασφάλισης. Δεν βεβαιώνεις ανασφάλιστο από απουσία δεδομένων.', suggest: null };
        }
        const t = normTxt(raw);
        if (t === 'ΝΑΙ' || t === 'NAI' || t === 'YES' || t === 'TRUE') return { tone: 'ok', label: 'Ναι', detail: 'Υπάρχει ασφαλιστική κάλυψη στο μητρώο.', suggest: null };
        if (t === 'ΟΧΙ' || t === 'OXI' || t === 'NO' || t === 'FALSE') return { tone: 'bad', label: 'Όχι', detail: 'Δεν υπάρχει ασφαλιστική κάλυψη στο μητρώο. Επιβεβαίωσε πριν τη βεβαίωση.', suggest: 'uninsured' };
        return { tone: 'unknown', label: String(raw), detail: 'Μη σαφής τιμή από το μητρώο. Έλεγξε το ασφαλιστήριο.', suggest: null };
    }
    function kteoState(v) {
        const due = v && v.kteo_next_due;
        if (!due) return { tone: 'unknown', label: 'Άγνωστο', detail: 'Δεν υπάρχει ημερομηνία επόμενου ΚΤΕΟ στο μητρώο.', suggest: null };
        const d = daysFromToday(due);
        if (d === null) return { tone: 'unknown', label: String(due), detail: 'Μη αναγνώσιμη ημερομηνία.', suggest: null };
        if (d < 0) return { tone: 'bad', label: fmtDate(due), detail: 'Έληξε ' + Math.abs(d) + ' ημέρες πριν.', suggest: 'kteo' };
        if (d <= 30) return { tone: 'warn', label: fmtDate(due), detail: 'Λήγει σε ' + d + ' ημέρες.', suggest: null };
        return { tone: 'ok', label: fmtDate(due), detail: 'Σε ' + d + ' ημέρες.', suggest: null };
    }
    function statusState(v) {
        const raw = v && v.vehicle_status;
        if (!raw) return { tone: 'unknown', label: 'Άγνωστο', detail: 'Δεν υπάρχει κατάσταση κυκλοφορίας.', suggest: null };
        const t = normTxt(raw);
        if (t.indexOf('ΑΚΙΝΗΣ') >= 0) return { tone: 'bad', label: String(raw), detail: 'Το όχημα δηλώνεται σε ακινησία. Επιβεβαίωσε πριν τη βεβαίωση.', suggest: 'immobilized' };
        if (t.indexOf('ΔΙΑΓΡΑΦ') >= 0) return { tone: 'bad', label: String(raw), detail: 'Το όχημα δηλώνεται διαγραμμένο.', suggest: 'immobilized' };
        if (t.indexOf('ΚΙΝΗΣΗ') >= 0) return { tone: 'ok', label: String(raw), detail: 'Κανονική κυκλοφορία.', suggest: null };
        return { tone: 'warn', label: String(raw), detail: 'Έλεγξε την κατάσταση στο μητρώο.', suggest: null };
    }
    function activeState(v) {
        const raw = v && v.is_active;
        if (!raw) return null;
        const t = normTxt(raw);
        if (t === 'ΝΑΙ' || t === 'NAI' || t === 'YES') return { tone: 'ok', label: String(raw) };
        if (t === 'ΟΧΙ' || t === 'OXI' || t === 'NO') return { tone: 'bad', label: String(raw) };
        return { tone: 'unknown', label: String(raw) };
    }
    function mapVehicleType(v) {
        const t = normTxt((v && v.vehicle_type) || '');
        const cc = (v && typeof v.engine_cc === 'number') ? v.engine_cc : null;
        if (!t) return null;
        if (t.indexOf('ΕΠΗΟ') >= 0 || t.indexOf('ΕΛΑΦΡ') >= 0 || t.indexOf('ΠΟΔΗΛΑΤ') >= 0) return 'epho';
        if (t.indexOf('ΜΟΤΟ') >= 0 || t.indexOf('ΔΙΚΥΚΛ') >= 0 || t.indexOf('ΤΡΙΚΥΚΛ') >= 0) return 'moto';
        if (t.indexOf('ΦΟΡΤΗΓ') >= 0 || t.indexOf('ΒΑΡΕ') >= 0) return 'truck';
        if (t.indexOf('ΕΠΙΒΑΤ') >= 0 || t.indexOf('ΕΠΙΒΗΤ') >= 0 || t.indexOf('ΤΑΞΙ') >= 0 || t.indexOf('ΛΕΩΦΟΡ') >= 0) return 'car';
        if (cc !== null && cc <= 50) return 'epho';
        if (cc !== null && cc <= 125) return 'moto';
        return null;
    }
    function findViolations(kind) {
        let rows = [];
        try { if (typeof data !== 'undefined' && Array.isArray(data)) rows = data; } catch (e) {}
        if (!rows.length) return [];
        const pats = {
            uninsured: [/ανασφαλιστ/i],
            kteo: [/κ\.?\s?τ\.?\s?ε\.?\s?ο/i, /τεχνικ\w*\s+ελεγχ/i],
            immobilized: [/ακινησι/i, /ακινητοποι/i, /διαγραμμ/i]
        };
        const list = pats[kind] || [];
        if (!list.length) return [];
        const hits = rows.filter(function (r) {
            const hay = String(r.name || '') + ' ' + String(r.article || '');
            return list.some(function (p) { return p.test(hay); });
        });
        hits.sort(function (a, b) {
            const av = a.category === 'υποτροπή' ? 1 : 0, bv = b.category === 'υποτροπή' ? 1 : 0;
            if (av !== bv) return av - bv;
            return (b.severity || 0) - (a.severity || 0);
        });
        return hits.slice(0, 6);
    }
    function cacheGet(plate) {
        try {
            const raw = sessionStorage.getItem('kok_veh_' + plate);
            if (!raw) return null;
            const o = JSON.parse(raw);
            if (!o || Date.now() - o.ts > CACHE_TTL) return null;
            return o;
        } catch (e) { return null; }
    }
    function cachePut(plate, p) {
        try { sessionStorage.setItem('kok_veh_' + plate, JSON.stringify({ ts: Date.now(), data: p.data, stale: p.stale, asOf: p.asOf, sample: p.sample })); } catch (e) {}
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('vcStyles')) return;
        const s = document.createElement('style');
        s.id = 'vcStyles';
        s.textContent = [
            '#vcOverlay{position:fixed;inset:0;z-index:10012;background:rgba(4,21,46,.72);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#vcOverlay.on{display:flex}',
            '#vcOverlay *{box-sizing:border-box}',
            '.vc-card{width:100%;max-width:560px;height:94vh;display:flex;flex-direction:column;background:var(--bg,#f4f7fb);border-top:4px solid var(--gold,#D9B36C);border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 58px rgba(4,21,46,.5)}',
            '.vc-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 58%,#2A2145);color:#fff}',
            '.vc-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.vc-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.vc-x{margin-left:auto;flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center}',
            '.vc-x svg{width:18px;height:18px}',
            '.vc-entry{padding:12px 12px 8px;background:var(--bg2,#fff);border-bottom:1px solid var(--border,rgba(0,0,0,.08))}',
            '.vc-entry-row{display:flex;gap:8px}',
            '.vc-plate{flex:1;min-width:0;height:54px;padding:0 14px;border-radius:13px;border:2px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0F172A);font:inherit;font-size:21px;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;text-align:center}',
            '.vc-plate:focus{outline:0;border-color:var(--gold,#D9B36C);box-shadow:0 0 0 3px rgba(217,179,108,.24)}',
            '.vc-plate.ok{border-color:#16A34A}',
            '.vc-plate.bad{border-color:#DC2626}',
            '.vc-go{flex:0 0 auto;min-width:56px;height:54px;padding:0 16px;border-radius:13px;border:0;background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A;font:inherit;font-size:13px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;touch-action:manipulation}',
            '.vc-go svg{width:19px;height:19px}',
            '.vc-go:disabled{opacity:.45;cursor:not-allowed}',
            '.vc-go:active{transform:scale(.97)}',
            '.vc-feedback{display:flex;align-items:center;gap:7px;margin-top:8px;font-size:12px;font-weight:600;line-height:1.45;min-height:34px}',
            '.vc-feedback svg{width:15px;height:15px;flex:0 0 auto}',
            '.vc-feedback.idle{color:var(--text2,#5B6B80)}',
            '.vc-feedback.ok{color:#15803D}',
            '.vc-feedback.warn{color:#B45309}',
            '.vc-feedback.bad{color:#B91C1C}',
            '.vc-feedback.sample{color:#5B21B6}',
            'body.dark .vc-feedback.ok{color:#86EFAC}',
            'body.dark .vc-feedback.warn{color:#FCD34D}',
            'body.dark .vc-feedback.bad{color:#FCA5A5}',
            'body.dark .vc-feedback.sample{color:#C4B5FD}',
            '.vc-sample{flex:0 0 auto;height:34px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(124,58,237,.4);background:rgba(124,58,237,.12);color:var(--text,#5B21B6);font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;margin-left:auto}',
            '.vc-sample svg{width:14px;height:14px}',
            'body.dark .vc-sample{color:#C4B5FD}',
            '.vc-body{flex:1;overflow-y:auto;padding:13px;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(0,0,0,.07)}',
            '.vc-body::-webkit-scrollbar{width:11px}',
            '.vc-body::-webkit-scrollbar-track{background:rgba(0,0,0,.06);border-radius:8px}',
            '.vc-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid transparent;background-clip:padding-box}',
            '.vc-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.vc-note{border-radius:12px;padding:11px 13px;font-size:12.5px;line-height:1.55;border:1px solid;margin-bottom:11px}',
            '.vc-note.info{background:rgba(30,90,168,.09);border-color:rgba(30,90,168,.3);color:var(--text,#1E3A8A)}',
            '.vc-note.warn{background:rgba(245,158,11,.12);border-color:rgba(245,158,11,.42);color:var(--text,#78350F)}',
            '.vc-note.bad{background:rgba(220,38,38,.1);border-color:rgba(220,38,38,.38);color:var(--text,#7F1D1D)}',
            '.vc-note b{display:block;font-weight:800;margin-bottom:3px}',
            '.vc-note svg{width:15px;height:15px;vertical-align:-2px;margin-right:5px}',
            '.vc-note code{font-family:ui-monospace,Menlo,Consolas,monospace;background:rgba(0,0,0,.08);padding:1px 6px;border-radius:5px;font-weight:700}',
            '.vc-flags{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}',
            '.vc-flag{display:flex;align-items:center;gap:11px;background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-left:5px solid #94A3B8;border-radius:13px;padding:11px 13px}',
            '.vc-flag.ok{border-left-color:#16A34A}',
            '.vc-flag.warn{border-left-color:#D97706}',
            '.vc-flag.bad{border-left-color:#DC2626;background:linear-gradient(100deg,rgba(220,38,38,.07),var(--bg2,#fff) 58%)}',
            '.vc-fi{flex:0 0 auto;width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;background:#94A3B8}',
            '.vc-flag.ok .vc-fi{background:#16A34A}',
            '.vc-flag.warn .vc-fi{background:#D97706}',
            '.vc-flag.bad .vc-fi{background:#DC2626}',
            '.vc-fi svg{width:16px;height:16px}',
            '.vc-ft{flex:1;min-width:0}',
            '.vc-ft span{display:block;font-size:9.5px;font-weight:800;letter-spacing:.8px;color:var(--text2,#5B6B80);text-transform:uppercase}',
            '.vc-ft b{display:block;font-size:15px;font-weight:800;color:var(--text,#0B1F3A);line-height:1.25;margin-top:2px}',
            '.vc-ft em{font-style:normal;display:block;font-size:11.5px;color:var(--text2,#5B6B80);margin-top:3px;line-height:1.4}',
            '.vc-add{flex:0 0 auto;height:40px;padding:0 12px;border-radius:11px;border:1.5px solid rgba(220,38,38,.45);background:rgba(220,38,38,.1);color:var(--text,#991B1B);font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}',
            '.vc-add svg{width:14px;height:14px}',
            '.vc-sect{margin:14px 0 8px;font-size:10px;font-weight:800;letter-spacing:1.1px;color:var(--text2,#5B6B80);text-transform:uppercase;border-bottom:2px solid var(--gold,#D9B36C);padding-bottom:5px;display:flex;align-items:center;gap:8px}',
            '.vc-sect .sp{flex:1}',
            '.vc-toggle{height:32px;padding:0 11px;border-radius:9px;border:1px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);font:inherit;font-size:11px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px}',
            '.vc-toggle svg{width:13px;height:13px}',
            '.vc-toggle.on{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.vc-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
            '.vc-cell{background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-radius:11px;padding:9px 11px;min-width:0}',
            '.vc-cell.wide{grid-column:1 / -1}',
            '.vc-cell span{display:block;font-size:9px;font-weight:800;letter-spacing:.7px;color:var(--text2,#5B6B80);text-transform:uppercase;margin-bottom:3px}',
            '.vc-cell b{display:block;font-size:13.5px;font-weight:800;color:var(--text,#0B1F3A);line-height:1.3;word-break:break-word}',
            '.vc-cell b.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;letter-spacing:.4px}',
            '.vc-cross{background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-radius:13px;padding:11px;margin-top:8px}',
            '.vc-crow{display:grid;grid-template-columns:78px 1fr 1fr 30px;gap:7px;align-items:center;margin-bottom:7px}',
            '.vc-crow:last-child{margin-bottom:0}',
            '.vc-cl{font-size:10px;font-weight:800;letter-spacing:.5px;color:var(--text2,#5B6B80);text-transform:uppercase}',
            '.vc-cin{height:42px;padding:0 10px;border-radius:10px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0F172A);font:inherit;font-size:13px;font-weight:700;text-transform:uppercase;min-width:0;width:100%}',
            '.vc-cin:focus{outline:0;border-color:var(--gold,#D9B36C)}',
            '.vc-cval{height:42px;display:flex;align-items:center;padding:0 10px;border-radius:10px;background:var(--surface2,rgba(0,0,0,.04));font-size:12.5px;font-weight:700;color:var(--text2,#475569);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
            '.vc-cmark{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:13px;font-weight:900}',
            '.vc-cmark.ok{background:#16A34A}',
            '.vc-cmark.bad{background:#DC2626}',
            '.vc-cmark.none{background:transparent;color:var(--muted,#94A3B8)}',
            '.vc-cmark svg{width:15px;height:15px}',
            '.vc-chead{display:grid;grid-template-columns:78px 1fr 1fr 30px;gap:7px;margin-bottom:6px;font-size:9px;font-weight:800;letter-spacing:.7px;color:var(--text2,#5B6B80);text-transform:uppercase}',
            '.vc-chead div:nth-child(2),.vc-chead div:nth-child(3){text-align:center}',
            '.vc-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
            '.vc-act{flex:1 1 auto;min-height:48px;padding:0 14px;border-radius:12px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0B1F3A);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;text-decoration:none;touch-action:manipulation}',
            '.vc-act svg{width:16px;height:16px;flex:0 0 auto}',
            '.vc-act.p{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.vc-act.b{background:linear-gradient(135deg,#1E5AA8,#123F7A);border-color:#123F7A;color:#fff}',
            '.vc-act:active{transform:scale(.98)}',
            '.vc-sugg{background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-radius:13px;padding:11px;margin-top:9px}',
            '.vc-srow{display:flex;align-items:center;gap:9px;padding:9px 0;border-top:1px solid var(--border,rgba(0,0,0,.06))}',
            '.vc-srow:first-child{border-top:0}',
            '.vc-srow .t{flex:1;min-width:0}',
            '.vc-srow .t b{display:block;font-size:12.5px;font-weight:700;color:var(--text,#0B1F3A);line-height:1.3}',
            '.vc-srow .t em{font-style:normal;display:block;font-size:11px;color:var(--text2,#5B6B80);margin-top:2px;font-family:ui-monospace,Menlo,Consolas,monospace}',
            '.vc-srow .f{flex:0 0 auto;font-size:14px;font-weight:900;color:var(--red,#DC2626);white-space:nowrap}',
            '.vc-srow button{flex:0 0 auto;width:40px;height:40px;border-radius:11px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);cursor:pointer;display:grid;place-items:center}',
            '.vc-srow button svg{width:17px;height:17px}',
            '.vc-srow button.on{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.vc-empty{text-align:center;color:var(--text2,#5B6B80);font-size:13px;padding:24px 16px;background:var(--bg2,#fff);border:2px dashed var(--border,rgba(0,0,0,.12));border-radius:14px;line-height:1.6}',
            '.vc-empty svg{width:34px;height:34px;color:var(--gold,#D9B36C);margin-bottom:9px}',
            '.vc-hint{font-size:11px;color:var(--text2,#5B6B80);line-height:1.55;margin:12px 2px 0}',
            '@media(max-width:400px){.vc-crow,.vc-chead{grid-template-columns:62px 1fr 1fr 28px}.vc-plate{font-size:18px;letter-spacing:1.5px}.vc-grid{grid-template-columns:1fr}.vc-sample span{display:none}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ------------------------------------------------------------
    // DOM
    // ------------------------------------------------------------
    function build() {
        if (built) return;
        built = true;
        styles();
        const legacy = document.getElementById('vehicleModal');
        if (legacy) legacy.style.display = 'none';

        const ov = document.createElement('div');
        ov.id = 'vcOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Άδεια κυκλοφορίας και μητρώο οχημάτων');
        ov.innerHTML =
            '<div class="vc-card">' +
            '<div class="vc-head"><div><h2>Άδεια Κυκλοφορίας</h2><small>ΜΗΤΡΩΟ ΟΧΗΜΑΤΩΝ · ΔΙΑΣΤΑΥΡΩΣΗ</small></div>' +
            '<button type="button" class="vc-x" data-vc-close aria-label="Κλείσιμο">' + SVG.close + '</button></div>' +
            '<div class="vc-entry">' +
            '<div class="vc-entry-row">' +
            '<input class="vc-plate" data-vc-plate placeholder="ΝΚΑ3801" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" aria-label="Αριθμός κυκλοφορίας">' +
            '<button type="button" class="vc-go" data-vc-go disabled>' + SVG.search + '<span data-vc-go-label>Ανάκτηση</span></button>' +
            '</div>' +
            '<div class="vc-feedback idle" data-vc-fb><span data-vc-fb-text>Γράψε τον πλήρη αριθμό: γράμματα και ψηφία, π.χ. ΝΚΑ3801.</span>' +
            '<button type="button" class="vc-sample" data-vc-sample>' + SVG.flask + '<span>Δοκιμή</span></button></div>' +
            '</div>' +
            '<div class="vc-body" data-vc-body></div>' +
            '</div>';
        document.body.appendChild(ov);

        els = {
            ov: ov,
            plate: ov.querySelector('[data-vc-plate]'),
            go: ov.querySelector('[data-vc-go]'),
            goLabel: ov.querySelector('[data-vc-go-label]'),
            fb: ov.querySelector('[data-vc-fb]'),
            fbText: ov.querySelector('[data-vc-fb-text]'),
            body: ov.querySelector('[data-vc-body]')
        };

        ov.addEventListener('click', onClick);
        els.plate.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); lookup(); }
        });
        els.plate.addEventListener('input', function () {
            const pos = this.selectionStart;
            const before = this.value;
            const up = before.toUpperCase();
            if (up !== before) { this.value = up; try { this.setSelectionRange(pos, pos); } catch (e) {} }
            paintFeedback();
        });
        els.body.addEventListener('input', function (e) {
            const t = e.target;
            if (!t.matches('[data-vc-cross]')) return;
            if (!manual) manual = {};
            manual[t.getAttribute('data-vc-cross')] = t.value;
            paintCrossMarks();
        });

        document.addEventListener('keydown', function (e) {
            if (els.ov.classList.contains('on') && e.key === 'Escape') closeVehicleSheet();
        });
        paintFeedback();
    }

    function paintFeedback() {
        if (!els) return;
        raw0 = els.plate.value;
        const p = normalizePlate(raw0);
        const v = validatePlate(p);
        const icon = v.tone === 'ok' ? SVG.ok : v.tone === 'bad' ? SVG.bad : v.tone === 'warn' ? SVG.warn : v.tone === 'sample' ? SVG.flask : SVG.card;
        els.fb.className = 'vc-feedback ' + v.tone;
        const sampleBtn = els.fb.querySelector('[data-vc-sample]');
        els.fb.innerHTML = icon + '<span data-vc-fb-text>' + esc(v.msg) + '</span>';
        if (sampleBtn) els.fb.appendChild(sampleBtn);
        els.fbText = els.fb.querySelector('[data-vc-fb-text]');
        els.plate.classList.toggle('ok', v.ok && v.tone !== 'sample');
        els.plate.classList.toggle('bad', v.tone === 'bad');
        els.go.disabled = !v.ok || busy || cooldown > 0;
        if (!busy && cooldown <= 0) setTxt(els.goLabel, 'Ανάκτηση');
    }

    function onClick(e) {
        const t = e.target;
        const hit = function (s) { return t.closest ? t.closest(s) : null; };
        if (t === els.ov || hit('[data-vc-close]')) { closeVehicleSheet(); return; }
        if (hit('[data-vc-sample]')) {
            els.plate.value = SAMPLE;
            paintFeedback();
            lookup();
            return;
        }
        if (hit('[data-vc-go]')) { lookup(); return; }
        if (hit('[data-vc-cross-toggle]')) { showCross = !showCross; render(); return; }
        if (hit('[data-vc-manual]')) { manual = manual || {}; showCross = true; current = null; render(); return; }
        const sv = hit('[data-vc-setveh]');
        if (sv) {
            const k = sv.getAttribute('data-vc-setveh');
            if (typeof window.setVehicle === 'function') window.setVehicle(k);
            else { try { localStorage.setItem('kok_vehicle', k); } catch (err) {} if (typeof window.render === 'function') window.render(); }
            if (typeof window.klPaintBar === 'function') window.klPaintBar();
            toast('Όχημα: ' + VEH[k].full);
            render();
            return;
        }
        const sug = hit('[data-vc-sugg]');
        if (sug) { openSuggestions(sug.getAttribute('data-vc-sugg')); return; }
        const add = hit('[data-vc-add]');
        if (add) {
            const id = parseInt(add.getAttribute('data-vc-add'), 10);
            try {
                if (typeof selectedIds !== 'undefined' && selectedIds) selectedIds.add(id);
                if (typeof expandedCards !== 'undefined') expandedCards[id] = true;
                if (typeof window.updateSelectionUI === 'function') window.updateSelectionUI();
                if (typeof window.render === 'function') window.render();
            } catch (err) {}
            paintSuggButtons();
            toast('Προστέθηκε στη σύνοψη.');
            return;
        }
        if (hit('[data-vc-copy]')) { copySummary(); return; }
        if (hit('[data-vc-clear]')) {
            current = null; manual = null; showCross = false;
            els.plate.value = '';
            try { sessionStorage.removeItem(PLATE_KEY); } catch (err) {}
            paintFeedback(); render();
            return;
        }
    }

    // ------------------------------------------------------------
    // ΑΝΑΚΤΗΣΗ
    // ------------------------------------------------------------
    function setBusy(on, label) {
        busy = on;
        const p = normalizePlate(els.plate.value);
        const v = validatePlate(p);
        els.go.disabled = on || cooldown > 0 || !v.ok;
        setTxt(els.goLabel, label || (cooldown > 0 ? cooldown + 's' : 'Ανάκτηση'));
    }

    function startCooldown(sec) {
        cooldown = Math.max(1, Math.min(120, sec | 0));
        setBusy(false);
        if (coolTimer) clearInterval(coolTimer);
        coolTimer = setInterval(function () {
            cooldown--;
            if (cooldown <= 0) { clearInterval(coolTimer); coolTimer = null; cooldown = 0; }
            setBusy(busy);
        }, 1000);
    }

    async function lookup() {
        if (busy || cooldown > 0) return;
        const raw = els.plate.value;
        const plate = normalizePlate(raw);
        const check = validatePlate(plate);
        if (!check.ok) { paintFeedback(); return; }

        try { sessionStorage.setItem(PLATE_KEY, plate); } catch (e) {}

        const cached = cacheGet(plate);
        if (cached) {
            current = cached; manual = manual || {};
            render();
            toast('Από τη μνήμη της συσκευής.');
            return;
        }

        const wait = MIN_GAP - (Date.now() - lastCall);
        setBusy(true, 'Ανάκτηση…');
        if (wait > 0) await new Promise(function (r) { setTimeout(r, wait); });
        lastCall = Date.now();

        let res;
        try {
            res = await fetch(API + encodeURIComponent(plate), { mode: 'cors', cache: 'no-store' });
        } catch (err) {
            setBusy(false); current = null; renderBlocked(plate); return;
        }

        if (res.status === 429) {
            const ra = parseInt(res.headers.get('Retry-After') || '5', 10);
            setBusy(false);
            startCooldown(isNaN(ra) ? 5 : ra);
            setHtml(els.body, '<div class="vc-note warn"><b>' + SVG.warn + 'Πολλές αναζητήσεις</b>Το μητρώο επιτρέπει μία αναζήτηση ανά δευτερόλεπτο και μπλοκάρει τις διαδοχικές πινακίδες. Περίμενε ' + (isNaN(ra) ? 5 : ra) + ' δευτερόλεπτα. Δεν γίνεται μαζικός έλεγχος οχημάτων.</div>');
            return;
        }
        if (res.status === 400 || res.status === 422) {
            setBusy(false); current = null;
            setHtml(els.body, '<div class="vc-note bad"><b>Μη έγκυρη μορφή πινακίδας</b>Στάλθηκε <code>' + esc(plate) + '</code>. Οι ελληνικές πινακίδες έχουν γράμματα και ψηφία μαζί — π.χ. <code>ΝΚΑ3801</code> για Ι.Χ., <code>ΝΚΑ380</code> για μοτοσικλέτα. Τα κενά και οι παύλες αγνοούνται, τα ελληνικά γράμματα μετατρέπονται αυτόματα.</div>' +
                '<div class="vc-acts"><button type="button" class="vc-act p" data-vc-sample>' + SVG.flask + 'Δοκιμαστική πινακίδα</button>' +
                '<button type="button" class="vc-act" data-vc-manual>' + SVG.edit + 'Χειροκίνητα</button></div>');
            return;
        }
        if (res.status === 404) {
            setBusy(false); current = null;
            setHtml(els.body, '<div class="vc-note warn"><b>Δεν βρέθηκαν στοιχεία</b>Το μητρώο δεν έχει δεδομένα για <code>' + esc(plate) + '</code>. Αυτό δεν σημαίνει ότι το όχημα δεν υπάρχει. Συμπλήρωσε τα στοιχεία χειροκίνητα από την άδεια κυκλοφορίας.</div>' +
                '<div class="vc-acts"><button type="button" class="vc-act p" data-vc-manual>' + SVG.edit + 'Χειροκίνητη καταχώρηση</button>' +
                '<a class="vc-act" href="' + SITE + '" target="_blank" rel="noopener">' + SVG.ext + 'Άνοιγμα OpenCar</a></div>');
            return;
        }
        if (res.status === 503) {
            setBusy(false); current = null;
            setHtml(els.body, '<div class="vc-note bad"><b>Το μητρώο δεν αποκρίνεται</b>Προσωρινή μη διαθεσιμότητα. Δοκίμασε σε λίγο ή συμπλήρωσε τα στοιχεία από την άδεια κυκλοφορίας.</div>' +
                '<div class="vc-acts"><button type="button" class="vc-act p" data-vc-go>' + SVG.search + 'Επανάληψη</button>' +
                '<button type="button" class="vc-act" data-vc-manual>' + SVG.edit + 'Χειροκίνητα</button></div>');
            return;
        }
        if (!res.ok) {
            setBusy(false); current = null;
            setHtml(els.body, '<div class="vc-note bad"><b>Σφάλμα ' + res.status + '</b>Η ανάκτηση δεν ολοκληρώθηκε.</div>' +
                '<div class="vc-acts"><button type="button" class="vc-act p" data-vc-go>' + SVG.search + 'Επανάληψη</button>' +
                '<button type="button" class="vc-act" data-vc-manual>' + SVG.edit + 'Χειροκίνητα</button></div>');
            return;
        }

        let payload;
        try { payload = await res.json(); } catch (err) {
            setBusy(false); current = null;
            setHtml(els.body, '<div class="vc-note bad"><b>Μη αναγνώσιμη απόκριση</b>Το μητρώο επέστρεψε δεδομένα που δεν διαβάζονται.</div>');
            return;
        }

        const entry = {
            data: payload,
            stale: res.headers.get('X-Data-Stale') === 'true',
            asOf: res.headers.get('X-Data-As-Of') || null,
            sample: res.headers.get('X-Sample-Data') === 'true' || plate === SAMPLE
        };
        cachePut(plate, entry);
        current = entry;
        manual = manual || {};
        setBusy(false);
        render();
    }

    function renderBlocked(plate) {
        const url = API + encodeURIComponent(plate);
        setHtml(els.body,
            '<div class="vc-note warn"><b>' + SVG.warn + 'Δεν επιτρέπεται απευθείας ανάκτηση</b>Ο browser μπλόκαρε την κλήση προς το μητρώο (πολιτική CORS ή δίκτυο). Άνοιξε τα στοιχεία σε νέα καρτέλα ή συμπλήρωσε όσα χρειάζεσαι από την άδεια κυκλοφορίας.</div>' +
            '<div class="vc-acts">' +
            '<a class="vc-act b" href="' + esc(url) + '" target="_blank" rel="noopener">' + SVG.ext + 'Άνοιγμα στοιχείων</a>' +
            '<button type="button" class="vc-act p" data-vc-manual>' + SVG.edit + 'Χειροκίνητα</button>' +
            '</div>' +
            '<div class="vc-sect">Τι γράφεις στο έντυπο</div>' +
            '<div class="vc-grid">' +
            '<div class="vc-cell"><span>Αριθ. κυκλοφορίας</span><b class="mono">' + esc(plate) + '</b></div>' +
            '<div class="vc-cell"><span>Είδος</span><b>—</b></div>' +
            '<div class="vc-cell"><span>Μάρκα</span><b>—</b></div>' +
            '<div class="vc-cell"><span>Χρώμα</span><b>—</b></div>' +
            '</div>' +
            '<p class="vc-hint">Τα στοιχεία του οχήματος τα διαβάζεις από την άδεια κυκλοφορίας που κρατάς. Η ανάκτηση από το μητρώο είναι βοηθητική — δεν αντικαθιστά το έγγραφο.</p>');
    }

    // ------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------
    function flagHtml(icon, label, st) {
        const addBtn = st.suggest ? '<button type="button" class="vc-add" data-vc-sugg="' + st.suggest + '">' + SVG.plus + 'Παράβαση</button>' : '';
        return '<div class="vc-flag ' + st.tone + '"><span class="vc-fi">' + icon + '</span>' +
            '<div class="vc-ft"><span>' + esc(label) + '</span><b>' + esc(st.label) + '</b>' +
            (st.detail ? '<em>' + esc(st.detail) + '</em>' : '') + '</div>' + addBtn + '</div>';
    }

    function crossRow(key, label, paper, registry) {
        const p = normTxt(paper), r = normTxt(registry);
        let cls = 'none', mark = '·';
        if (p && r) {
            if (p === r || (key === 'chassis_number' && (p.indexOf(r) >= 0 || r.indexOf(p) >= 0))) { cls = 'ok'; mark = SVG.ok; }
            else { cls = 'bad'; mark = SVG.bad; }
        }
        return '<div class="vc-crow"><div class="vc-cl">' + esc(label) + '</div>' +
            '<input class="vc-cin" data-vc-cross="' + key + '" value="' + esc(paper || '') + '" placeholder="από χαρτί" autocomplete="off">' +
            '<div class="vc-cval" title="' + esc(registry || '') + '">' + esc(registry || '—') + '</div>' +
            '<div class="vc-cmark ' + cls + '" data-vc-mark="' + key + '">' + mark + '</div></div>';
    }

    function paintCrossMarks() {
        if (!els || !current) return;
        const d = current.data || {};
        const map = { make: d.make, color: d.color, chassis_number: d.chassis_number, vehicle_type: d.vehicle_type };
        Object.keys(map).forEach(function (k) {
            const el = els.body.querySelector('[data-vc-mark="' + k + '"]');
            if (!el) return;
            const p = normTxt((manual || {})[k]), r = normTxt(map[k]);
            let cls = 'none', mark = '·';
            if (p && r) {
                if (p === r || (k === 'chassis_number' && (p.indexOf(r) >= 0 || r.indexOf(p) >= 0))) { cls = 'ok'; mark = SVG.ok; }
                else { cls = 'bad'; mark = SVG.bad; }
            }
            el.className = 'vc-cmark ' + cls;
            el.innerHTML = mark;
        });
    }

    function paintSuggButtons() {
        if (!els) return;
        els.body.querySelectorAll('[data-vc-add]').forEach(function (b) {
            const id = parseInt(b.getAttribute('data-vc-add'), 10);
            let on = false;
            try { on = typeof selectedIds !== 'undefined' && selectedIds.has(id); } catch (e) {}
            b.classList.toggle('on', on);
            b.innerHTML = on ? SVG.ok : SVG.plus;
        });
    }

    function openSuggestions(kind) {
        const box = els.body.querySelector('[data-vc-suggbox]');
        const list = findViolations(kind);
        const holder = box || (function () {
            const d = document.createElement('div');
            d.className = 'vc-sugg';
            d.setAttribute('data-vc-suggbox', '1');
            els.body.appendChild(d);
            return d;
        })();
        if (!list.length) {
            setHtml(holder, '<div class="vc-hint" style="margin:0">Δεν βρέθηκε αντίστοιχη εγγραφή στον κατάλογο. Αναζήτησε την παράβαση στη λίστα.</div>');
            return;
        }
        setHtml(holder, list.map(function (v) {
            const fine = (typeof window.effectiveFine === 'function') ? window.effectiveFine(v) : v.fine;
            const fineTxt = typeof fine === 'number'
                ? (typeof window.money === 'function' ? window.money(fine) : fine + '€')
                : String(fine == null ? '' : fine);
            return '<div class="vc-srow"><div class="t"><b>' + esc(v.name) + '</b><em>' + esc(v.article) + '</em></div>' +
                '<span class="f">' + esc(fineTxt) + '</span>' +
                '<button type="button" data-vc-add="' + v.id + '" aria-label="Προσθήκη">' + SVG.plus + '</button></div>';
        }).join(''));
        paintSuggButtons();
        try { holder.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }

    function render() {
        build();
        if (!current && !manual) {
            setHtml(els.body,
                '<div class="vc-empty">' + SVG.card +
                '<div><b>Βοηθητικός έλεγχος</b></div>' +
                'Γράψε τον πλήρη αριθμό κυκλοφορίας για να δεις ασφάλιση, ΚΤΕΟ και κατάσταση από το μητρώο — ή συμπλήρωσε τα στοιχεία από την άδεια που κρατάς.' +
                '</div>' +
                '<div class="vc-acts"><button type="button" class="vc-act p" data-vc-sample>' + SVG.flask + 'Δοκιμαστική πινακίδα</button>' +
                '<button type="button" class="vc-act" data-vc-manual>' + SVG.edit + 'Χειροκίνητα</button></div>' +
                '<p class="vc-hint">Κάθε αναζήτηση πινακίδας καταγράφεται από το data.gov.gr με τη διεύθυνση IP και την ώρα. Ο αριθμός κυκλοφορίας μένει μόνο προσωρινά στη συσκευή και σβήνει όταν κλείσει η καρτέλα. Δεν γίνεται μαζικός έλεγχος πινακίδων.</p>');
            return;
        }

        const d = (current && current.data) || {};
        const m = manual || {};
        const ins = insuranceState(d), kte = kteoState(d), sta = statusState(d), act = activeState(d);
        const vk = mapVehicleType(d);
        let curVeh = 'car';
        try { if (typeof currentVehicle !== 'undefined' && VEH[currentVehicle]) curVeh = currentVehicle; } catch (e) {}

        let html = '';
        if (current && current.sample) {
            html += '<div class="vc-note info"><b>Ενδεικτικό όχημα</b>Το XXX1234 είναι συνθετικό δείγμα του μητρώου. Δεν αφορά πραγματικό όχημα και δεν μετράει στις αναζητήσεις.</div>';
        }
        if (current && current.stale) {
            html += '<div class="vc-note bad"><b>' + SVG.warn + 'Πιθανώς ξεπερασμένα στοιχεία</b>Το μητρώο δεν ήταν διαθέσιμο και επέστρεψε αποθηκευμένο αντίγραφο' +
                (current.asOf ? ' με ημερομηνία <strong>' + esc(fmtDate(current.asOf)) + '</strong>' : '') +
                '. Μην στηρίξεις βεβαίωση σε αυτά τα στοιχεία χωρίς επιτόπια επιβεβαίωση.</div>';
        }
        if (!current && manual) {
            html += '<div class="vc-note info"><b>Χειροκίνητη καταχώρηση</b>Τα στοιχεία προέρχονται από την άδεια κυκλοφορίας που κρατάς. Δεν έχει γίνει ανάκτηση από το μητρώο.</div>';
        }

        if (current) {
            html += '<div class="vc-flags">' +
                flagHtml(SVG.card, 'Ασφάλιση', ins) +
                flagHtml(SVG.search, 'Επόμενο ΚΤΕΟ', kte) +
                flagHtml(SVG.warn, 'Κατάσταση', sta) + '</div>';
        }

        html += '<div class="vc-sect">Στοιχεία οχήματος<span class="sp"></span>' +
            '<button type="button" class="vc-toggle' + (showCross ? ' on' : '') + '" data-vc-cross-toggle>' + SVG.swap + 'Διασταύρωση</button></div>';

        const plate = d.plate || (function () { try { return sessionStorage.getItem(PLATE_KEY) || ''; } catch (e) { return ''; } })();
        html += '<div class="vc-grid">' +
            '<div class="vc-cell"><span>Αριθ. κυκλοφορίας</span><b class="mono">' + esc(plate || '—') + '</b></div>' +
            '<div class="vc-cell"><span>Είδος</span><b>' + esc(d.vehicle_type || m.vehicle_type || '—') + '</b></div>' +
            '<div class="vc-cell"><span>Μάρκα</span><b>' + esc(d.make || m.make || '—') + '</b></div>' +
            '<div class="vc-cell"><span>Χρώμα</span><b>' + esc(d.color || m.color || '—') + '</b></div>' +
            (d.model ? '<div class="vc-cell"><span>Μοντέλο</span><b>' + esc(d.model) + '</b></div>' : '') +
            (typeof d.engine_cc === 'number' ? '<div class="vc-cell"><span>Κυβικά</span><b>' + num(d.engine_cc) + ' cc</b></div>' : '') +
            (d.usage_type ? '<div class="vc-cell"><span>Χρήση</span><b>' + esc(d.usage_type) + '</b></div>' : '') +
            (act ? '<div class="vc-cell"><span>Ενεργό</span><b>' + esc(act.label) + '</b></div>' : '') +
            (d.chassis_number || m.chassis_number ? '<div class="vc-cell wide"><span>Αριθμός πλαισίου</span><b class="mono">' + esc(d.chassis_number || m.chassis_number) + '</b></div>' : '') +
            (d.first_registration_date ? '<div class="vc-cell"><span>1η κυκλοφορία</span><b>' + esc(fmtDate(d.first_registration_date)) + '</b></div>' : '') +
            (d.license_issued_date ? '<div class="vc-cell"><span>Έκδοση άδειας</span><b>' + esc(fmtDate(d.license_issued_date)) + '</b></div>' : '') +
            (d.kteo_inspection_date ? '<div class="vc-cell"><span>Τελευταίος έλεγχος</span><b>' + esc(fmtDate(d.kteo_inspection_date)) + '</b></div>' : '') +
            (d.kteo_inspection_type ? '<div class="vc-cell"><span>Τύπος ελέγχου</span><b>' + esc(d.kteo_inspection_type) + '</b></div>' : '') +
            (typeof d.odometer_km === 'number' ? '<div class="vc-cell"><span>Χιλιόμετρα ΚΤΕΟ</span><b>' + num(d.odometer_km) + ' km</b></div>' : '') +
            (typeof d.taxable_hp === 'number' ? '<div class="vc-cell"><span>Φορολογήσιμη ισχύς</span><b>' + num(d.taxable_hp) + ' HP</b></div>' : '') +
            (d.first_registration_abroad_date ? '<div class="vc-cell"><span>1η κυκλ. εξωτερικού</span><b>' + esc(fmtDate(d.first_registration_abroad_date)) + '</b></div>' : '') +
            '</div>';

        if (showCross) {
            html += '<div class="vc-cross">' +
                '<div class="vc-chead"><div></div><div>Χαρτί</div><div>Μητρώο</div><div></div></div>' +
                crossRow('make', 'Μάρκα', m.make, d.make) +
                crossRow('color', 'Χρώμα', m.color, d.color) +
                crossRow('vehicle_type', 'Είδος', m.vehicle_type, d.vehicle_type) +
                crossRow('chassis_number', 'Πλαίσιο', m.chassis_number, d.chassis_number) +
                '<p class="vc-hint" style="margin-top:9px">Γράψε τι αναγράφεται στην άδεια κυκλοφορίας. Απόκλιση σημαίνει πιθανή πλαστή άδεια, μεταβολή χωρίς δήλωση ή άλλο όχημα — επιβεβαίωσε επιτόπου.</p></div>';
        }

        html += '<div class="vc-acts">';
        if (vk && vk !== curVeh) html += '<button type="button" class="vc-act p" data-vc-setveh="' + vk + '">' + SVG.swap + 'Ορισμός οχήματος: ' + esc(VEH[vk].short) + '</button>';
        else if (vk) html += '<button type="button" class="vc-act" data-vc-setveh="' + vk + '">' + SVG.ok + 'Όχημα: ' + esc(VEH[vk].short) + '</button>';
        html += '<button type="button" class="vc-act" data-vc-copy>' + SVG.copy + 'Αντιγραφή</button>' +
            '<a class="vc-act" href="' + SITE + '" target="_blank" rel="noopener">' + SVG.ext + 'OpenCar</a>' +
            '<button type="button" class="vc-act" data-vc-clear>' + SVG.close + 'Καθαρισμός</button></div>';

        html += '<p class="vc-hint">Το μητρώο δεν δίνει στοιχεία ιδιοκτήτη, κλοπής ή τελών κυκλοφορίας. «Χωρίς πληροφορία» δεν σημαίνει ανασφάλιστο. Ο αριθμός κυκλοφορίας μένει προσωρινά στη συσκευή· κάθε αναζήτηση καταγράφεται από το data.gov.gr.</p>';

        setHtml(els.body, html);
        paintCrossMarks();
    }

    function copySummary() {
        const d = (current && current.data) || {};
        const m = manual || {};
        let plate = d.plate;
        if (!plate) { try { plate = sessionStorage.getItem(PLATE_KEY) || ''; } catch (e) { plate = ''; } }
        const parts = [];
        if (plate) parts.push('ΑΡΙΘ. ΚΥΚΛ.: ' + plate);
        const kind = d.vehicle_type || m.vehicle_type; if (kind) parts.push('ΕΙΔΟΣ: ' + kind);
        const mk = d.make || m.make; if (mk) parts.push('ΜΑΡΚΑ: ' + mk);
        const cl = d.color || m.color; if (cl) parts.push('ΧΡΩΜΑ: ' + cl);
        const vin = d.chassis_number || m.chassis_number; if (vin) parts.push('ΠΛΑΙΣΙΟ: ' + vin);
        if (current) {
            parts.push('ΑΣΦΑΛΙΣΗ: ' + insuranceState(d).label);
            parts.push('ΚΤΕΟ: ' + kteoState(d).label);
            parts.push('ΚΑΤΑΣΤΑΣΗ: ' + statusState(d).label);
            if (current.stale) parts.push('(στοιχεία μητρώου' + (current.asOf ? ' έως ' + fmtDate(current.asOf) : ' πιθανώς ξεπερασμένα') + ' — επιβεβαίωση)');
        }
        if (!parts.length) { toast('Δεν υπάρχουν στοιχεία για αντιγραφή.'); return; }
        const text = parts.join(' · ');
        try {
            navigator.clipboard.writeText(text).then(function () { toast('Αντιγράφηκαν τα στοιχεία οχήματος.'); })
                .catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    // ------------------------------------------------------------
    // ΑΝΟΙΓΜΑ / ΚΛΕΙΣΙΜΟ
    // ------------------------------------------------------------
    function syncLock() { if (typeof window.syncModalLock === 'function') window.syncModalLock(); }

    function openVehicleSheet(plate) {
        build();
        let p = plate;
        if (!p) { try { p = sessionStorage.getItem(PLATE_KEY) || ''; } catch (e) { p = ''; } }
        if (p) els.plate.value = p;
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        paintFeedback();
        render();
        syncLock();
        if (!p) setTimeout(function () { try { els.plate.focus(); } catch (e) {} }, 200);
    }

    function closeVehicleSheet() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
        if (coolTimer) { clearInterval(coolTimer); coolTimer = null; cooldown = 0; }
    }

    function mountRow() {
        if (document.getElementById('vcMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'vcMenuBtn';
        btn.setAttribute('onclick', 'openVehicleCheck()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:22px;height:22px"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6 10h5M6 14h8"/></svg>' +
            '<span>Άδεια Κυκλοφορίας · Μητρώο</span>';
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows.length; i++) {
            if (/Έλεγχος οχήματος|Υπολογιστής|Πριν φύγεις|Ειδοποιήσεις/.test(rows[i].textContent || '')) {
                sheet.insertBefore(btn, rows[i]); placed = true; break;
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
            if (q === 'vehicle' || h === 'vehicle') {
                u.searchParams.delete('quick'); u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(function () { openVehicleSheet(); }, 520);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 380); });
    else setTimeout(init, 380);

    window.openVehicleCheck = openVehicleSheet;
    window.openVehicleSheet = openVehicleSheet;
    window.closeVehicleSheet = closeVehicleSheet;
    window.closeVehicleModal = closeVehicleSheet;
})();