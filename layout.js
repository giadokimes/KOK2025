// ============================================================
// layout.js — Διάταξη δρόμου (v3)
// Συνεργάζεται με το υπάρχον styles.css (v25.2): χρησιμοποιεί τα
// δικά του CSS variables, δεν το αντικαθιστά, δεν το ξαναγράφει.
// SOS + Πρώτες Βοήθειες πάντα ορατά · άρθρο/ποσό/αφαιρέσεις χωρίς
// tap · αντιγραφή αντί εκτύπωσης · χωρίς βρόχο observer στο footer.
// ============================================================

(function () {
    'use strict';

    const VEH = {
        car:   { short: 'ΙΧ',      full: 'Επιβατικό Ι.Χ.' },
        moto:  { short: 'Μοτο',    full: 'Μοτοσικλέτα / Μοτοποδήλατο' },
        truck: { short: 'Φορτηγό', full: 'Φορτηγό' },
        epho:  { short: 'ΕΠΗΟ',    full: 'ΕΠΗΟ' }
    };

    const SVG_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

    let els = null;
    let vehOpen = false;
    let built = false;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ — γράφουν στο DOM μόνο όταν αλλάζει κάτι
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
    function setHtml(el, html) {
        if (!el || el.__klHtml === html) return;
        el.__klHtml = html;
        el.innerHTML = html;
    }
    function setTxt(el, txt) {
        if (!el || el.__klTxt === txt) return;
        el.__klTxt = txt;
        el.textContent = txt;
    }
    function setAttr(el, name, val) {
        if (!el) return;
        const k = '__klA_' + name;
        if (el[k] === val) return;
        el[k] = val;
        el.setAttribute(name, val);
    }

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

    function sanctions(text) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(text);
        const out = { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false };
        if (!text || text === '-') return out;
        if (/δια\s*βίου/i.test(text)) out.lifeLicense = true;
        String(text).split('+').forEach(function (seg) {
            seg = seg.trim();
            if (!seg || /απαγόρευση\s+εισόδου/i.test(seg)) return;
            const isDoc = /στοιχ/i.test(seg);
            const isImm = /ακινητοπ/i.test(seg);
            const m = seg.match(/(\d+)(?:\s*[-–]\s*(\d+))?\s*([^\s\d.,;()]+)/);
            if (!m) return;
            const n = parseInt(m[2] || m[1], 10);
            const u = m[3].toLowerCase();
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
        if (typeof window.getSeverityLabel === 'function') {
            try { return window.getSeverityLabel(v); } catch (e) {}
        }
        return '';
    }
    function stripSigns(t) {
        if (typeof window.stripSignCodesForDisplay === 'function') {
            try { return window.stripSignCodesForDisplay(t); } catch (e) {}
        }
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
    // STYLES — συμπληρωματικά, πάνω στα υπάρχοντα variables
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
            '.kl-row{display:flex;align-items:center;gap:6px}',
            '.kl-veh{flex:0 0 auto;height:36px;padding:0 12px;border-radius:10px;border:1.5px solid rgba(217,179,108,.6);background:rgba(217,179,108,.18);color:#F0D9A8;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;touch-action:manipulation}',
            '.kl-veh:active{transform:scale(.95)}',
            '.kl-place{flex:1;min-width:0;height:36px;padding:0 10px;border-radius:10px;border:0;background:rgba(255,255,255,.07);color:#DCE7F5;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;touch-action:manipulation}',
            '.kl-place b{color:#fff;font-weight:800}',
            '.kl-place .miss{color:#FCD34D}',
            '.kl-place .ok{color:#86EFAC}',
            '#klPfSlot{flex:0 0 auto;display:flex;align-items:center}',
            '#klPfSlot #pfBadge{margin:0;font-size:10px;padding:4px 8px}',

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

            '.kl-vpop{position:absolute;z-index:9990;background:var(--bg2,#fff);border:1.5px solid var(--gold,#D9B36C);border-radius:12px;padding:5px;box-shadow:0 12px 32px rgba(11,31,58,.34);display:none}',
            '.kl-vpop.on{display:block}',
            '.kl-vpop button{display:block;width:100%;min-height:48px;padding:0 16px;border:0;border-radius:9px;background:transparent;color:var(--text,#0B1F3A);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;text-align:left;white-space:nowrap;touch-action:manipulation}',
            '.kl-vpop button:hover{background:var(--surface2,rgba(0,0,0,.04))}',
            '.kl-vpop button.on{background:#0B1F3A;color:#fff}',

            'body.kl-on .violation-card{padding:0}',
            'body.kl-on .card-top{display:none!important}',
            'body.kl-on .card-expand-toggle{display:none!important}',
            '.kl-c{padding:11px 13px 10px}',
            '.kl-r1{display:flex;align-items:flex-start;gap:10px}',
            '.kl-t{flex:1;min-width:0;font-size:14.5px;font-weight:700;line-height:1.3;color:var(--text,#0F172A);letter-spacing:-.01em}',
            '.kl-f{flex:0 0 auto;text-align:right;font-size:24px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:-.02em}',
            '.kl-f s{display:block;font-size:12px;font-weight:600;color:var(--muted,#94A3B8);margin-top:3px}',
            '.kl-r2{display:flex;align-items:baseline;gap:8px;margin-top:6px}',
            '.kl-a{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;font-weight:700;color:var(--blue,#1E5AA8)}',
            'body.dark .kl-a{color:#9FB6D4}',
            '.kl-sev{margin-left:auto;font-size:9.5px;font-weight:800;letter-spacing:.4px;padding:2px 7px;border-radius:5px;background:var(--surface2,rgba(0,0,0,.04));border:1px solid var(--border,rgba(0,0,0,.08));color:var(--text2,#42536B);white-space:nowrap}',
            '.kl-r3{margin-top:5px;font-size:12.5px;font-weight:600;line-height:1.4;color:var(--text2,#42536B)}',
            '.kl-r3 .none{color:#15803D}',
            'body.dark .kl-r3 .none{color:#4ADE80}',
            '.kl-r3 .life{color:var(--red,#DC2626);font-weight:800}',
            '.kl-flags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}',
            '.kl-crim{font-size:9px;font-weight:900;letter-spacing:.6px;padding:3px 7px;border-radius:5px;background:#7F1D1D;color:#fff}',
            '.kl-half{font-size:9px;font-weight:800;letter-spacing:.4px;padding:3px 7px;border-radius:5px;background:#16A34A;color:#fff}',
            '.kl-r4{display:flex;align-items:center;gap:6px;margin-top:9px}',
            '.kl-copy{flex:1;min-width:0;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:42px;padding:0 12px;border-radius:11px;border:1.5px solid #A8762F;background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;touch-action:manipulation;white-space:nowrap;overflow:hidden}',
            '.kl-copy svg{width:16px;height:16px;flex:0 0 auto}',
            '.kl-copy:active{transform:scale(.97)}',
            '.kl-copy.done{background:linear-gradient(135deg,#16A34A,#0F7A37);border-color:#0F7A37;color:#fff}',
            '.kl-sq{flex:0 0 auto;width:42px;height:42px;border-radius:11px;border:1.5px solid var(--border,rgba(0,0,0,.08));background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#42536B);font-size:16px;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0;touch-action:manipulation}',
            '.kl-sq:active{transform:scale(.94)}',
            '.kl-sq.on{background:#FFF3D6;border-color:var(--gold,#D9B36C);color:#B8860B}',
            '.kl-sq.sel{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.kl-sq svg{width:17px;height:17px}',
            '.kl-more{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:36px;margin-top:7px;border:1px solid var(--border,rgba(0,0,0,.08));border-radius:10px;background:var(--surface2,rgba(0,0,0,.04));color:var(--gold-text,#8A6D23);font:inherit;font-size:11.5px;font-weight:800;letter-spacing:.3px;cursor:pointer;touch-action:manipulation}',
            '.kl-more:active{transform:scale(.99)}',
            '.kl-exp{border-top:1px solid var(--border,rgba(0,0,0,.08));margin-top:9px;padding-top:9px;animation:fadeSlideDown .2s ease}',

            '.kl-tot{flex:1 1 100%;display:flex;align-items:center;gap:10px;padding:0 0 6px}',
            '.kl-tot .amt{font-size:22px;font-weight:900;color:var(--red,#DC2626);line-height:1;font-variant-numeric:tabular-nums}',
            '.kl-tot .lbl{display:block;font-size:9px;font-weight:800;letter-spacing:.7px;color:var(--muted,#5B6B80);text-transform:uppercase;margin-bottom:3px}',
            '.kl-tot .meta{font-size:11px;font-weight:600;color:var(--text2,#5B6B80);line-height:1.35}',
            '.kl-tot .sp{flex:1}',
            'body.kl-on .selection-footer .actions .pdf-btn{background:var(--surface2,rgba(0,0,0,.04));color:var(--text2,#42536B);border:1px solid var(--border,rgba(0,0,0,.08))}',
            '@media(max-width:380px){.kl-call b{font-size:19px}.kl-call.aid b{font-size:17px}.kl-f{font-size:21px}.kl-bar{margin:8px 8px 0}.kl-copy{font-size:11.5px;padding:0 8px}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ------------------------------------------------------------
    // ΓΡΑΜΜΗ ΚΑΤΑΣΤΑΣΗΣ + SOS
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
            '<button type="button" class="kl-veh" id="klVeh" aria-label="Τύπος οχήματος"></button>' +
            '<button type="button" class="kl-place" id="klPlace" aria-label="Δήμος και σημείο ελέγχου"></button>' +
            '<span id="klPfSlot"></span>' +
            '</div>' +
            '<div class="kl-sos">' +
            '<a class="kl-call c166" href="tel:166" aria-label="Κλήση 166 ΕΚΑΒ"><b>166</b><span>ΕΚΑΒ</span></a>' +
            '<a class="kl-call c112" href="tel:112" aria-label="Κλήση 112"><b>112</b><span>ΕΥΡΩΠΑΪΚΟ</span></a>' +
            '<a class="kl-call c199" href="tel:199" aria-label="Κλήση 199 Πυροσβεστική"><b>199</b><span>ΠΥΡΟΣΒ.</span></a>' +
            '<button type="button" class="kl-call aid" id="klAid" aria-label="Πρώτες βοήθειες"><b>✚</b><span>ΒΟΗΘΕΙΕΣ</span></button>' +
            '</div>';
        anchor.parentNode.insertBefore(bar, anchor);

        const pop = document.createElement('div');
        pop.className = 'kl-vpop';
        pop.id = 'klVpop';
        pop.innerHTML = Object.keys(VEH).map(function (k) {
            return '<button type="button" data-kl-v="' + k + '">' + esc(VEH[k].full) + '</button>';
        }).join('');
        document.body.appendChild(pop);

        els = {
            bar: bar,
            veh: bar.querySelector('#klVeh'),
            place: bar.querySelector('#klPlace'),
            slot: bar.querySelector('#klPfSlot'),
            aid: bar.querySelector('#klAid'),
            pop: pop
        };

        els.veh.addEventListener('click', function (e) {
            e.stopPropagation();
            vehOpen = !vehOpen;
            if (vehOpen) {
                const r = els.veh.getBoundingClientRect();
                pop.style.left = Math.max(8, r.left) + 'px';
                pop.style.top = (r.bottom + window.scrollY + 6) + 'px';
            }
            pop.classList.toggle('on', vehOpen);
            paintBar();
        });

        pop.addEventListener('click', function (e) {
            const b = e.target.closest ? e.target.closest('[data-kl-v]') : null;
            if (!b) return;
            const k = b.getAttribute('data-kl-v');
            vehOpen = false;
            pop.classList.remove('on');
            if (typeof window.setVehicle === 'function') window.setVehicle(k);
            else {
                try { localStorage.setItem('kok_vehicle', k); } catch (err) {}
                if (typeof window.render === 'function') window.render();
            }
            paintBar();
        });

        els.place.addEventListener('click', openPlace);
        els.aid.addEventListener('click', function () {
            if (typeof window.openFirstAidLightbox === 'function') window.openFirstAidLightbox();
            else if (typeof window.showToast === 'function') window.showToast('Οι πρώτες βοήθειες δεν είναι διαθέσιμες.');
        });

        document.addEventListener('click', function (e) {
            if (!vehOpen) return;
            if (pop.contains(e.target) || e.target === els.veh) return;
            vehOpen = false;
            pop.classList.remove('on');
        });

        paintBar();
    }

    // Το badge του preflight βγαίνει από το #selectionFooter, το οποίο
    // παρακολουθεί ο δικός του MutationObserver (childList+subtree).
    // Όσο έγραφε εκεί, ξαναπυροδοτούσε τον observer και κλείδωνε η σελίδα.
    function adoptPfBadge() {
        const badge = document.getElementById('pfBadge');
        if (!badge || !els || !els.slot) return;
        if (badge.parentNode !== els.slot) els.slot.appendChild(badge);
    }

    function openPlace() {
        const sec = document.getElementById('otaSection');
        if (!sec) return;
        const wasOpen = sec.classList.contains('open');
        if (!wasOpen) {
            sec.classList.add('open');
            const t = sec.querySelector('.ota-section-toggle');
            if (t) t.setAttribute('aria-expanded', 'true');
        }
        try { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        setTimeout(function () {
            const inp = document.getElementById('otaSearchInput');
            if (inp && !wasOpen) inp.focus();
            paintBar();
        }, 260);
    }

    function paintBar() {
        if (!els) return;
        adoptPfBadge();
        const v = vehicle();
        setTxt(els.veh, VEH[v].short + ' ▾');
        const o = ota();
        const a = address();
        const code = o ? esc(o.code) : '<span class="miss">ΟΤΑ;</span>';
        const addr = a ? esc(a) : '<span class="miss">Σημείο;</span>';
        setHtml(els.place, '<b>' + code + '</b> · ' + addr + (o && a ? ' <span class="ok">✓</span>' : ''));
        setAttr(els.place, 'title', (o ? o.name + ' (' + o.code + ')' : 'Χωρίς δήμο') + ' · ' + (a || 'Χωρίς σημείο'));
        els.pop.querySelectorAll('[data-kl-v]').forEach(function (b) {
            const on = b.getAttribute('data-kl-v') === v;
            if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
        });
    }

    // ------------------------------------------------------------
    // ΑΝΤΙΓΡΑΦΗ
    // ------------------------------------------------------------
    function copyText(text, okMsg) {
        const done = function () { if (typeof window.showToast === 'function') window.showToast(okMsg); };
        try {
            navigator.clipboard.writeText(text).then(done).catch(function () {
                window.prompt('Αντιγραφή χειροκίνητα:', text);
            });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    function sanctionLine(v) {
        const s = sanctions(v.suspend);
        const bits = [];
        if (s.lifeLicense) bits.push('άδεια δια βίου');
        else if (s.licenseDays > 0) bits.push('άδεια ' + s.licenseDays + 'ημ');
        if (s.documentDays > 0) bits.push('στοιχεία ' + s.documentDays + 'ημ');
        if (s.immobilizationDays > 0) bits.push('ακινητοποίηση ' + s.immobilizationDays + 'ημ');
        if (!bits.length && v.suspend && v.suspend !== '-') bits.push(String(v.suspend));
        return bits.join(' + ');
    }

    function flashCopied(id) {
        const btn = document.querySelector('[data-kl-copy="' + id + '"]');
        if (!btn) return;
        btn.classList.add('done');
        const label = btn.querySelector('span');
        if (label) label.textContent = 'Αντιγράφηκε ✓';
        setTimeout(function () {
            if (!btn.isConnected) return;
            btn.classList.remove('done');
            if (label) label.textContent = 'Αντιγραφή στοιχείων';
        }, 1600);
    }

    function copyViolation(id) {
        let v = null;
        try { v = data.find(function (x) { return x.id === id; }); } catch (e) {}
        if (!v) return;
        const o = ota(), a = address();
        const f = fineOf(v);
        const parts = [
            v.article,
            stripSigns(v.name),
            (typeof f === 'number' ? money(f) : String(f)) + (halfOn(v) ? ' (½)' : '')
        ];
        const sl = sanctionLine(v);
        if (sl) parts.push(sl);
        if (v.points > 0) parts.push('ΣΕΣΟ ' + v.points);
        if (o) parts.push(o.name + ' ' + o.code);
        if (a) parts.push(a);
        copyText(parts.join(' · '), 'Αντιγράφηκε: ' + stripSigns(v.name));
        flashCopied(id);
    }

    function copySummary() {
        const sel = selection();
        if (!sel.length) return;
        const o = ota(), a = address();
        let lic = 0, doc = 0, life = false, pts = 0;
        sel.forEach(function (v) {
            const s = sanctions(v.suspend);
            lic += s.licenseDays; doc += s.documentDays;
            if (s.lifeLicense) life = true;
            pts += (v.points || 0);
        });
        const lines = [];
        lines.push('ΣΥΝΟΛΟ κατά 107§9: ' + money(totalFine(sel)));
        lines.push('Άδεια: ' + (life ? 'δια βίου' : lic + ' ημέρες') + ' · Στοιχεία: ' + doc + ' ημέρες · ΣΕΣΟ: ' + pts);
        lines.push('Όχημα: ' + VEH[vehicle()].full);
        if (o) lines.push('Δήμος: ' + o.name + ' (' + o.code + ')');
        if (a) lines.push('Σημείο: ' + a);
        lines.push('');
        sel.forEach(function (v, i) {
            const f = fineOf(v);
            const sl = sanctionLine(v);
            lines.push((i + 1) + '. ' + v.article + ' · ' + stripSigns(v.name) + ' · ' +
                (typeof f === 'number' ? money(f) : String(f)) + (sl ? ' · ' + sl : ''));
        });
        copyText(lines.join('\n'), 'Αντιγράφηκε η σύνοψη (' + sel.length + ' παραβάσεις).');
    }

    // ------------------------------------------------------------
    // ΚΑΡΤΑ
    // ------------------------------------------------------------
    function renderCardKL(v) {
        const half = halfOn(v);
        const f = fineOf(v);
        const s = sanctions(v.suspend);
        const expanded = (typeof expandedCards !== 'undefined' && expandedCards[v.id]) || false;
        const descOpen = (typeof openDescriptions !== 'undefined' && openDescriptions[v.id]) || false;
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
        const flags = (v.criminal ? '<span class="kl-crim">ΠΛΗΜΜΕΛΗΜΑ</span>' : '') +
                      (half ? '<span class="kl-half">½ 38§11</span>' : '');

        let exp = '';
        if (expanded) {
            const signs = (typeof window.safeRenderSignIcons === 'function') ? window.safeRenderSignIcons(v.name, v.id) : '';
            const off = v.offloader_fine
                ? '<div class="card-offloader"><span>Υπεύθυνος φόρτωσης: <strong>+' + esc(v.offloader_fine) + '€</strong></span></div>'
                : '';
            exp = '<div class="kl-exp">' + signs +
                '<div class="card-details-grid">' +
                '<div class="detail-item"><span class="label">Κατηγορία</span><span class="value">' + esc(v.category) + '</span></div>' +
                '<div class="detail-item"><span class="label">ΣΕΣΟ</span><span class="value purple">' + (v.points > 0 ? v.points + ' βαθμοί' : '—') + '</span></div>' +
                '<div class="detail-item"><span class="label">Άρθρο</span><span class="value">' + esc(v.article) + '</span></div>' +
                (sev ? '<div class="detail-item"><span class="label">Κλίμακα</span><span class="value severity-badge">' + esc(sev) + '</span></div>' : '') +
                '</div>' + off +
                (v.fullDescription
                    ? '<div class="card-desc-toggle"><button class="details-btn nested" onclick="toggleDescription(' + v.id + '); event.stopPropagation();">' +
                      (descOpen ? 'Απόκρυψη περιγραφής' : 'Περιγραφή') + '</button></div>' +
                      '<div class="card-full-description ' + (descOpen ? 'open' : '') + '">' + esc(v.fullDescription) + '</div>'
                    : '') +
                '</div>';
        }

        return '<div class="violation-card ' + (expanded ? 'expanded' : 'collapsed') + (isSel ? ' selected' : '') + '">' +
            '<div class="kl-c">' +
            '<div class="kl-r1">' +
            '<div class="kl-t">' + esc(stripSigns(v.name)) + '</div>' +
            '<div class="kl-f" style="color:' + color + '">' + fineHtml + '</div>' +
            '</div>' +
            '<div class="kl-r2"><span class="kl-a">' + esc(v.article) + '</span>' +
            (sev ? '<span class="kl-sev">' + esc(sev) + '</span>' : '') + '</div>' +
            '<div class="kl-r3">' + bits.join(' · ') + '</div>' +
            (flags ? '<div class="kl-flags">' + flags + '</div>' : '') +
            '<div class="kl-r4">' +
            '<button type="button" class="kl-copy" data-kl-copy="' + v.id + '" onclick="klCopy(' + v.id + ')" title="Αντιγραφή άρθρου, ποσού και κυρώσεων για επικόλληση">' +
            SVG_COPY + '<span>Αντιγραφή στοιχείων</span></button>' +
            '<button type="button" class="kl-sq' + (isFav ? ' on' : '') + '" onclick="toggleFavorite(' + v.id + ')" title="' + (isFav ? 'Αφαίρεση από αγαπημένα' : 'Προσθήκη στα αγαπημένα') + '" aria-label="Αγαπημένο">' + (isFav ? '★' : '☆') + '</button>' +
            '<button type="button" class="kl-sq' + (isSel ? ' sel' : '') + '" onclick="toggleSelection(' + v.id + ')" title="' + (isSel ? 'Αφαίρεση από το σύνολο' : 'Προσθήκη στο σύνολο 107§9') + '" aria-label="Σύνολο">' + (isSel ? '✓' : '+') + '</button>' +
            '</div>' +
            '<button type="button" class="kl-more" onclick="toggleCardExpand(' + v.id + ')">' +
            (expanded ? 'Λιγότερα ▴' : 'Λεπτομέρειες ▾') + '</button>' +
            exp +
            '</div></div>';
    }

    // ------------------------------------------------------------
    // ΣΥΝΟΛΟ ΣΤΟ FOOTER
    // ------------------------------------------------------------
    function paintFooter() {
        const footer = document.getElementById('selectionFooter');
        if (!footer) return;
        adoptPfBadge();

        const pdfBtn = footer.querySelector('.actions .pdf-btn');
        if (pdfBtn) setTxt(pdfBtn, 'Εκτύπωση');

        const sel = selection();
        let box = document.getElementById('klTot');
        if (!sel.length) {
            if (box && box.parentNode) box.parentNode.removeChild(box);
            return;
        }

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
            '<span class="meta">' + (life ? 'δια βίου' : lic + ' ημ. άδεια') + '<br>' + doc + ' ημ. στοιχεία · ΣΕΣΟ ' + pts + '</span>' +
            '<span class="sp"></span>' +
            '<button type="button" class="kl-sq" onclick="klCopySummary()" title="Αντιγραφή σύνοψης" aria-label="Αντιγραφή σύνοψης">' + SVG_COPY + '</button>');

        const names = document.getElementById('selectedNames');
        if (names && names.style.display !== 'none') names.style.display = 'none';
    }

    // ------------------------------------------------------------
    // INIT
    // ------------------------------------------------------------
    function hook() {
        if (typeof window.renderCard === 'function' && !window.renderCard.__kl) {
            const orig = window.renderCard;
            const wrapped = function (v) {
                try { return renderCardKL(v); } catch (e) { return orig(v); }
            };
            wrapped.__kl = true;
            window.renderCard = wrapped;
        }
        if (typeof window.render === 'function' && !window.render.__kl) {
            const orig = window.render;
            const wrapped = function () {
                const r = orig.apply(this, arguments);
                try { paintBar(); paintFooter(); } catch (e) {}
                return r;
            };
            wrapped.__kl = true;
            window.render = wrapped;
        }
    }

    function init() {
        if (built) return;
        built = true;
        styles();
        document.body.classList.add('kl-on');
        buildBar();
        hook();
        adoptPfBadge();
        paintBar();
        paintFooter();
        if (typeof window.render === 'function') window.render();

        let queued = false;
        document.addEventListener('click', function () {
            if (queued) return;
            queued = true;
            setTimeout(function () {
                queued = false;
                hook(); adoptPfBadge(); paintBar(); paintFooter();
            }, 90);
        });

        window.addEventListener('focus', function () { adoptPfBadge(); paintBar(); });
        setInterval(function () { adoptPfBadge(); paintBar(); }, 5000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 420); });
    else setTimeout(init, 420);

    window.klCopy = copyViolation;
    window.klCopySummary = copySummary;
    window.klPaintBar = paintBar;
})();