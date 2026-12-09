// ============================================================
// layout.js — Διάταξη δρόμου (v4)
// Κάρτα χωρίς «Λεπτομέρειες» και χωρίς αντιγραφή.
// Όχημα / ΟΤΑ / Σημείο: τρία μικρά κουμπιά με dropdown, δίπλα-δίπλα.
// Έξοδος: PDF στο τέλος. Συνεργάζεται με το υπάρχον styles.css.
// ============================================================

(function () {
    'use strict';

    const VEH = {
        car:   { short: 'ΙΧ',      full: 'Επιβατικό Ι.Χ.' },
        moto:  { short: 'Μοτο',    full: 'Μοτοσικλέτα / Μοτοποδήλατο' },
        truck: { short: 'Φορτηγό', full: 'Φορτηγό' },
        epho:  { short: 'ΕΠΗΟ',    full: 'ΕΠΗΟ' }
    };
    const DESC_KEY = 'kok_show_desc';

    let els = null, built = false, openPop = null;
    let showDesc = false;
    try { showDesc = localStorage.getItem(DESC_KEY) === '1'; } catch (e) {}

    // ------------------------------------------------------------
    // HELPERS
    // ------------------------------------------------------------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function money(n) {
        if (typeof n !== 'number') return String(n == null ? '' : n);
        return (Math.round(n * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
    }
    function setHtml(el, h) { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } }
    function setTxt(el, t) { if (el && el.__t !== t) { el.__t = t; el.textContent = t; } }
    function toast(m) { if (typeof window.showToast === 'function') window.showToast(m); }

    function vehicle() {
        try { if (typeof currentVehicle !== 'undefined' && VEH[currentVehicle]) return currentVehicle; } catch (e) {}
        try { const v = localStorage.getItem('kok_vehicle'); if (VEH[v]) return v; } catch (e) {}
        return 'car';
    }
    function ota() {
        try { if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) return selectedOta; } catch (e) {}
        try { const o = JSON.parse(localStorage.getItem('kok_selected_ota') || 'null'); if (o && o.code) return o; } catch (e) {}
        return null;
    }
    function address() {
        try { return (localStorage.getItem('kok_last_address') || '').trim(); } catch (e) { return ''; }
    }
    function otaList() {
        try { if (typeof window.otaList !== 'undefined' && Array.isArray(window.otaList)) return window.otaList; } catch (e) {}
        try { if (typeof otaList !== 'undefined' && Array.isArray(otaList)) return otaList; } catch (e) {}
        return [];
    }

    function sanctions(text) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(text);
        const out = { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false };
        if (!text || text === '-') return out;
        if (/δια\s*βίου/i.test(text)) out.lifeLicense = true;
        String(text).split('+').forEach(function (seg) {
            seg = seg.trim();
            if (!seg || /απαγόρευση\s+εισόδου/i.test(seg)) return;
            const isDoc = /στοιχ/i.test(seg), isImm = /ακινητοπ/i.test(seg);
            const m = seg.match(/(\d+)(?:\s*[-–]\s*(\d+))?\s*([^\s\d.,;()]+)/);
            if (!m) return;
            const n = parseInt(m[2] || m[1], 10), u = m[3].toLowerCase();
            let d = 0;
            if (u.indexOf('ημερ') === 0 || u.indexOf('ημ') === 0) d = n;
            else if (u.indexOf('μήν') === 0 || u.indexOf('μην') === 0) d = n * 30;
            else if (u.indexOf('έτ') === 0 || u.indexOf('ετ') === 0 || u.indexOf('χρόν') === 0 || u.indexOf('χρον') === 0) d = n * 365;
            else return;
            if (isImm) out.immobilizationDays += d;
            else if (isDoc) out.documentDays += d;
            else out.licenseDays += d;
        });
        return out;
    }
    function halfOn(v) {
        if (typeof window.isHalfApplied === 'function') return window.isHalfApplied(v);
        return vehicle() === 'moto' && v && v.half === true && typeof v.fine === 'number';
    }
    function fineOf(v) {
        if (typeof window.effectiveFine === 'function') return window.effectiveFine(v);
        if (!v || typeof v.fine !== 'number') return v ? v.fine : 0;
        return halfOn(v) ? v.fine / 2 : v.fine;
    }
    function labelOf(v) {
        if (typeof window.getSeverityLabel === 'function') { try { return window.getSeverityLabel(v); } catch (e) {} }
        return '';
    }
    function stripSigns(t) {
        if (typeof window.stripSignCodesForDisplay === 'function') { try { return window.stripSignCodesForDisplay(t); } catch (e) {} }
        return t;
    }
    function selection() {
        try {
            if (typeof data === 'undefined' || !Array.isArray(data)) return [];
            if (typeof selectedIds === 'undefined' || !selectedIds) return [];
            return data.filter(function (v) { return selectedIds.has(v.id); });
        } catch (e) { return []; }
    }
    function totalFine(sel) {
        if (typeof window.calculateTotalFine === 'function') return window.calculateTotalFine(sel);
        const nums = sel.filter(function (v) { return typeof v.fine === 'number'; }).map(fineOf);
        if (!nums.length) return 0;
        const mx = Math.max.apply(null, nums);
        let t = 0, used = false;
        nums.forEach(function (f) { if (!used && f === mx) { t += f; used = true; } else t += f / 2; });
        return t;
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('klStyles')) return;
        const s = document.createElement('style');
        s.id = 'klStyles';
        s.textContent = [
            'body.kl-on .emergency-bar{display:none!important}',
            'body.kl-on #lpWrap{display:none!important}',
            'body.kl-on #kokVehicleBar{display:none!important}',
            'body.kl-on .ota-section-toggle{display:none!important}',
            'body.kl-on .ota-section:not(.open) ~ .ota-card{display:none!important}',

            '.kl-bar{margin:8px 12px 0;padding:8px;background:linear-gradient(118deg,#0B1F3A,#173257 62%,#2A2145);border:1px solid rgba(217,179,108,.42);border-radius:14px;box-shadow:0 3px 14px rgba(11,31,58,.22);max-width:776px}',
            '@media(min-width:800px){.kl-bar{margin-left:auto;margin-right:auto}}',
            '.kl-row{display:flex;align-items:center;gap:5px}',
            '.kl-chip{display:inline-flex;align-items:center;gap:5px;height:36px;padding:0 10px;border-radius:10px;border:1.5px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#DCE7F5;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;touch-action:manipulation;min-width:0}',
            '.kl-chip:active{transform:scale(.96)}',
            '.kl-chip.veh{flex:0 0 auto;border-color:rgba(217,179,108,.6);background:rgba(217,179,108,.18);color:#F0D9A8}',
            '.kl-chip.ota{flex:0 0 auto}',
            '.kl-chip.addr{flex:1 1 auto;overflow:hidden}',
            '.kl-chip .tx{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
            '.kl-chip.empty{border-color:rgba(251,191,36,.55);background:rgba(217,119,6,.18);color:#FCD34D}',
            '.kl-chip svg{width:14px;height:14px;flex:0 0 auto;opacity:.85}',
            '.kl-chip .car{font-size:9px;opacity:.7}',

            '.kl-sos{display:flex;gap:5px;margin-top:7px}',
            '.kl-call{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:52px;border-radius:12px;text-decoration:none;touch-action:manipulation;border:2px solid transparent;cursor:pointer;font:inherit;padding:0 2px}',
            '.kl-call b{font-size:21px;font-weight:900;line-height:1;letter-spacing:.4px}',
            '.kl-call span{font-size:8.5px;font-weight:800;letter-spacing:.6px;line-height:1;opacity:.94}',
            '.kl-call:active{transform:scale(.96)}',
            '.kl-call.c166{background:#DC2626;color:#fff;border-color:rgba(255,255,255,.34)}',
            '.kl-call.c112{background:#fff;color:#B91C1C;border-color:#DC2626}',
            '.kl-call.c199{background:#D97706;color:#fff;border-color:rgba(255,255,255,.34)}',
            '.kl-call.aid{background:#1E5AA8;color:#fff;border-color:rgba(255,255,255,.34)}',
            '.kl-call.aid b{font-size:19px}',

            '.kl-pop{position:absolute;z-index:9990;background:var(--bg2,#fff);border:1.5px solid var(--gold,#D9B36C);border-radius:14px;box-shadow:0 14px 38px rgba(11,31,58,.36);display:none;overflow:hidden;width:min(320px,calc(100vw - 24px))}',
            '.kl-pop.on{display:block}',
            '.kl-pop-h{padding:9px 12px;background:linear-gradient(110deg,#0B1F3A,#173257);color:#D9B36C;font-size:10px;font-weight:800;letter-spacing:1px;text-transform:uppercase}',
            '.kl-pop-b{padding:6px;max-height:min(340px,50vh);overflow-y:auto;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(0,0,0,.06)}',
            '.kl-pop-b::-webkit-scrollbar{width:9px}',
            '.kl-pop-b::-webkit-scrollbar-track{background:rgba(0,0,0,.05);border-radius:7px}',
            '.kl-pop-b::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:7px;border:2px solid transparent;background-clip:padding-box}',
            '.kl-opt{display:block;width:100%;min-height:46px;padding:8px 12px;border:0;border-radius:9px;background:transparent;color:var(--text,#0B1F3A);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;text-align:left;touch-action:manipulation}',
            '.kl-opt:hover{background:var(--surface2,rgba(0,0,0,.05))}',
            '.kl-opt.on{background:#0B1F3A;color:#fff}',
            '.kl-opt small{display:block;font-size:11px;font-weight:600;color:var(--muted,#64748B);margin-top:2px}',
            '.kl-opt.on small{color:#B9CBE2}',
            '.kl-opt.go{background:linear-gradient(135deg,#1E5AA8,#123F7A);color:#fff;display:flex;align-items:center;gap:8px;justify-content:center}',
            '.kl-opt.go svg{width:16px;height:16px}',
            '.kl-in{width:100%;height:44px;padding:0 12px;border-radius:10px;border:1.5px solid var(--border,rgba(0,0,0,.12));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0B1F3A);font:inherit;font-size:14px;margin-bottom:6px}',
            '.kl-in:focus{outline:0;border-color:var(--gold,#D9B36C)}',
            '.kl-note{padding:8px 12px;font-size:11.5px;line-height:1.45;color:var(--muted,#64748B)}',
            '.kl-note.err{color:#B91C1C}',
            '.kl-note.ok{color:#15803D}',

            '.kl-desc-t{flex:0 0 auto;height:32px;padding:0 11px;border-radius:9px;border:1px solid var(--border,rgba(0,0,0,.1));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#475569);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.kl-desc-t.on{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',

            'body.kl-on .violation-card{padding:0}',
            'body.kl-on .card-top,body.kl-on .card-expand-toggle,body.kl-on .card-expanded-content{display:none!important}',
            '.kl-c{padding:11px 13px 10px}',
            '.kl-r1{display:flex;align-items:flex-start;gap:10px}',
            '.kl-t{flex:1;min-width:0;font-size:14.5px;font-weight:700;line-height:1.3;color:var(--text,#0F172A);letter-spacing:-.01em}',
            '.kl-f{flex:0 0 auto;text-align:right;font-size:24px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:-.02em}',
            '.kl-f s{display:block;font-size:12px;font-weight:600;color:var(--muted,#94A3B8);margin-top:3px}',
            '.kl-meta{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;margin-top:6px;font-size:11.5px}',
            '.kl-a{font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;color:var(--blue,#1E5AA8)}',
            'body.dark .kl-a{color:#9FB6D4}',
            '.kl-sep{color:var(--muted,#94A3B8)}',
            '.kl-sev{font-weight:800;color:var(--text2,#475569)}',
            '.kl-pts{font-weight:800;color:var(--purple,#A855F7)}',
            '.kl-r3{margin-top:5px;font-size:12.5px;font-weight:600;line-height:1.4;color:var(--text2,#42536B)}',
            '.kl-r3 .none{color:#15803D}',
            'body.dark .kl-r3 .none{color:#4ADE80}',
            '.kl-r3 .life{color:var(--red,#DC2626);font-weight:800}',
            '.kl-flags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}',
            '.kl-crim{font-size:9px;font-weight:900;letter-spacing:.6px;padding:3px 7px;border-radius:5px;background:#7F1D1D;color:#fff}',
            '.kl-half{font-size:9px;font-weight:800;letter-spacing:.4px;padding:3px 7px;border-radius:5px;background:#16A34A;color:#fff}',
            '.kl-off{font-size:9.5px;font-weight:800;padding:3px 7px;border-radius:5px;background:rgba(249,115,22,.16);color:#9A3412;border:1px solid rgba(249,115,22,.4)}',
            'body.dark .kl-off{color:#FDBA74}',
            '.kl-desc{margin-top:7px;font-size:11.5px;line-height:1.5;color:var(--text2,#475569)}',
            '.kl-foot{display:flex;align-items:center;gap:6px;margin-top:9px}',
            '.kl-foot .sp{flex:1}',
            '.kl-sq{flex:0 0 auto;width:42px;height:42px;border-radius:11px;border:1.5px solid var(--border,rgba(0,0,0,.08));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#42536B);font-size:17px;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0;touch-action:manipulation}',
            '.kl-sq:active{transform:scale(.94)}',
            '.kl-sq.on{background:#FFF3D6;border-color:var(--gold,#D9B36C);color:#B8860B}',
            '.kl-sq.sel{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            'body.kl-on .sign-icons-row{margin-top:8px}',

            '.kl-tot{flex:1 1 100%;display:flex;align-items:center;gap:10px;padding:0 0 6px}',
            '.kl-tot .amt{font-size:22px;font-weight:900;color:var(--red,#DC2626);line-height:1;font-variant-numeric:tabular-nums}',
            '.kl-tot .lbl{display:block;font-size:9px;font-weight:800;letter-spacing:.7px;color:var(--muted,#5B6B80);text-transform:uppercase;margin-bottom:3px}',
            '.kl-tot .meta{font-size:11px;font-weight:600;color:var(--text2,#5B6B80);line-height:1.35}',
            'body.kl-on .selection-footer .actions .pdf-btn{background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A;font-weight:800;padding:9px 18px}',
            '@media(max-width:380px){.kl-call b{font-size:19px}.kl-call.aid b{font-size:17px}.kl-f{font-size:21px}.kl-bar{margin:8px 8px 0}.kl-chip{font-size:11.5px;padding:0 8px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ------------------------------------------------------------
    // POPOVER
    // ------------------------------------------------------------
    const SVG_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>';
    const SVG_BANK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/></svg>';
    const SVG_TARGET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

    function closePop() {
        if (els && els.pop) els.pop.classList.remove('on');
        openPop = null;
    }

    function placePop(anchor) {
        const r = anchor.getBoundingClientRect();
        const p = els.pop;
        p.style.top = (r.bottom + window.scrollY + 6) + 'px';
        const w = p.offsetWidth || 300;
        let left = r.left;
        if (left + w > window.innerWidth - 10) left = Math.max(10, window.innerWidth - w - 10);
        p.style.left = left + 'px';
    }

    function showPop(kind, anchor) {
        if (openPop === kind) { closePop(); return; }
        openPop = kind;
        const p = els.pop;
        if (kind === 'veh') {
            p.innerHTML = '<div class="kl-pop-h">Τύπος οχήματος</div><div class="kl-pop-b">' +
                Object.keys(VEH).map(function (k) {
                    return '<button type="button" class="kl-opt' + (vehicle() === k ? ' on' : '') + '" data-veh="' + k + '">' + esc(VEH[k].full) +
                        (k === 'moto' ? '<small>Ήμισυ προστίμων στάθμευσης (38§11)</small>' : '') + '</button>';
                }).join('') + '</div>';
        } else if (kind === 'ota') {
            p.innerHTML = '<div class="kl-pop-h">Δήμος · κωδικός ΟΤΑ</div><div class="kl-pop-b">' +
                '<input class="kl-in" data-ota-q placeholder="Αναζήτηση δήμου…" autocomplete="off">' +
                '<div data-ota-list></div></div>';
            renderOtaOptions('');
        } else {
            p.innerHTML = '<div class="kl-pop-h">Σημείο ελέγχου</div><div class="kl-pop-b">' +
                '<button type="button" class="kl-opt go" data-geo>' + SVG_TARGET + ' Αυτόματος εντοπισμός</button>' +
                '<input class="kl-in" data-addr-in placeholder="Οδός και αριθμός…" value="' + esc(address()) + '" autocomplete="off" style="margin-top:6px">' +
                '<button type="button" class="kl-opt" data-addr-save style="text-align:center;background:var(--surface2,rgba(0,0,0,.05))">Αποθήκευση</button>' +
                '<div class="kl-note" data-geo-note>Ο εντοπισμός χρησιμοποιεί GPS και OpenStreetMap. Η διεύθυνση μένει μόνο στη συσκευή.</div>' +
                '</div>';
        }
        p.classList.add('on');
        placePop(anchor);
        if (kind === 'ota') { const i = p.querySelector('[data-ota-q]'); if (i) setTimeout(function () { i.focus(); }, 60); }
    }

    function renderOtaOptions(q) {
        const box = els.pop.querySelector('[data-ota-list]');
        if (!box) return;
        const list = otaList();
        if (!list.length) {
            box.innerHTML = '<div class="kl-note">Η λίστα δήμων δεν έχει φορτώσει ακόμη.</div>';
            return;
        }
        const nq = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const hits = list.filter(function (o) {
            if (!nq) return true;
            const hay = String((o.name || '') + ' ' + (o.code || '')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return hay.indexOf(nq) >= 0;
        }).slice(0, 40);
        if (!hits.length) { box.innerHTML = '<div class="kl-note">Δεν βρέθηκε δήμος.</div>'; return; }
        const cur = ota();
        box.innerHTML = hits.map(function (o) {
            return '<button type="button" class="kl-opt' + (cur && cur.code === o.code ? ' on' : '') + '" data-ota="' + esc(o.code) + '">' +
                esc(o.name) + '<small>Κωδικός ' + esc(o.code) + '</small></button>';
        }).join('');
    }

    function applyOta(code) {
        const o = otaList().find(function (x) { return String(x.code) === String(code); });
        if (!o) return;
        try { localStorage.setItem('kok_selected_ota', JSON.stringify(o)); } catch (e) {}
        try { if (typeof window.selectedOta !== 'undefined') window.selectedOta = o; } catch (e) {}
        try { if (typeof selectedOta !== 'undefined') selectedOta = o; } catch (e) {}
        const nm = document.getElementById('otaNameDisplay');
        const cd = document.getElementById('otaCodeDisplay');
        if (nm) nm.textContent = o.name;
        if (cd) cd.textContent = o.code;
        ['selectOta', 'chooseOta', 'onOtaSelect'].forEach(function (fn) {
            try { if (typeof window[fn] === 'function') window[fn](o); } catch (e) {}
        });
        closePop();
        paintBar();
        toast('Δήμος: ' + o.name + ' (' + o.code + ')');
    }

    function applyAddress(text) {
        const t = String(text || '').trim();
        try { localStorage.setItem('kok_last_address', t); } catch (e) {}
        const el = document.getElementById('addressText');
        if (el) {
            el.textContent = t || 'Δεν έχει εντοπιστεί διεύθυνση';
            el.className = t ? 'address-found' : 'address-placeholder';
        }
        closePop();
        paintBar();
        toast(t ? 'Σημείο: ' + t : 'Το σημείο καθαρίστηκε.');
    }

    function geoLocate() {
        const note = els.pop.querySelector('[data-geo-note]');
        const btn = els.pop.querySelector('[data-geo]');
        const say = function (msg, cls) { if (note) { note.textContent = msg; note.className = 'kl-note' + (cls ? ' ' + cls : ''); } };

        const existing = ['detectLocation', 'getLocationAndAddress', 'detectAddress', 'geoDetect']
            .find(function (fn) { return typeof window[fn] === 'function'; });
        if (existing) {
            try { window[existing](); say('Ο εντοπισμός ξεκίνησε από την υπάρχουσα υπηρεσία.', 'ok'); setTimeout(function () { closePop(); paintBar(); }, 1400); return; } catch (e) {}
        }
        if (!navigator.geolocation) { say('Η συσκευή δεν υποστηρίζει εντοπισμό.', 'err'); return; }
        if (btn) { btn.disabled = true; btn.style.opacity = '.6'; }
        say('Λήψη συντεταγμένων…');
        navigator.geolocation.getCurrentPosition(function (pos) {
            say('Αναζήτηση διεύθυνσης…');
            const lat = pos.coords.latitude, lon = pos.coords.longitude;
            fetch('https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat + '&lon=' + lon + '&zoom=18&addressdetails=1&accept-language=el')
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) {
                    if (btn) { btn.disabled = false; btn.style.opacity = ''; }
                    if (!j || !j.address) { say('Δεν βρέθηκε διεύθυνση. Γράψέ τη χειροκίνητα.', 'err'); return; }
                    const a = j.address;
                    const road = a.road || a.pedestrian || a.footway || a.path || '';
                    const num = a.house_number || '';
                    const city = a.city || a.town || a.village || a.municipality || a.suburb || '';
                    const txt = [road + (num ? ' ' + num : ''), city].filter(Boolean).join(', ');
                    const inp = els.pop.querySelector('[data-addr-in]');
                    if (inp) inp.value = txt;
                    if (txt) { say('Βρέθηκε: ' + txt, 'ok'); applyAddress(txt); }
                    else say('Δεν βρέθηκε οδός. Γράψέ τη χειροκίνητα.', 'err');
                })
                .catch(function () {
                    if (btn) { btn.disabled = false; btn.style.opacity = ''; }
                    say('Αποτυχία σύνδεσης. Γράψέ τη χειροκίνητα.', 'err');
                });
        }, function (err) {
            if (btn) { btn.disabled = false; btn.style.opacity = ''; }
            say(err && err.code === 1 ? 'Δεν δόθηκε άδεια τοποθεσίας.' : 'Αποτυχία εντοπισμού. Γράψέ τη χειροκίνητα.', 'err');
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
    }

    // ------------------------------------------------------------
    // BAR
    // ------------------------------------------------------------
    function buildBar() {
        if (document.getElementById('klBar')) return;
        const anchor = document.querySelector('.filters-wrapper') ||
                       document.querySelector('.ota-section') ||
                       document.querySelector('.sort-wrapper');
        if (!anchor || !anchor.parentNode) return;

        const bar = document.createElement('div');
        bar.className = 'kl-bar';
        bar.id = 'klBar';
        bar.innerHTML =
            '<div class="kl-row">' +
            '<button type="button" class="kl-chip veh" data-pop="veh" aria-label="Τύπος οχήματος"></button>' +
            '<button type="button" class="kl-chip ota" data-pop="ota" aria-label="Δήμος και κωδικός ΟΤΑ"></button>' +
            '<button type="button" class="kl-chip addr" data-pop="addr" aria-label="Σημείο ελέγχου"></button>' +
            '</div>' +
            '<div class="kl-sos">' +
            '<a class="kl-call c166" href="tel:166"><b>166</b><span>ΕΚΑΒ</span></a>' +
            '<a class="kl-call c112" href="tel:112"><b>112</b><span>ΕΥΡΩΠΑΪΚΟ</span></a>' +
            '<a class="kl-call c199" href="tel:199"><b>199</b><span>ΠΥΡΟΣΒ.</span></a>' +
            '<button type="button" class="kl-call aid" data-aid><b>✚</b><span>ΒΟΗΘΕΙΕΣ</span></button>' +
            '</div>';
        anchor.parentNode.insertBefore(bar, anchor);

        const pop = document.createElement('div');
        pop.className = 'kl-pop';
        pop.id = 'klPop';
        document.body.appendChild(pop);

        els = {
            bar: bar, pop: pop,
            veh: bar.querySelector('[data-pop="veh"]'),
            otaBtn: bar.querySelector('[data-pop="ota"]'),
            addrBtn: bar.querySelector('[data-pop="addr"]')
        };

        bar.addEventListener('click', function (e) {
            const c = e.target.closest ? e.target.closest('[data-pop]') : null;
            if (c) { e.stopPropagation(); showPop(c.getAttribute('data-pop'), c); return; }
            if (e.target.closest && e.target.closest('[data-aid]')) {
                if (typeof window.openFirstAidLightbox === 'function') window.openFirstAidLightbox();
                else toast('Οι πρώτες βοήθειες δεν είναι διαθέσιμες.');
            }
        });

        pop.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            const v = hit('[data-veh]');
            if (v) {
                const k = v.getAttribute('data-veh');
                closePop();
                if (typeof window.setVehicle === 'function') window.setVehicle(k);
                else {
                    try { localStorage.setItem('kok_vehicle', k); } catch (err) {}
                    if (typeof window.render === 'function') window.render();
                }
                paintBar();
                return;
            }
            const o = hit('[data-ota]');
            if (o) { applyOta(o.getAttribute('data-ota')); return; }
            if (hit('[data-geo]')) { geoLocate(); return; }
            if (hit('[data-addr-save]')) {
                const inp = pop.querySelector('[data-addr-in]');
                applyAddress(inp ? inp.value : '');
            }
        });

        pop.addEventListener('input', function (e) {
            if (e.target.matches('[data-ota-q]')) renderOtaOptions(e.target.value);
        });
        pop.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.target.matches('[data-addr-in]')) {
                e.preventDefault();
                applyAddress(e.target.value);
            }
        });

        document.addEventListener('click', function (e) {
            if (!openPop) return;
            if (pop.contains(e.target) || (e.target.closest && e.target.closest('[data-pop]'))) return;
            closePop();
        });
        window.addEventListener('scroll', function () { if (openPop) closePop(); }, { passive: true });

        mountDescToggle();
        paintBar();
    }

    function mountDescToggle() {
        if (document.getElementById('klDescT')) return;
        const host = document.querySelector('.sort-wrapper');
        if (!host) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'klDescT';
        b.className = 'kl-desc-t';
        b.addEventListener('click', function () {
            showDesc = !showDesc;
            try { localStorage.setItem(DESC_KEY, showDesc ? '1' : '0'); } catch (e) {}
            paintDescToggle();
            if (typeof window.render === 'function') window.render();
        });
        host.appendChild(b);
        paintDescToggle();
    }

    function paintDescToggle() {
        const b = document.getElementById('klDescT');
        if (!b) return;
        setTxt(b, showDesc ? 'Περιγραφές ✓' : 'Περιγραφές');
        b.classList.toggle('on', showDesc);
    }

    function paintBar() {
        if (!els) return;
        adoptPfBadge();
        setTxt(els.veh, VEH[vehicle()].short + ' ▾');
        const o = ota();
        setHtml(els.otaBtn, SVG_BANK + '<span class="tx">' + (o ? esc(o.code) : 'ΟΤΑ') + '</span><span class="car">▾</span>');
        els.otaBtn.classList.toggle('empty', !o);
        els.otaBtn.title = o ? o.name + ' (' + o.code + ')' : 'Επιλογή δήμου';
        const a = address();
        setHtml(els.addrBtn, SVG_PIN + '<span class="tx">' + (a ? esc(a) : 'Σημείο') + '</span><span class="car">▾</span>');
        els.addrBtn.classList.toggle('empty', !a);
        els.addrBtn.title = a || 'Ορισμός σημείου ελέγχου';
    }

    function adoptPfBadge() {
        const badge = document.getElementById('pfBadge');
        if (!badge || !els) return;
        const row = els.bar.querySelector('.kl-row');
        if (row && badge.parentNode !== row) { badge.style.display = 'none'; }
    }

    // ------------------------------------------------------------
    // ΚΑΡΤΑ
    // ------------------------------------------------------------
    function renderCardKL(v) {
        const half = halfOn(v);
        const f = fineOf(v);
        const s = sanctions(v.suspend);
        const isSel = (typeof selectedIds !== 'undefined' && selectedIds.has(v.id));
        const isFav = (typeof favorites !== 'undefined' && favorites[v.id]);

        const total = s.licenseDays + s.documentDays;
        let color = '#15803D';
        if (v.criminal || s.lifeLicense) color = '#7F1D1D';
        else if (total >= 180) color = '#DC2626';
        else if (total >= 70) color = '#EA580C';
        else if (total >= 40) color = '#D97706';
        else if (total > 0) color = '#B45309';

        const fineHtml = typeof f === 'number'
            ? money(f) + (half ? '<s>' + money(v.fine) + '</s>' : '')
            : esc(f);

        const bits = [];
        if (s.lifeLicense) bits.push('<span class="life">άδεια δια βίου</span>');
        else if (s.licenseDays > 0) bits.push('άδεια ' + s.licenseDays + ' ημ.');
        if (s.documentDays > 0) bits.push('στοιχεία ' + s.documentDays + ' ημ.');
        if (s.immobilizationDays > 0) bits.push('ακινητοποίηση ' + s.immobilizationDays + ' ημ.');
        if (!bits.length) {
            if (v.suspend && v.suspend !== '-') bits.push(esc(v.suspend));
            else bits.push('<span class="none">καμία αφαίρεση</span>');
        }

        const sev = labelOf(v);
        const meta = ['<span class="kl-a">' + esc(v.article) + '</span>'];
        if (sev) meta.push('<span class="kl-sep">·</span><span class="kl-sev">' + esc(sev) + '</span>');
        if (v.points > 0) meta.push('<span class="kl-sep">·</span><span class="kl-pts">ΣΕΣΟ ' + v.points + '</span>');

        const signs = (typeof window.safeRenderSignIcons === 'function') ? window.safeRenderSignIcons(v.name, v.id) : '';
        const flags =
            (v.criminal ? '<span class="kl-crim">ΠΛΗΜΜΕΛΗΜΑ</span>' : '') +
            (half ? '<span class="kl-half">½ 38§11</span>' : '') +
            (v.offloader_fine ? '<span class="kl-off">Φόρτωση +' + esc(v.offloader_fine) + '€</span>' : '');

        return '<div class="violation-card' + (isSel ? ' selected' : '') + '">' +
            '<div class="kl-c">' +
            '<div class="kl-r1"><div class="kl-t">' + esc(stripSigns(v.name)) + '</div>' +
            '<div class="kl-f" style="color:' + color + '">' + fineHtml + '</div></div>' +
            '<div class="kl-meta">' + meta.join('') + '</div>' +
            '<div class="kl-r3">' + bits.join(' · ') + '</div>' +
            signs +
            (flags ? '<div class="kl-flags">' + flags + '</div>' : '') +
            (showDesc && v.fullDescription ? '<div class="kl-desc">' + esc(v.fullDescription) + '</div>' : '') +
            '<div class="kl-foot"><span class="sp"></span>' +
            '<button type="button" class="kl-sq' + (isFav ? ' on' : '') + '" onclick="toggleFavorite(' + v.id + ')" title="' + (isFav ? 'Αφαίρεση από αγαπημένα' : 'Προσθήκη στα αγαπημένα') + '">' + (isFav ? '★' : '☆') + '</button>' +
            '<button type="button" class="kl-sq' + (isSel ? ' sel' : '') + '" onclick="toggleSelection(' + v.id + ')" title="' + (isSel ? 'Αφαίρεση από τη βεβαίωση' : 'Προσθήκη στη βεβαίωση') + '">' + (isSel ? '✓' : '+') + '</button>' +
            '</div></div></div>';
    }

    // ------------------------------------------------------------
    // FOOTER
    // ------------------------------------------------------------
    function paintFooter() {
        const footer = document.getElementById('selectionFooter');
        if (!footer) return;
        const pdfBtn = footer.querySelector('.actions .pdf-btn');
        if (pdfBtn) setTxt(pdfBtn, 'Βεβαίωση PDF');
        const sel = selection();
        let box = document.getElementById('klTot');
        if (!sel.length) { if (box && box.parentNode) box.parentNode.removeChild(box); return; }

        let lic = 0, doc = 0, life = false, pts = 0;
        sel.forEach(function (v) {
            const s = sanctions(v.suspend);
            lic += s.licenseDays; doc += s.documentDays;
            if (s.lifeLicense) life = true;
            pts += (v.points || 0);
        });
        if (!box) {
            box = document.createElement('div');
            box.id = 'klTot';
            box.className = 'kl-tot';
            footer.insertBefore(box, footer.firstChild);
        }
        setHtml(box,
            '<div><span class="lbl">Σύνολο κατά 107§9</span><span class="amt">' + money(totalFine(sel)) + '</span></div>' +
            '<span class="meta">' + (life ? 'δια βίου' : lic + ' ημ. άδεια') + '<br>' + doc + ' ημ. στοιχεία · ΣΕΣΟ ' + pts + '</span>');
        const names = document.getElementById('selectedNames');
        if (names && names.style.display !== 'none') names.style.display = 'none';
    }

    // ------------------------------------------------------------
    // INIT
    // ------------------------------------------------------------
    function hook() {
        if (typeof window.renderCard === 'function' && !window.renderCard.__kl) {
            const orig = window.renderCard;
            const w = function (v) { try { return renderCardKL(v); } catch (e) { return orig(v); } };
            w.__kl = true;
            window.renderCard = w;
        }
        if (typeof window.render === 'function' && !window.render.__kl) {
            const orig = window.render;
            const w = function () {
                const r = orig.apply(this, arguments);
                try { paintBar(); paintFooter(); } catch (e) {}
                return r;
            };
            w.__kl = true;
            window.render = w;
        }
    }

    function init() {
        if (built) return;
        built = true;
        styles();
        document.body.classList.add('kl-on');
        buildBar();
        hook();
        paintBar();
        paintFooter();
        if (typeof window.render === 'function') window.render();

        let queued = false;
        document.addEventListener('click', function () {
            if (queued) return;
            queued = true;
            setTimeout(function () { queued = false; hook(); paintBar(); paintFooter(); }, 90);
        });
        window.addEventListener('focus', paintBar);
        setInterval(function () { paintBar(); }, 5000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 420); });
    else setTimeout(init, 420);

    window.klPaintBar = paintBar;
})();