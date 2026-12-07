// ============================================================
// sanction-calc.js — Υπολογιστής ταχύτητας & αλκοόλ (v1)
// Μετρημένη τιμή → κατηγορία παράβασης → έτοιμη εγγραφή καταλόγου.
// Αυτόνομο: δεν πειράζει κανένα υπάρχον αρχείο. Συνεργάζεται με
// app.js (selectedIds, expandedCards, render, updateSelectionUI,
// focusViolation, syncModalLock, effectiveFine).
// ============================================================

(function () {
    'use strict';

    // ------------------------------------------------------------
    // ΚΛΙΜΑΚΕΣ (άρθρο 24§9 και 46§7 / ΚΥΑ επαγγελματιών)
    // ------------------------------------------------------------
    const SPEED_BANDS = [
        { id: 63, max: 20, label: 'Έως 20 χλμ/ω', article: '24§9αα', tone: 'e2', fine: 150, dur: 'Καμία αφαίρεση', days: 0 },
        { id: 64, max: 30, label: '21 – 30 χλμ/ω', article: '24§9αβ', tone: 'e2b', fine: 150, dur: '20 ημέρες', days: 20 },
        { id: 65, max: 50, label: '31 – 50 χλμ/ω', article: '24§9αγ', tone: 'e3', fine: 350, dur: '30 ημέρες', days: 30 },
        { id: 66, max: Infinity, label: 'Άνω των 50 χλμ/ω', article: '24§9γ', tone: 'e4', fine: 700, dur: '60 ημέρες', days: 60 }
    ];
    const SPEED_ABSOLUTE = { id: 67, label: 'Άνω των 200 χλμ/ω', article: '24§9δ', tone: 'e4x', fine: 2000, dur: '1 έτος', days: 365 };

    const ALCOHOL_GENERAL = [
        { id: 111, upTo: 0.80, label: '0,50 – 0,80 g/l', article: '46§7α', tone: 'e3', fine: 350, dur: '30 ημέρες', days: 30 },
        { id: 112, upTo: 1.10, label: '0,80 – 1,10 g/l', article: '46§7β', tone: 'e4', fine: 700, dur: '90 ημέρες', days: 90 },
        { id: 113, upTo: Infinity, label: 'Άνω του 1,10 g/l', article: '46§7γ', tone: 'e4x', fine: 1200, dur: '180 ημέρες + 180 ημέρες στοιχεία', days: 180, criminal: true }
    ];
    const ALCOHOL_PRO = [
        { id: 116, upTo: 0.80, label: '0,20 – 0,80 g/l', article: 'ΚΥΑ 43500/5691/2002', tone: 'e3', fine: 350, dur: '30 ημέρες', days: 30 },
        { id: 117, upTo: 1.10, label: '0,80 – 1,10 g/l', article: 'ΚΥΑ 43500/5691/2002', tone: 'e4', fine: 700, dur: '90 ημέρες', days: 90 },
        { id: 118, upTo: Infinity, label: 'Άνω του 1,10 g/l', article: 'ΚΥΑ 43500/5691/2002', tone: 'e4x', fine: 1200, dur: '180 ημέρες + 180 ημέρες στοιχεία', days: 180, criminal: true }
    ];

    // Υποτροπή (άρθρο 110) — μόνο όπου προβλέπεται
    const RECIDIVE = {
        speed66: { 2: 141, 3: 142, 4: 142 },
        alcLow: { 2: 144, 3: 145, 4: 145 },
        alcHigh: { 2: 146, 3: 240, 4: 240 }
    };

    const LIMITS = [30, 50, 70, 90, 110, 130];

    let st = {
        tab: 'speed',
        measured: 70,
        limit: 50,
        customLimit: null,
        alcohol: 0.60,
        unit: 'breath',
        pro: false,
        recidive: false,
        times: 2,
        scale: 1
    };
    let els = null;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function num(v, fallback) {
        const n = parseFloat(String(v).replace(',', '.'));
        return isFinite(n) ? n : fallback;
    }
    function dec(n, d) { return (Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace('.', ','); }
    function money(n) { return n.toLocaleString('el-GR') + '€'; }
    function activeLimit() { return st.customLimit != null ? st.customLimit : st.limit; }
    function toBlood(v) { return st.unit === 'breath' ? v * 2 : v; }
    function record(id) {
        if (!id || typeof data === 'undefined' || !Array.isArray(data)) return null;
        return data.find(function (r) { return r.id === id; }) || null;
    }

    // ------------------------------------------------------------
    // ΥΠΟΛΟΓΙΣΜΟΙ
    // ------------------------------------------------------------
    function speedResult() {
        const lim = activeLimit();
        const m = st.measured;
        const excess = m - lim;
        let band = null;

        if (m > 200) band = SPEED_ABSOLUTE;
        else if (excess > 0) {
            band = SPEED_BANDS.find(function (b) { return excess <= b.max; }) || SPEED_BANDS[3];
        }

        let targetId = band ? band.id : null;
        let recNote = '';
        if (st.recidive && band && band.id === 66) {
            targetId = RECIDIVE.speed66[st.times] || targetId;
            recNote = 'Υποτροπή σε υπέρβαση άνω των 50 χλμ/ω — εφαρμόζεται το άρθρο 110 αντί του 24§9γ.';
        } else if (st.recidive && band && band.id === 67) {
            targetId = st.times === 2 ? 243 : 242;
            recNote = 'Υποτροπή σε οδήγηση άνω των 200 χλμ/ω — ειδική εξαίρεση του 110 (αυξημένο πρόστιμο και αφαίρεση).';
        } else if (st.recidive && band) {
            recNote = 'Για αυτή την κλίμακα υπέρβασης δεν προβλέπεται ειδική υποτροπή στο άρθρο 110 — εφαρμόζεται η βασική κύρωση.';
        }

        const rec = record(targetId);
        return {
            kind: 'speed',
            lim: lim,
            measured: m,
            excess: excess,
            band: band,
            targetId: targetId,
            rec: rec,
            recNote: recNote,
            clean: excess <= 0 && m <= 200
        };
    }

    function alcoholResult() {
        const raw = st.alcohol;
        const gl = toBlood(raw);
        const floor = st.pro ? 0.20 : 0.50;
        const table = st.pro ? ALCOHOL_PRO : ALCOHOL_GENERAL;
        let band = null;

        if (gl >= floor) {
            band = table.find(function (b) { return gl <= b.upTo; }) || table[table.length - 1];
        }

        let targetId = band ? band.id : null;
        let recNote = '';
        if (st.recidive && band) {
            const high = gl > 1.10;
            const map = high ? RECIDIVE.alcHigh : RECIDIVE.alcLow;
            targetId = map[st.times] || targetId;
            recNote = high
                ? 'Υποτροπή σε αλκοόλ άνω του 1,10 g/l ή τοξικές ουσίες — ειδική εξαίρεση: 7 έτη στη 2η και 10 έτη στην 3η διάπραξη, ανεξαρτήτως ατυχήματος.'
                : 'Υποτροπή σε αλκοόλ 0,50 – 1,10 g/l — εφαρμόζεται το 110§3α / 4α.';
        }

        const rec = record(targetId);
        return {
            kind: 'alcohol',
            raw: raw,
            gl: gl,
            breath: st.unit === 'breath' ? raw : raw / 2,
            floor: floor,
            band: band,
            targetId: targetId,
            rec: rec,
            recNote: recNote,
            clean: gl < floor
        };
    }

    function current() { return st.tab === 'speed' ? speedResult() : alcoholResult(); }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('scStyles')) return;
        const s = document.createElement('style');
        s.id = 'scStyles';
        s.textContent = [
            '#scOverlay{position:fixed;inset:0;z-index:10003;background:rgba(4,21,46,.68);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#scOverlay.on{display:flex}',
            '#scOverlay *{box-sizing:border-box}',
            '.sc-card{width:100%;max-width:540px;max-height:94vh;display:flex;flex-direction:column;background:#F1F4F9;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -16px 54px rgba(4,21,46,.5)}',
            '.sc-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 58%,#3B1F45);color:#fff}',
            '.sc-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.sc-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.sc-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.sc-tabs{display:flex;gap:4px;padding:8px 12px 0;background:#0B1F3A}',
            '.sc-tabs button{flex:1;min-height:42px;border:0;border-radius:11px 11px 0 0;background:rgba(255,255,255,.08);color:#B9CBE2;font:inherit;font-size:13px;font-weight:800;cursor:pointer}',
            '.sc-tabs button.on{background:#F1F4F9;color:#0B1F3A}',
            '.sc-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.sc-tools::-webkit-scrollbar{height:7px}',
            '.sc-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.sc-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.sc-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.sc-tool{flex:0 0 auto;height:36px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.sc-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.sc-tool.warn{background:#D97706;border-color:#D97706;color:#fff}',
            '.sc-body{flex:1;overflow-y:auto;padding:14px;scrollbar-width:thin;scrollbar-color:#D9B36C #E3E9F1}',
            '.sc-body::-webkit-scrollbar{width:10px}',
            '.sc-body::-webkit-scrollbar-track{background:#E3E9F1;border-radius:8px}',
            '.sc-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #E3E9F1;background-clip:padding-box}',
            '.sc-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.sc-lab{margin:0 0 7px;font-size:10px;font-weight:800;letter-spacing:1.1px;color:#5B6B80;text-transform:uppercase}',
            '.sc-measure{display:flex;gap:8px;align-items:stretch;margin-bottom:6px}',
            '.sc-step{flex:0 0 auto;width:52px;border:1.5px solid #DCE4EE;border-radius:13px;background:#fff;color:#0B1F3A;font-size:22px;font-weight:800;cursor:pointer;line-height:1}',
            '.sc-step:active{background:#FFF7E6;border-color:#D9B36C}',
            '.sc-input{flex:1;min-width:0;height:64px;text-align:center;border:2px solid #DCE4EE;border-radius:13px;background:#fff;color:#0B1F3A;font:inherit;font-size:30px;font-weight:900;font-variant-numeric:tabular-nums}',
            '.sc-input:focus{outline:0;border-color:#D9B36C;box-shadow:0 0 0 3px rgba(217,179,108,.24)}',
            '.sc-unit{flex:0 0 auto;display:flex;flex-direction:column;justify-content:center;padding:0 12px;border-radius:13px;background:#0B1F3A;color:#D9B36C;font-size:11.5px;font-weight:800;text-align:center;line-height:1.3}',
            '.sc-seg{display:flex;gap:5px;flex-wrap:wrap;background:#E3E9F1;border-radius:12px;padding:4px;margin-bottom:6px}',
            '.sc-seg button{flex:1 1 auto;min-height:42px;min-width:52px;border:0;border-radius:9px;background:transparent;color:#5B6B80;font:inherit;font-size:13px;font-weight:800;cursor:pointer}',
            '.sc-seg button.on{background:#0B1F3A;color:#fff;box-shadow:0 2px 8px rgba(11,31,58,.24)}',
            '.sc-seg.small button{min-height:38px;font-size:12px}',
            '.sc-gauge{position:relative;height:34px;border-radius:11px;overflow:hidden;margin:12px 0 4px;border:1px solid #DCE4EE}',
            '.sc-gauge-fill{position:absolute;inset:0}',
            '.sc-gauge.speed .sc-gauge-fill{background:linear-gradient(90deg,#16A34A 0%,#16A34A 22%,#D97706 22%,#D97706 36%,#EA580C 36%,#EA580C 60%,#DC2626 60%,#DC2626 100%)}',
            '.sc-gauge.alcohol .sc-gauge-fill{background:linear-gradient(90deg,#16A34A 0%,#16A34A 25%,#D97706 25%,#D97706 40%,#EA580C 40%,#EA580C 55%,#DC2626 55%,#DC2626 100%)}',
            '.sc-gauge-mark{position:absolute;top:-3px;bottom:-3px;width:4px;background:#0B1F3A;border-radius:3px;box-shadow:0 0 0 2px #fff,0 2px 8px rgba(0,0,0,.4);transition:left .18s cubic-bezier(.4,0,.2,1)}',
            '.sc-gauge-scale{display:flex;justify-content:space-between;font-size:9.5px;font-weight:700;color:#5B6B80;margin-bottom:10px}',
            '.sc-out{margin-top:12px;background:#fff;border:1px solid #DCE4EE;border-top:4px solid #D9B36C;border-radius:16px;padding:16px;box-shadow:0 4px 18px rgba(11,31,58,.08)}',
            '.sc-out.tone-e2{border-top-color:#D97706}',
            '.sc-out.tone-e2b{border-top-color:#D97706}',
            '.sc-out.tone-e3{border-top-color:#EA580C}',
            '.sc-out.tone-e4{border-top-color:#DC2626}',
            '.sc-out.tone-e4x{border-top-color:#7F1D1D;background:linear-gradient(170deg,#FFF3F3,#fff 42%)}',
            '.sc-out.clean{border-top-color:#16A34A;background:linear-gradient(170deg,#F0FDF4,#fff 42%)}',
            '.sc-badge{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.9px;padding:4px 9px;border-radius:7px;background:#0B1F3A;color:#D9B36C}',
            '.sc-out.tone-e4x .sc-badge{background:#7F1D1D;color:#fff}',
            '.sc-out.clean .sc-badge{background:#16A34A;color:#fff}',
            '.sc-big{font-size:calc(27px * var(--sc-scale,1));font-weight:900;line-height:1.14;color:#0B1F3A;margin:10px 0 4px}',
            '.sc-out.clean .sc-big{color:#15803D}',
            '.sc-fine{font-size:36px;font-weight:900;line-height:1;color:#DC2626;font-variant-numeric:tabular-nums;margin:6px 0 2px}',
            '.sc-out.clean .sc-fine{color:#15803D;font-size:26px}',
            '.sc-dur{font-size:17px;font-weight:800;color:#0B1F3A;margin-bottom:10px}',
            '.sc-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}',
            '.sc-cell{background:#F1F4F9;border:1px solid #DCE4EE;border-radius:10px;padding:9px 10px}',
            '.sc-cell span{display:block;font-size:9.5px;font-weight:800;letter-spacing:.7px;color:#5B6B80;text-transform:uppercase;margin-bottom:3px}',
            '.sc-cell b{display:block;font-size:calc(13px * var(--sc-scale,1));font-weight:800;color:#0B1F3A;line-height:1.3}',
            '.sc-crim{display:inline-block;margin-top:8px;font-size:10.5px;font-weight:800;letter-spacing:.8px;padding:5px 10px;border-radius:7px;background:#7F1D1D;color:#fff}',
            '.sc-note{font-size:calc(12px * var(--sc-scale,1));line-height:1.55;color:#334155;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px;margin-top:10px}',
            '.sc-note b{color:#92400E}',
            '.sc-rec{font-size:11.5px;color:#5B6B80;line-height:1.5;margin-top:10px;border-left:3px solid #D9B36C;padding-left:9px}',
            '.sc-hint{font-size:11px;color:#5B6B80;line-height:1.5;margin:10px 2px 0}',
            '.sc-foot{display:flex;gap:9px;padding:12px;background:#fff;border-top:1px solid #DCE4EE}',
            '.sc-foot button{flex:1;min-height:50px;border:0;border-radius:13px;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}',
            '.sc-add{background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A}',
            '.sc-view{background:#EEF3F9;color:#0B1F3A;border:1.5px solid #DCE4EE!important}',
            '.sc-foot button:disabled{opacity:.4;cursor:not-allowed}',
            '.sc-foot button:active{transform:scale(.98)}'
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
        ov.id = 'scOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Υπολογιστής ταχύτητας και αλκοόλ');
        ov.innerHTML =
            '<div class="sc-card">' +
            '<div class="sc-head"><div><h2>Υπολογιστής μέτρησης</h2><small>ΤΑΧΥΤΗΤΑ · ΑΛΚΟΟΛ</small></div>' +
            '<button type="button" class="sc-x" data-sc-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="sc-tabs">' +
            '<button type="button" data-sc-tab="speed">Ταχύτητα</button>' +
            '<button type="button" data-sc-tab="alcohol">Αλκοόλ</button>' +
            '</div>' +
            '<div class="sc-tools">' +
            '<button type="button" class="sc-tool" data-sc-pro></button>' +
            '<button type="button" class="sc-tool" data-sc-rec></button>' +
            '<button type="button" class="sc-tool" data-sc-smaller>A−</button>' +
            '<button type="button" class="sc-tool" data-sc-bigger>A+</button>' +
            '<button type="button" class="sc-tool" data-sc-limit-custom>Άλλο όριο</button>' +
            '<button type="button" class="sc-tool warn" data-sc-reset>Επαναφορά</button>' +
            '</div>' +
            '<div class="sc-body" data-sc-body></div>' +
            '<div class="sc-foot">' +
            '<button type="button" class="sc-view" data-sc-view>Προβολή κάρτας</button>' +
            '<button type="button" class="sc-add" data-sc-add>Επιλογή για PDF</button>' +
            '</div></div>';
        document.body.appendChild(ov);

        els = {
            ov: ov,
            body: ov.querySelector('[data-sc-body]'),
            add: ov.querySelector('[data-sc-add]'),
            view: ov.querySelector('[data-sc-view]'),
            pro: ov.querySelector('[data-sc-pro]'),
            rec: ov.querySelector('[data-sc-rec]')
        };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-sc-close]')) { closeSanctionCalc(); return; }
            const tab = hit('[data-sc-tab]');
            if (tab) { st.tab = tab.getAttribute('data-sc-tab'); render(); return; }
            const lim = hit('[data-sc-limit]');
            if (lim) { st.limit = parseInt(lim.getAttribute('data-sc-limit'), 10); st.customLimit = null; render(); return; }
            const un = hit('[data-sc-unit]');
            if (un) { st.unit = un.getAttribute('data-sc-unit'); render(); return; }
            const tm = hit('[data-sc-times]');
            if (tm) { st.times = parseInt(tm.getAttribute('data-sc-times'), 10); render(); return; }
            const stp = hit('[data-sc-step]');
            if (stp) { bump(parseFloat(stp.getAttribute('data-sc-step'))); return; }
            if (hit('[data-sc-pro]')) { st.pro = !st.pro; render(); return; }
            if (hit('[data-sc-rec]')) { st.recidive = !st.recidive; render(); return; }
            if (hit('[data-sc-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-sc-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-sc-limit-custom]')) { askCustomLimit(); return; }
            if (hit('[data-sc-reset]')) {
                st.measured = 70; st.limit = 50; st.customLimit = null;
                st.alcohol = 0.60; st.unit = 'breath'; st.pro = false;
                st.recidive = false; st.times = 2;
                render(); return;
            }
            if (hit('[data-sc-add]')) { addToPdf(); return; }
            if (hit('[data-sc-view]')) { viewCard(); return; }
        });

        ov.addEventListener('input', function (e) {
            const t = e.target;
            if (t.matches('[data-sc-measured]')) { st.measured = num(t.value, 0); paint(); }
            else if (t.matches('[data-sc-alcohol]')) { st.alcohol = num(t.value, 0); paint(); }
        });
        ov.addEventListener('change', function (e) {
            if (e.target.matches('[data-sc-measured],[data-sc-alcohol]')) render();
        });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key === 'Escape') { closeSanctionCalc(); return; }
            if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
            if (e.key === 'ArrowUp') { e.preventDefault(); bump(st.tab === 'speed' ? 1 : 0.05); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); bump(st.tab === 'speed' ? -1 : -0.05); }
        });
    }

    function bump(delta) {
        if (st.tab === 'speed') {
            st.measured = Math.max(0, Math.round((st.measured + delta) * 10) / 10);
        } else {
            st.alcohol = Math.max(0, Math.round((st.alcohol + delta) * 100) / 100);
        }
        render();
    }

    function askCustomLimit() {
        const v = window.prompt('Όριο ταχύτητας σε χλμ/ω (π.χ. 40 από απόφαση δημοτικού συμβουλίου):', String(activeLimit()));
        if (v === null) return;
        const n = num(v, NaN);
        if (!isFinite(n) || n <= 0 || n > 200) {
            if (typeof showToast === 'function') showToast('Μη έγκυρο όριο. Δώσε τιμή από 1 έως 200.');
            return;
        }
        st.customLimit = Math.round(n);
        render();
    }

    // ------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------
    function gaugeSpeed(r) {
        const span = 80;
        const pos = Math.max(0, Math.min(100, (Math.max(0, r.excess) / span) * 100));
        return '<div class="sc-gauge speed"><div class="sc-gauge-fill"></div>' +
            '<div class="sc-gauge-mark" style="left:calc(' + pos + '% - 2px)"></div></div>' +
            '<div class="sc-gauge-scale"><span>0</span><span>20</span><span>30</span><span>50</span><span>80+ υπέρβαση</span></div>';
    }

    function gaugeAlcohol(r) {
        const span = 2.0;
        const pos = Math.max(0, Math.min(100, (r.gl / span) * 100));
        return '<div class="sc-gauge alcohol"><div class="sc-gauge-fill"></div>' +
            '<div class="sc-gauge-mark" style="left:calc(' + pos + '% - 2px)"></div></div>' +
            '<div class="sc-gauge-scale"><span>0</span><span>0,50</span><span>0,80</span><span>1,10</span><span>2,00 g/l</span></div>';
    }

    function outputHtml(r) {
        if (r.clean) {
            const detail = r.kind === 'speed'
                ? 'Μετρημένη ' + dec(r.measured, 0) + ' χλμ/ω με όριο ' + r.lim + ' χλμ/ω.'
                : 'Ισοδύναμο αίματος ' + dec(r.gl, 2) + ' g/l — κάτω από το όριο των ' + dec(r.floor, 2) + ' g/l.';
            return '<div class="sc-out clean">' +
                '<span class="sc-badge">ΕΝΤΟΣ ΟΡΙΟΥ</span>' +
                '<div class="sc-big">Δεν στοιχειοθετείται παράβαση</div>' +
                '<div class="sc-fine">0€</div>' +
                '<div class="sc-rec">' + esc(detail) + ' Έλεγξε την ορθότητα της μέτρησης και τη σήμανση του ορίου πριν αποφανθείς.</div>' +
                '</div>';
        }

        const b = r.band;
        const rec = r.rec;
        const halfApplied = rec && typeof isHalfApplied === 'function' && isHalfApplied(rec);
        const shownFine = rec
            ? (typeof effectiveFine === 'function' ? effectiveFine(rec) : rec.fine)
            : b.fine;
        const fineText = typeof shownFine === 'number' ? money(shownFine) : String(shownFine);

        const durText = rec ? (rec.suspend && rec.suspend !== '-' ? rec.suspend : 'Καμία αφαίρεση') : b.dur;

        return '<div class="sc-out tone-' + b.tone + '">' +
            '<span class="sc-badge">' + esc(b.label.toUpperCase()) + '</span>' +
            '<div class="sc-big">' + (r.kind === 'speed'
                ? (b.id === 67 ? 'Οδήγηση άνω των 200 χλμ/ω' : 'Υπέρβαση ' + dec(r.excess, 0) + ' χλμ/ω')
                : 'Αλκοόλ ' + dec(r.gl, 2) + ' g/l αίματος') + '</div>' +
            '<div class="sc-fine">' + esc(fineText) + '</div>' +
            '<div class="sc-dur">' + esc(durText) + '</div>' +
            '<div class="sc-grid">' +
            '<div class="sc-cell"><span>Διάταξη</span><b>' + esc(rec ? rec.article : b.article) + '</b></div>' +
            '<div class="sc-cell"><span>Εγγραφή</span><b>' + (rec ? 'id ' + rec.id : 'εκτός καταλόγου') + '</b></div>' +
            (r.kind === 'speed'
                ? '<div class="sc-cell"><span>Όριο</span><b>' + r.lim + ' χλμ/ω</b></div>' +
                  '<div class="sc-cell"><span>Μετρημένη</span><b>' + dec(r.measured, 0) + ' χλμ/ω</b></div>'
                : '<div class="sc-cell"><span>Εκπνεόμενου</span><b>' + dec(r.breath, 2) + ' mg/l</b></div>' +
                  '<div class="sc-cell"><span>Όριο εφαρμογής</span><b>' + dec(r.floor, 2) + ' g/l' + (st.pro ? ' (επαγγελματικό)' : '') + '</b></div>') +
            '</div>' +
            ((b.criminal || (rec && rec.criminal)) ? '<span class="sc-crim">ΠΛΗΜΜΕΛΗΜΑ</span>' : '') +
            (halfApplied ? '<div class="sc-note"><b>Ήμισυ:</b> εφαρμόστηκε το ήμισυ του προστίμου για μοτοποδήλατο/μοτοσικλέτα κατά το 38§11.</div>' : '') +
            (r.recNote ? '<div class="sc-note"><b>Υποτροπή:</b> ' + esc(r.recNote) + '</div>' : '') +
            (rec
                ? '<div class="sc-rec"><strong>' + esc(rec.name) + '</strong></div>'
                : '<div class="sc-rec">Δεν υπάρχει έτοιμη εγγραφή για αυτή την περίπτωση — η κύρωση καταγράφεται χειρόγραφα.</div>') +
            '</div>';
    }

    function render() {
        build();
        els.ov.style.setProperty('--sc-scale', st.scale);
        els.ov.querySelectorAll('[data-sc-tab]').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-sc-tab') === st.tab);
        });
        els.pro.textContent = st.pro ? 'Επαγγελματικό: ON' : 'Επαγγελματικό: OFF';
        els.pro.classList.toggle('on', st.pro);
        els.rec.textContent = st.recidive ? 'Υποτροπή: ON' : 'Υποτροπή: OFF';
        els.rec.classList.toggle('warn', st.recidive);

        const r = current();
        let html = '';

        if (st.tab === 'speed') {
            html +=
                '<p class="sc-lab">Μετρημένη ταχύτητα</p>' +
                '<div class="sc-measure">' +
                '<button type="button" class="sc-step" data-sc-step="-1" aria-label="Μείωση">−</button>' +
                '<input class="sc-input" data-sc-measured inputmode="decimal" value="' + esc(dec(st.measured, 0)) + '" aria-label="Μετρημένη ταχύτητα">' +
                '<button type="button" class="sc-step" data-sc-step="1" aria-label="Αύξηση">+</button>' +
                '<span class="sc-unit">χλμ<br>/ω</span>' +
                '</div>' +
                '<p class="sc-lab" style="margin-top:12px">Όριο στην οδό</p>' +
                '<div class="sc-seg">' + LIMITS.map(function (l) {
                    const on = st.customLimit == null && st.limit === l;
                    return '<button type="button" class="' + (on ? 'on' : '') + '" data-sc-limit="' + l + '">' + l + '</button>';
                }).join('') +
                (st.customLimit != null ? '<button type="button" class="on" data-sc-limit-custom>' + st.customLimit + '</button>' : '') +
                '</div>' +
                gaugeSpeed(r);
        } else {
            html +=
                '<p class="sc-lab">Τιμή αλκοτέστ</p>' +
                '<div class="sc-measure">' +
                '<button type="button" class="sc-step" data-sc-step="-0.05" aria-label="Μείωση">−</button>' +
                '<input class="sc-input" data-sc-alcohol inputmode="decimal" value="' + esc(dec(st.alcohol, 2)) + '" aria-label="Τιμή αλκοτέστ">' +
                '<button type="button" class="sc-step" data-sc-step="0.05" aria-label="Αύξηση">+</button>' +
                '<span class="sc-unit">' + (st.unit === 'breath' ? 'mg/l<br>εκπν.' : 'g/l<br>αίμα') + '</span>' +
                '</div>' +
                '<p class="sc-lab" style="margin-top:12px">Μονάδα μέτρησης</p>' +
                '<div class="sc-seg small">' +
                '<button type="button" class="' + (st.unit === 'breath' ? 'on' : '') + '" data-sc-unit="breath">mg/l εκπνεόμενου</button>' +
                '<button type="button" class="' + (st.unit === 'blood' ? 'on' : '') + '" data-sc-unit="blood">g/l αίματος</button>' +
                '</div>' +
                gaugeAlcohol(r);
        }

        if (st.recidive) {
            html += '<p class="sc-lab" style="margin-top:12px">Φορά διάπραξης εντός 5ετίας</p>' +
                '<div class="sc-seg small">' +
                [2, 3, 4].map(function (n) {
                    const lbl = n === 2 ? '2η διάπραξη' : (n === 3 ? '3η διάπραξη' : '4η και άνω');
                    return '<button type="button" class="' + (st.times === n ? 'on' : '') + '" data-sc-times="' + n + '">' + lbl + '</button>';
                }).join('') + '</div>';
        }

        html += outputHtml(r);
        html += '<p class="sc-hint">' + (st.tab === 'speed'
            ? 'Η κατηγορία κρίνεται από την υπέρβαση του ισχύοντος ορίου, ανεξάρτητα από το αν αυτό είναι 30 ή 50 χλμ/ω. Τυχόν τεχνική ανοχή οργάνου εφαρμόζεται κατά τη διαδικασία της υπηρεσίας — η τιμή που δίνεις εδώ θεωρείται η τελική. Άνω των 200 χλμ/ω εφαρμόζεται το 24§9δ ανεξάρτητα από το όριο.'
            : 'Η ισοδυναμία αίματος υπολογίζεται ως διπλάσια της τιμής εκπνεόμενου (0,25 mg/l ↔ 0,50 g/l). Για επαγγελματικά οχήματα το κατώφλι κατεβαίνει στα 0,20 g/l. Η άρνηση αλκοολομέτρησης τεκμαίρεται ως άνω του 1,10 g/l (id 114).') + '</p>';

        els.body.innerHTML = html;
        paint();
    }

    function paint() {
        if (!els) return;
        const r = current();
        const holder = els.body.querySelector('.sc-out');
        if (holder) holder.outerHTML = outputHtml(r);
        const mark = els.body.querySelector('.sc-gauge-mark');
        if (mark) {
            const pos = r.kind === 'speed'
                ? Math.max(0, Math.min(100, (Math.max(0, r.excess) / 80) * 100))
                : Math.max(0, Math.min(100, (r.gl / 2.0) * 100));
            mark.style.left = 'calc(' + pos + '% - 2px)';
        }
        const has = !!r.rec;
        els.add.disabled = !has;
        els.view.disabled = !has;
        els.add.textContent = has ? 'Επιλογή για PDF (id ' + r.rec.id + ')' : 'Χωρίς εγγραφή στον κατάλογο';
    }

    // ------------------------------------------------------------
    // ΕΝΕΡΓΕΙΕΣ
    // ------------------------------------------------------------
    function addToPdf() {
        const r = current();
        if (!r.rec) return;
        try {
            if (typeof selectedIds !== 'undefined' && selectedIds && typeof selectedIds.add === 'function') selectedIds.add(r.rec.id);
            if (typeof expandedCards !== 'undefined') expandedCards[r.rec.id] = true;
            if (typeof updateSelectionUI === 'function') updateSelectionUI();
            if (typeof render === 'function') render();
        } catch (err) { console.warn('sanction-calc add:', err); }
        closeSanctionCalc();
        if (typeof showToast === 'function') showToast('Προστέθηκε στη βεβαίωση: ' + r.rec.name);
        setTimeout(function () {
            if (typeof focusViolation === 'function') focusViolation(r.rec.id);
        }, 220);
    }

    function viewCard() {
        const r = current();
        if (!r.rec) return;
        try { if (typeof expandedCards !== 'undefined') expandedCards[r.rec.id] = true; } catch (err) {}
        closeSanctionCalc();
        setTimeout(function () {
            if (typeof focusViolation === 'function') focusViolation(r.rec.id);
        }, 200);
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openSanctionCalc(tab) {
        build();
        if (tab === 'speed' || tab === 'alcohol') st.tab = tab;
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
    }

    function closeSanctionCalc() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
    }

    // ------------------------------------------------------------
    // ΚΟΥΜΠΙ ΣΤΟ ΜΕΝΟΥ + QUICK ACTION
    // ------------------------------------------------------------
    function mountRow() {
        if (document.getElementById('scMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'scMenuBtn';
        btn.setAttribute('onclick', 'openSanctionCalc()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M12 20a8 8 0 1 0-8-8"/><path d="M12 12l4-4"/><circle cx="12" cy="12" r="1.6"/><path d="M4 20h16"/></svg>' +
            '<span>Υπολογιστής ταχύτητας / αλκοόλ</span>';
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows.length; i++) {
            if (/Υπολογιστής υποτροπής|Ειδοποιήσεις|Οδηγός χρήσης/.test(rows[i].textContent || '')) {
                sheet.insertBefore(btn, rows[i]);
                placed = true;
                break;
            }
        }
        if (!placed) sheet.appendChild(btn);
    }

    function init() {
        mountRow();
        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            const key = q === 'calc' || q === 'speed' || q === 'alcohol' ? q : (h === 'calc' || h === 'speed' || h === 'alcohol' ? h : null);
            if (key) {
                u.searchParams.delete('quick');
                u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(function () { openSanctionCalc(key === 'alcohol' ? 'alcohol' : 'speed'); }, 500);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 260);

    window.openSanctionCalc = openSanctionCalc;
    window.closeSanctionCalc = closeSanctionCalc;
})();