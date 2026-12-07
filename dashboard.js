// ============================================================
// dashboard.js — Κέντρο βάρδιας (v1)
// Μία οθόνη: τρέχουσα κατάσταση, όλα τα εργαλεία, σημερινή
// κίνηση, επείγουσες προθεσμίες και νομοθετική ενημερότητα.
// Διαβάζει πραγματική κατάσταση από τα υπόλοιπα modules.
// Δεν πειράζει κανένα υπάρχον αρχείο.
// ============================================================

(function () {
    'use strict';

    const VEHICLES = {
        car:   { label: 'Επιβατικό Ι.Χ.', short: 'ΙΧ' },
        moto:  { label: 'Μοτοσικλέτα / Μοτοποδήλατο', short: 'Μοτο' },
        truck: { label: 'Φορτηγό', short: 'Φορτηγό' },
        epho:  { label: 'ΕΠΗΟ', short: 'ΕΠΗΟ' }
    };

    const TOOLS = [
        { id: 'calc',   fn: 'openSanctionCalc', label: 'Ταχύτητα / Αλκοόλ', hint: 'Μέτρηση → κατηγορία', tone: 'amber',
          icon: 'M12 20a8 8 0 1 0-8-8 M12 12l4-4 M4 20h16' },
        { id: 'recid',  fn: 'openRecidivism',   label: 'Υποτροπή', hint: 'Άρθρο 110 ανά φορά', tone: 'red',
          icon: 'M1 4v6h6 M3.51 15a9 9 0 1 0 2.13-9.36L1 10' },
        { id: 'check',  fn: 'openPreflight',    label: 'Έλεγχος βεβαίωσης', hint: 'Πριν την εκτύπωση', tone: 'green',
          icon: 'M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
        { id: 'ledger', fn: 'openLedger',       label: 'Ημερολόγιο', hint: 'Καταχωρημένες βεβαιώσεις', tone: 'gold',
          icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' },
        { id: 'docket', fn: 'openDocket',       label: 'Εκκρεμότητες', hint: 'Προθεσμίες & επιδόσεις', tone: 'violet',
          icon: 'M3 4h18v18H3z M16 2v4 M8 2v4 M3 10h18 M9 16l2 2 4-4' },
        { id: 'svc',    fn: 'openServices',     label: 'Υπηρεσίες ΕΛ.ΑΣ.', hint: '129 υπηρεσίες & διευθύνσεις', tone: 'blue',
          icon: 'M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-6h6v6' },
        { id: 'aid',    fn: 'openFirstAidLightbox', label: 'Έκτακτη ανάγκη', hint: 'Τροχαίο · ΚΑΡΠΑ · AED', tone: 'crimson',
          icon: 'M12 5v14 M5 12h14' },
        { id: 'signs',  fn: 'toggleAlphaSheet', label: 'Ευρετήριο Α–Ω', hint: 'Λέξεις-κλειδιά παραβάσεων', tone: 'slate',
          icon: 'M4 6h16 M4 12h16 M4 18h10' },
        { id: 'vehicle',fn: 'openVehicleCheck', label: 'Έλεγχος οχήματος', hint: 'Πινακίδα → OpenCar', tone: 'teal',
          icon: 'M5 17h14 M6 9l2-4h8l2 4 M4 17v-8h16v8 M7 17v2 M17 17v2' },
        { id: 'law',    fn: null,               label: 'Πηγές & ενημερότητα', hint: 'Νόμοι, ΦΕΚ, εκκρεμότητες', tone: 'indigo',
          icon: 'M12 3l9 5-9 5-9-5 9-5z M3 13l9 5 9-5' }
    ];

    let st = { dense: false, scale: 1, showStats: true, showTools: true, showToday: true, showUrgent: true, pinned: [] };
    let els = null;
    let lawMeta = null;
    let tick = null;

    try {
        const saved = JSON.parse(localStorage.getItem('kok_dash_prefs') || 'null');
        if (saved && typeof saved === 'object') st = Object.assign(st, saved);
        if (!Array.isArray(st.pinned)) st.pinned = [];
    } catch (e) {}

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function money(n) {
        return (Math.round(Number(n) * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
    }
    function jget(key, fallback) {
        try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; }
        catch (e) { return fallback; }
    }
    function sget(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
    function savePrefs() { try { localStorage.setItem('kok_dash_prefs', JSON.stringify(st)); } catch (e) {} }

    function vehicleKey() {
        try { if (typeof currentVehicle !== 'undefined' && VEHICLES[currentVehicle]) return currentVehicle; } catch (e) {}
        const v = sget('kok_vehicle');
        return VEHICLES[v] ? v : 'car';
    }
    function otaNow() {
        try { if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) return selectedOta; } catch (e) {}
        const o = jget('kok_selected_ota', null);
        return (o && o.code) ? o : null;
    }
    function selection() {
        try {
            if (typeof data === 'undefined' || !Array.isArray(data)) return [];
            if (typeof selectedIds === 'undefined' || !selectedIds) return [];
            return data.filter(function (v) { return selectedIds.has(v.id); });
        } catch (e) { return []; }
    }
    function ledgerRows() { const r = jget('kok_ledger_v1', []); return Array.isArray(r) ? r : []; }
    function docketRows() { const r = jget('kok_docket_v1', []); return Array.isArray(r) ? r : []; }
    function favCount() {
        const f = jget('kok_favorites', {});
        return Object.keys(f || {}).filter(function (k) { return f[k]; }).length;
    }
    function daysLeft(iso) {
        if (!iso) return null;
        const t = new Date(iso + 'T00:00:00');
        if (isNaN(t.getTime())) return null;
        const n = new Date(); n.setHours(0, 0, 0, 0);
        return Math.round((t.getTime() - n.getTime()) / 86400000);
    }
    function fmtDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso + 'T00:00:00');
        return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('el-GR');
    }

    function snapshot() {
        const sel = selection();
        const led = ledgerRows();
        const dock = docketRows();
        const t0 = new Date(); t0.setHours(0, 0, 0, 0);
        const today = t0.getTime();

        const totalFine = sel.length && typeof window.calculateTotalFine === 'function'
            ? window.calculateTotalFine(sel) : 0;
        const points = sel.reduce(function (a, v) { return a + (v.points || 0); }, 0);
        let lic = 0, doc = 0, life = false;
        if (typeof window.parseSanctions === 'function') {
            sel.forEach(function (v) {
                const s = window.parseSanctions(v.suspend);
                lic += s.licenseDays; doc += s.documentDays; if (s.lifeLicense) life = true;
            });
        }

        const ledToday = led.filter(function (r) { return r && r.ts >= today; });
        const openDock = dock.filter(function (r) { return r && (r.status === 'open' || r.status === 'doing'); });
        const urgent = openDock.map(function (r) {
            const dl = daysLeft(r.due);
            return { row: r, dl: dl };
        }).filter(function (x) { return x.dl !== null && x.dl <= 3; })
          .sort(function (a, b) { return a.dl - b.dl; });

        return {
            sel: sel, totalFine: totalFine, points: points, lic: lic, doc: doc, life: life,
            criminal: sel.some(function (v) { return v.criminal; }),
            vehicle: vehicleKey(), ota: otaNow(), address: sget('kok_last_address').trim(),
            ledToday: ledToday, ledTotal: led.length,
            sumToday: ledToday.reduce(function (a, r) { return a + (Number(r.totalFine) || 0); }, 0),
            openDock: openDock.length, urgent: urgent,
            overdue: openDock.filter(function (r) { const d = daysLeft(r.due); return d !== null && d < 0; }).length,
            favs: favCount()
        };
    }

    function toolBadge(id, s) {
        if (id === 'check') {
            if (!s.sel.length) return null;
            if (!s.ota || !s.address) return { text: 'Ελλιπή', tone: 'warn' };
            return { text: 'Έτοιμο', tone: 'ok' };
        }
        if (id === 'ledger') return s.ledTotal ? { text: s.ledToday.length + ' σήμερα', tone: 'info' } : null;
        if (id === 'docket') {
            if (s.overdue) return { text: s.overdue + ' εκπρόθεσμες', tone: 'danger' };
            if (s.urgent.length) return { text: s.urgent.length + ' επείγοντα', tone: 'warn' };
            return s.openDock ? { text: s.openDock + ' ανοιχτές', tone: 'info' } : null;
        }
        if (id === 'signs') return s.favs ? { text: s.favs + ' αγαπημένα', tone: 'info' } : null;
        if (id === 'law') {
            if (!lawMeta) return { text: 'Άγνωστο', tone: 'warn' };
            const blocking = (lawMeta.pending || []).some(function (p) { return p.affectsData; });
            return blocking ? { text: 'Εκκρεμεί', tone: 'warn' } : { text: 'έως ' + (lawMeta.incorporatedThrough || '—'), tone: 'ok' };
        }
        return null;
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('dbStyles')) return;
        const s = document.createElement('style');
        s.id = 'dbStyles';
        s.textContent = [
            '#dbOverlay{position:fixed;inset:0;z-index:10008;display:none;flex-direction:column;background:radial-gradient(1100px 520px at 8% -8%,rgba(217,179,108,.16),transparent 62%),radial-gradient(900px 460px at 96% 4%,rgba(37,99,235,.18),transparent 64%),linear-gradient(168deg,#081426 0%,#12294A 46%,#2B1B44 100%);font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#EAF0F8}',
            '#dbOverlay.on{display:flex}',
            '#dbOverlay *{box-sizing:border-box}',
            '.db-top{display:flex;align-items:center;gap:10px;padding:12px 16px;background:rgba(4,14,28,.5);border-bottom:1px solid rgba(217,179,108,.34);flex-wrap:wrap;backdrop-filter:blur(6px)}',
            '.db-mark{width:36px;height:36px;border-radius:11px;background:linear-gradient(140deg,#D9B36C,#A8762F);display:grid;place-items:center;font-weight:900;color:#0B1F3A;font-size:16px;flex:0 0 auto}',
            '.db-title{font-size:15.5px;font-weight:800;line-height:1.15}',
            '.db-title small{display:block;font-size:10px;font-weight:600;letter-spacing:1px;color:#D9B36C;margin-top:2px}',
            '.db-sos{display:flex;gap:6px;margin-left:auto}',
            '.db-sos a{display:inline-flex;align-items:center;justify-content:center;min-width:54px;height:38px;padding:0 12px;border-radius:11px;background:#DC2626;color:#fff;font-weight:800;font-size:15px;text-decoration:none;border:1.5px solid rgba(255,255,255,.3)}',
            '.db-sos a.alt{background:#fff;color:#B91C1C}',
            '.db-sos a.fire{background:#D97706}',
            '.db-sos a:active{transform:scale(.95)}',
            '.db-x{width:38px;height:38px;border-radius:11px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.db-tools{display:flex;gap:6px;padding:9px 14px;overflow-x:auto;background:rgba(4,14,28,.34);border-bottom:1px solid rgba(255,255,255,.08);scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.db-tools::-webkit-scrollbar{height:7px}',
            '.db-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.db-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.db-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.db-tool{flex:0 0 auto;height:36px;padding:0 12px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.db-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.db-tool.go{background:linear-gradient(135deg,#16A34A,#0F7A37);border-color:#0F7A37;color:#fff}',
            '.db-body{flex:1;overflow-y:auto;padding:16px 16px 30px;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.09)}',
            '.db-body::-webkit-scrollbar{width:11px}',
            '.db-body::-webkit-scrollbar-track{background:rgba(255,255,255,.09);border-radius:8px}',
            '.db-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid rgba(255,255,255,.09);background-clip:padding-box}',
            '.db-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.db-wrap{max-width:940px;margin:0 auto}',
            '.db-sec{margin-bottom:20px}',
            '.db-h{display:flex;align-items:center;gap:9px;margin:0 0 10px;font-size:10.5px;font-weight:800;letter-spacing:1.4px;color:#9FB6D4;text-transform:uppercase}',
            '.db-h:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(217,179,108,.5),transparent)}',
            '.db-state{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
            '.db-card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.13);border-top:3px solid rgba(217,179,108,.6);border-radius:14px;padding:13px 14px}',
            '.db-card span{display:block;font-size:9.5px;font-weight:800;letter-spacing:.9px;color:#9FB6D4;text-transform:uppercase}',
            '.db-card b{display:block;font-size:calc(19px * var(--db-scale,1));font-weight:800;line-height:1.2;margin-top:5px;color:#fff;word-break:break-word}',
            '.db-card em{font-style:normal;display:block;font-size:11px;color:#B9CBE2;margin-top:3px;line-height:1.4}',
            '.db-card.fine{border-top-color:#DC2626}.db-card.fine b{color:#FCA5A5;font-size:calc(24px * var(--db-scale,1))}',
            '.db-card.ok{border-top-color:#16A34A}',
            '.db-card.warn{border-top-color:#D97706}.db-card.warn b{color:#FCD34D}',
            '.db-card.empty b{color:#7E93B0;font-size:calc(15px * var(--db-scale,1))}',
            '.db-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:10px}',
            '.db-tile{position:relative;display:flex;align-items:flex-start;gap:11px;text-align:left;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-left:4px solid #D9B36C;border-radius:14px;padding:13px 13px;color:#EAF0F8;font:inherit;cursor:pointer;transition:transform .14s,background .14s,border-color .14s;min-height:76px}',
            '.db-tile:hover{background:rgba(255,255,255,.13);transform:translateY(-2px)}',
            '.db-tile:active{transform:scale(.985)}',
            '.db-tile.pinned{background:linear-gradient(120deg,rgba(217,179,108,.2),rgba(255,255,255,.07));border-color:rgba(217,179,108,.55)}',
            '.db-tile.amber{border-left-color:#D97706}.db-tile.red{border-left-color:#DC2626}',
            '.db-tile.green{border-left-color:#16A34A}.db-tile.gold{border-left-color:#D9B36C}',
            '.db-tile.violet{border-left-color:#7C3AED}.db-tile.blue{border-left-color:#2563EB}',
            '.db-tile.crimson{border-left-color:#BE123C}.db-tile.slate{border-left-color:#64748B}',
            '.db-tile.teal{border-left-color:#0891B2}.db-tile.indigo{border-left-color:#4F46E5}',
            '.db-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.1);display:grid;place-items:center}',
            '.db-ic svg{width:17px;height:17px;fill:none;stroke:#D9B36C;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
            '.db-tx{flex:1;min-width:0}',
            '.db-tx b{display:block;font-size:calc(13.5px * var(--db-scale,1));font-weight:800;line-height:1.25}',
            '.db-tx em{font-style:normal;display:block;font-size:11px;color:#A9C0DC;margin-top:3px;line-height:1.35}',
            '.db-badge{display:inline-block;margin-top:7px;font-size:9.5px;font-weight:800;letter-spacing:.4px;padding:3px 8px;border-radius:6px}',
            '.db-badge.ok{background:rgba(22,163,74,.24);color:#86EFAC}',
            '.db-badge.info{background:rgba(37,99,235,.24);color:#93C5FD}',
            '.db-badge.warn{background:rgba(217,119,6,.26);color:#FCD34D}',
            '.db-badge.danger{background:rgba(220,38,38,.28);color:#FCA5A5}',
            '.db-pin{position:absolute;top:8px;right:8px;width:26px;height:26px;border-radius:8px;border:0;background:rgba(255,255,255,.1);color:#9FB6D4;font-size:12px;cursor:pointer;line-height:1}',
            '.db-pin.on{background:#D9B36C;color:#0B1F3A}',
            '.db-list{display:flex;flex-direction:column;gap:8px}',
            '.db-row{display:flex;align-items:center;gap:11px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-left:4px solid #64748B;border-radius:12px;padding:11px 13px}',
            '.db-row.overdue{border-left-color:#DC2626;background:linear-gradient(100deg,rgba(220,38,38,.16),rgba(255,255,255,.06) 60%)}',
            '.db-row.today{border-left-color:#EA580C}',
            '.db-row.soon{border-left-color:#D97706}',
            '.db-row .n{flex:1;min-width:0}',
            '.db-row .n b{display:block;font-size:calc(13px * var(--db-scale,1));font-weight:800;color:#fff;line-height:1.3}',
            '.db-row .n em{font-style:normal;display:block;font-size:11px;color:#A9C0DC;margin-top:2px}',
            '.db-row .d{flex:0 0 auto;text-align:right}',
            '.db-row .d b{display:block;font-size:19px;font-weight:900;line-height:1;color:#fff;font-variant-numeric:tabular-nums}',
            '.db-row.overdue .d b{color:#FCA5A5}',
            '.db-row .d span{display:block;font-size:9px;font-weight:800;letter-spacing:.5px;color:#9FB6D4;text-transform:uppercase;margin-top:3px}',
            '.db-empty{background:rgba(255,255,255,.05);border:1.5px dashed rgba(255,255,255,.18);border-radius:13px;padding:20px 16px;text-align:center;font-size:12.5px;line-height:1.6;color:#A9C0DC}',
            '.db-note{font-size:11px;line-height:1.55;color:#8FA6C4;margin:14px 2px 0;text-align:center}',
            '.db-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
            '.db-act button{height:40px;padding:0 14px;border-radius:11px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#EAF0F8;font:inherit;font-size:12px;font-weight:800;cursor:pointer}',
            '.db-act button:hover{background:rgba(255,255,255,.16)}',
            '.db-act button.p{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.db-act button.dz{color:#FCA5A5;border-color:rgba(220,38,38,.5)}',
            '#dbOverlay.dense .db-card{padding:9px 11px}',
            '#dbOverlay.dense .db-tile{min-height:58px;padding:9px 11px}',
            '#dbOverlay.dense .db-tx em{display:none}',
            '#dbOverlay.dense .db-sec{margin-bottom:14px}',
            '@media(max-width:520px){.db-grid{grid-template-columns:1fr}.db-top{padding:10px 12px}.db-body{padding:13px 12px 26px}}'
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
        ov.id = 'dbOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Κέντρο βάρδιας');
        ov.innerHTML =
            '<div class="db-top">' +
            '<div class="db-mark">Κ</div>' +
            '<div class="db-title">Κέντρο βάρδιας<small>ΚΟΚ ΤΣΕΠΗΣ</small></div>' +
            '<div class="db-sos">' +
            '<a href="tel:166">166</a><a class="alt" href="tel:112">112</a><a class="fire" href="tel:199">199</a>' +
            '</div>' +
            '<button type="button" class="db-x" data-db-close aria-label="Κλείσιμο">✕</button>' +
            '</div>' +
            '<div class="db-tools">' +
            '<button type="button" class="db-tool go" data-db-pdf>Έκδοση βεβαίωσης</button>' +
            '<button type="button" class="db-tool" data-db-refresh>Ανανέωση</button>' +
            '<button type="button" class="db-tool" data-db-dense></button>' +
            '<button type="button" class="db-tool" data-db-smaller>A−</button>' +
            '<button type="button" class="db-tool" data-db-bigger>A+</button>' +
            '<button type="button" class="db-tool" data-db-stats></button>' +
            '<button type="button" class="db-tool" data-db-tools-sec></button>' +
            '<button type="button" class="db-tool" data-db-today></button>' +
            '<button type="button" class="db-tool" data-db-urgent></button>' +
            '<button type="button" class="db-tool" data-db-summary>Σύνοψη βάρδιας</button>' +
            '<button type="button" class="db-tool" data-db-theme>Νύχτα / Μέρα</button>' +
            '<button type="button" class="db-tool" data-db-reset>Επαναφορά διάταξης</button>' +
            '</div>' +
            '<div class="db-body"><div class="db-wrap" data-db-wrap></div></div>';
        document.body.appendChild(ov);
        els = { ov: ov, wrap: ov.querySelector('[data-db-wrap]') };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (hit('[data-db-close]')) { closeDashboard(); return; }
            if (hit('[data-db-refresh]')) { render(); return; }
            if (hit('[data-db-dense]')) { st.dense = !st.dense; savePrefs(); render(); return; }
            if (hit('[data-db-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.12); savePrefs(); render(); return; }
            if (hit('[data-db-bigger]')) { st.scale = Math.min(1.5, st.scale + 0.12); savePrefs(); render(); return; }
            if (hit('[data-db-stats]')) { st.showStats = !st.showStats; savePrefs(); render(); return; }
            if (hit('[data-db-tools-sec]')) { st.showTools = !st.showTools; savePrefs(); render(); return; }
            if (hit('[data-db-today]')) { st.showToday = !st.showToday; savePrefs(); render(); return; }
            if (hit('[data-db-urgent]')) { st.showUrgent = !st.showUrgent; savePrefs(); render(); return; }
            if (hit('[data-db-summary]')) { copySummary(); return; }
            if (hit('[data-db-theme]')) { if (typeof window.toggleDark === 'function') window.toggleDark(); return; }
            if (hit('[data-db-reset]')) {
                st.dense = false; st.scale = 1; st.showStats = true; st.showTools = true;
                st.showToday = true; st.showUrgent = true; st.pinned = [];
                savePrefs(); render(); return;
            }
            if (hit('[data-db-pdf]')) { closeDashboard(); setTimeout(function () { if (typeof window.exportSelectedToPDF === 'function') window.exportSelectedToPDF(); }, 160); return; }
            if (hit('[data-db-clear]')) {
                if (window.confirm('Καθαρισμός όλων των επιλεγμένων παραβάσεων;') && typeof window.clearSelection === 'function') {
                    window.clearSelection(); render();
                }
                return;
            }
            if (hit('[data-db-ota]')) { closeDashboard(); setTimeout(openOta, 160); return; }
            const pin = hit('[data-db-pin]');
            if (pin) {
                e.stopPropagation();
                const id = pin.getAttribute('data-db-pin');
                const i = st.pinned.indexOf(id);
                if (i >= 0) st.pinned.splice(i, 1); else st.pinned.push(id);
                savePrefs(); render(); return;
            }
            const tile = hit('[data-db-tool]');
            if (tile) { launch(tile.getAttribute('data-db-tool')); return; }
        });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key === 'Escape') closeDashboard();
        });
    }

    function openOta() {
        const sec = document.getElementById('otaSection');
        if (sec && !sec.classList.contains('open') && typeof window.toggleOtaSection === 'function') window.toggleOtaSection();
        setTimeout(function () {
            if (sec) { try { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
            const inp = document.getElementById('otaSearchInput');
            if (inp) inp.focus();
        }, 200);
    }

    function launch(id) {
        const tool = TOOLS.find(function (t) { return t.id === id; });
        if (!tool) return;
        closeDashboard();
        setTimeout(function () {
            if (id === 'law') {
                const pill = document.getElementById('lpPill');
                if (pill) { pill.click(); return; }
                if (typeof showToast === 'function') showToast('Το πάνελ πηγών δεν είναι διαθέσιμο.');
                return;
            }
            if (typeof window[tool.fn] === 'function') window[tool.fn]();
            else if (typeof showToast === 'function') showToast('Το εργαλείο δεν είναι διαθέσιμο σε αυτή την έκδοση.');
        }, 170);
    }

    function copySummary() {
        const s = snapshot();
        const lines = [];
        lines.push('ΣΥΝΟΨΗ ΒΑΡΔΙΑΣ — ΚΟΚ Τσέπης');
        lines.push(new Date().toLocaleString('el-GR'));
        lines.push('');
        lines.push('Όχημα: ' + VEHICLES[s.vehicle].label);
        lines.push('Δήμος: ' + (s.ota ? s.ota.name + ' (' + s.ota.code + ')' : '—'));
        lines.push('Σημείο: ' + (s.address || '—'));
        lines.push('');
        lines.push('Επιλεγμένες παραβάσεις: ' + s.sel.length);
        if (s.sel.length) {
            lines.push('Σύνολο προστίμου: ' + money(s.totalFine));
            lines.push('Άδεια: ' + (s.life ? 'δια βίου' : s.lic + ' ημέρες') + ' · Στοιχεία: ' + s.doc + ' ημέρες · ΣΕΣΟ: ' + s.points);
            s.sel.forEach(function (v) { lines.push('  - ' + v.name + ' [' + v.article + ']'); });
        }
        lines.push('');
        lines.push('Καταχωρημένες σήμερα: ' + s.ledToday.length + ' (σύνολο ' + money(s.sumToday) + ')');
        lines.push('Ανοιχτές εκκρεμότητες: ' + s.openDock + (s.overdue ? ' — ' + s.overdue + ' εκπρόθεσμες' : ''));
        if (s.urgent.length) {
            s.urgent.slice(0, 8).forEach(function (x) {
                lines.push('  ! ' + (x.row.ref || x.row.type) + ' — ' + (x.dl < 0 ? Math.abs(x.dl) + ' ημ. εκπρόθεσμο' : x.dl === 0 ? 'λήγει σήμερα' : x.dl + ' ημέρες'));
            });
        }
        if (lawMeta) lines.push('Νομοθετική βάση έως: ' + (lawMeta.incorporatedThrough || '—'));

        const text = lines.join('\n');
        try {
            navigator.clipboard.writeText(text).then(function () {
                if (typeof showToast === 'function') showToast('Η σύνοψη αντιγράφηκε.');
            }).catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    // ------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------
    function tileHtml(t, s) {
        const badge = toolBadge(t.id, s);
        const pinned = st.pinned.indexOf(t.id) >= 0;
        return '<button type="button" class="db-tile ' + t.tone + (pinned ? ' pinned' : '') + '" data-db-tool="' + t.id + '">' +
            '<span class="db-ic"><svg viewBox="0 0 24 24"><path d="' + t.icon + '"/></svg></span>' +
            '<span class="db-tx"><b>' + esc(t.label) + '</b><em>' + esc(t.hint) + '</em>' +
            (badge ? '<span class="db-badge ' + badge.tone + '">' + esc(badge.text) + '</span>' : '') +
            '</span>' +
            '<span class="db-pin' + (pinned ? ' on' : '') + '" data-db-pin="' + t.id + '" role="button" aria-label="Καρφίτσωμα">' + (pinned ? '★' : '☆') + '</span>' +
            '</button>';
    }

    function render() {
        build();
        const s = snapshot();
        els.ov.classList.toggle('dense', st.dense);
        els.ov.style.setProperty('--db-scale', st.scale);

        const q = function (sel) { return els.ov.querySelector(sel); };
        q('[data-db-dense]').textContent = st.dense ? 'Πυκνή διάταξη' : 'Άνετη διάταξη';
        q('[data-db-dense]').classList.toggle('on', st.dense);
        q('[data-db-stats]').textContent = st.showStats ? 'Κατάσταση: ON' : 'Κατάσταση: OFF';
        q('[data-db-stats]').classList.toggle('on', st.showStats);
        q('[data-db-tools-sec]').textContent = st.showTools ? 'Εργαλεία: ON' : 'Εργαλεία: OFF';
        q('[data-db-tools-sec]').classList.toggle('on', st.showTools);
        q('[data-db-today]').textContent = st.showToday ? 'Σήμερα: ON' : 'Σήμερα: OFF';
        q('[data-db-today]').classList.toggle('on', st.showToday);
        q('[data-db-urgent]').textContent = st.showUrgent ? 'Επείγοντα: ON' : 'Επείγοντα: OFF';
        q('[data-db-urgent]').classList.toggle('on', st.showUrgent);
        q('[data-db-pdf]').textContent = s.sel.length ? 'Έκδοση βεβαίωσης (' + s.sel.length + ')' : 'Έκδοση βεβαίωσης';

        let html = '';

        if (st.showStats) {
            const otaTxt = s.ota ? s.ota.name : 'Δεν επιλέχθηκε';
            const otaSub = s.ota ? 'Κωδικός ' + s.ota.code : 'Χρειάζεται για το PDF';
            html += '<div class="db-sec"><div class="db-h">Κατάσταση τώρα</div><div class="db-state">' +
                '<div class="db-card' + (s.sel.length ? ' fine' : ' empty') + '"><span>Σύνολο προστίμου</span><b>' +
                (s.sel.length ? money(s.totalFine) : 'Καμία επιλογή') + '</b><em>' +
                (s.sel.length ? s.sel.length + ' παραβάσεις' + (s.criminal ? ' · πλημμέλημα' : '') : 'Τσέκαρε παραβάσεις στη λίστα') + '</em></div>' +
                '<div class="db-card"><span>Όχημα</span><b>' + esc(VEHICLES[s.vehicle].short) + '</b><em>' +
                esc(VEHICLES[s.vehicle].label) + (s.vehicle === 'moto' ? ' · ήμισυ 38§11' : '') + '</em></div>' +
                '<div class="db-card ' + (s.ota ? 'ok' : 'warn') + '"><span>Δήμος (ΟΤΑ)</span><b>' + esc(otaTxt) + '</b><em>' + esc(otaSub) + '</em></div>' +
                '<div class="db-card ' + (s.address ? 'ok' : 'warn') + '"><span>Σημείο ελέγχου</span><b>' +
                esc(s.address || 'Δεν ορίστηκε') + '</b><em>' + (s.address ? 'Από τον εντοπισμό' : 'Χρειάζεται για το PDF') + '</em></div>' +
                '<div class="db-card"><span>Αφαιρέσεις</span><b>' + (s.life ? 'Δια βίου' : s.lic + ' ημ.') + '</b><em>Στοιχεία: ' + s.doc + ' ημ. · ΣΕΣΟ: ' + s.points + '</em></div>' +
                '</div>' +
                '<div class="db-act">' +
                (s.ota && s.address ? '' : '<button type="button" data-db-ota>Συμπλήρωση ΟΤΑ / σημείου</button>') +
                (s.sel.length ? '<button type="button" class="p" data-db-pdf>Έκδοση βεβαίωσης</button><button type="button" class="dz" data-db-clear>Καθαρισμός επιλογών</button>' : '') +
                '</div></div>';
        }

        if (st.showTools) {
            const ordered = TOOLS.slice().sort(function (a, b) {
                const pa = st.pinned.indexOf(a.id) >= 0 ? 0 : 1;
                const pb = st.pinned.indexOf(b.id) >= 0 ? 0 : 1;
                return pa - pb;
            });
            html += '<div class="db-sec"><div class="db-h">Εργαλεία</div><div class="db-grid">' +
                ordered.map(function (t) { return tileHtml(t, s); }).join('') + '</div></div>';
        }

        if (st.showToday) {
            html += '<div class="db-sec"><div class="db-h">Σήμερα</div><div class="db-state">' +
                '<div class="db-card' + (s.ledToday.length ? ' ok' : ' empty') + '"><span>Βεβαιώσεις</span><b>' + s.ledToday.length + '</b><em>Σύνολο ημερολογίου: ' + s.ledTotal + '</em></div>' +
                '<div class="db-card"><span>Ποσά ημέρας</span><b>' + money(s.sumToday) + '</b><em>Από καταχωρημένες βεβαιώσεις</em></div>' +
                '<div class="db-card ' + (s.overdue ? 'warn' : '') + '"><span>Εκκρεμότητες</span><b>' + s.openDock + '</b><em>' +
                (s.overdue ? s.overdue + ' εκπρόθεσμες' : 'Καμία εκπρόθεσμη') + '</em></div>' +
                '<div class="db-card"><span>Αγαπημένα</span><b>' + s.favs + '</b><em>Παραβάσεις με αστέρι</em></div>' +
                '</div></div>';
        }

        if (st.showUrgent) {
            html += '<div class="db-sec"><div class="db-h">Επείγουσες προθεσμίες</div>';
            if (!s.urgent.length) {
                html += '<div class="db-empty">Καμία προθεσμία μέσα στις επόμενες τρεις ημέρες.<br>Οι εκπρόθεσμες εμφανίζονται εδώ αυτόματα.</div>';
            } else {
                html += '<div class="db-list">' + s.urgent.slice(0, 6).map(function (x) {
                    const r = x.row, dl = x.dl;
                    const cls = dl < 0 ? 'overdue' : dl === 0 ? 'today' : 'soon';
                    const big = dl < 0 ? Math.abs(dl) : dl;
                    const lbl = dl < 0 ? 'ημ. εκπρόθεσμο' : dl === 0 ? 'σήμερα' : 'ημέρες';
                    return '<div class="db-row ' + cls + '"><span class="n"><b>' + esc(r.ref || r.type || 'Υπόθεση') + '</b>' +
                        '<em>' + esc([r.service, r.person, r.plate].filter(Boolean).join(' · ') || ('Λήξη ' + fmtDate(r.due))) + '</em></span>' +
                        '<span class="d"><b>' + big + '</b><span>' + lbl + '</span></span></div>';
                }).join('') + '</div>';
                if (s.urgent.length > 6) html += '<div class="db-act"><button type="button" data-db-tool="docket">Όλες οι εκκρεμότητες (' + s.urgent.length + ')</button></div>';
            }
            html += '</div>';
        }

        if (lawMeta) {
            const pending = (lawMeta.pending || []).length;
            html += '<div class="db-sec"><div class="db-h">Νομοθετική ενημερότητα</div>' +
                '<div class="db-state"><div class="db-card ' + (pending ? 'warn' : 'ok') + '">' +
                '<span>Βάση έως</span><b>' + esc(lawMeta.incorporatedThrough || '—') + '</b>' +
                '<em>' + (pending ? pending + ' εκκρεμότητες προς επαλήθευση' : 'Χωρίς εκκρεμότητες') + '</em></div></div>' +
                '<div class="db-act"><button type="button" data-db-tool="law">Πηγές &amp; εκκρεμότητες</button></div></div>';
        }

        html += '<p class="db-note">Το κέντρο βάρδιας διαβάζει μόνο τοπική κατάσταση της συσκευής. Καμία πληροφορία δεν αποστέλλεται. Οι αριθμοί ανανεώνονται αυτόματα όσο είναι ανοιχτό.</p>';

        els.wrap.innerHTML = html;
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    async function loadLaw() {
        try {
            const r = await fetch('law-meta.json', { cache: 'no-cache' });
            lawMeta = r.ok ? await r.json() : null;
        } catch (e) { lawMeta = null; }
    }

    function openDashboard() {
        build();
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
        loadLaw().then(function () { if (els.ov.classList.contains('on')) render(); });
        if (tick) clearInterval(tick);
        tick = setInterval(function () {
            if (els.ov.classList.contains('on')) render();
        }, 30000);
    }

    function closeDashboard() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        if (tick) { clearInterval(tick); tick = null; }
        syncLock();
    }

    // ------------------------------------------------------------
    // ΚΟΥΜΠΙ ΣΤΟ ΜΕΝΟΥ + QUICK ACTION
    // ------------------------------------------------------------
    function mountRow() {
        if (document.getElementById('dbMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'dbMenuBtn';
        btn.setAttribute('onclick', 'openDashboard()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>' +
            '<span>Κέντρο βάρδιας</span>';
        const first = sheet.querySelector('button, .bottom-sheet-row');
        if (first) sheet.insertBefore(btn, first); else sheet.appendChild(btn);
    }

    function init() {
        styles();
        mountRow();
        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            if (q === 'home' || q === 'dashboard' || h === 'home' || h === 'dashboard') {
                u.searchParams.delete('quick'); u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(openDashboard, 520);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 380);

    window.openDashboard = openDashboard;
    window.closeDashboard = closeDashboard;
})();