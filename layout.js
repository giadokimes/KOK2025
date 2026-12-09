// ============================================================
// layout.js — Διάταξη δρόμου (v1)
// Μία γραμμή κατάστασης αντί τριών μπάνερ · SOS πάντα ορατό ·
// κάρτα με άρθρο/ποσό/αφαιρέσεις χωρίς tap · αντιγραφή αντί PDF.
// Δεν πειράζει data.js, styles.css ή τα modals.
// ============================================================

(function () {
    'use strict';

    const VEH = {
        car:   { short: 'ΙΧ',       full: 'Επιβατικό Ι.Χ.' },
        moto:  { short: 'Μοτο',     full: 'Μοτοσικλέτα / Μοτοποδήλατο' },
        truck: { short: 'Φορτηγό',  full: 'Φορτηγό' },
        epho:  { short: 'ΕΠΗΟ',     full: 'ΕΠΗΟ' }
    };

    let built = false;
    let els = null;
    let vehOpen = false;

    // ------------------------------------------------------------
    // HELPERS — δουλεύουν και με παλιό app.js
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
    function ic(name, cls) {
        return (typeof window.icon === 'function') ? window.icon(name, cls || 'icon-svg') : '';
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
            /* Απόκρυψη όσων αντικαθίστανται */
            'body.kl-on .emergency-bar{display:none!important}',
            'body.kl-on #lpWrap{display:none!important}',
            'body.kl-on #kokVehicleBar{display:none!important}',
            'body.kl-on .ota-section-toggle{display:none!important}',
            'body.kl-on .sort-wrapper{margin-top:6px}',

            /* Γραμμή κατάστασης */
            '.kl-bar{display:flex;align-items:center;gap:6px;margin:8px 12px 0;padding:6px 8px;background:linear-gradient(115deg,#0B1F3A,#173257);border:1px solid rgba(217,179,108,.4);border-radius:13px;box-shadow:0 3px 12px rgba(11,31,58,.18)}',
            '.kl-veh{flex:0 0 auto;height:32px;padding:0 10px;border-radius:9px;border:1.5px solid rgba(217,179,108,.55);background:rgba(217,179,108,.16);color:#F0D9A8;font:inherit;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap}',
            '.kl-veh:active{transform:scale(.95)}',
            '.kl-place{flex:1;min-width:0;height:32px;padding:0 8px;border-radius:9px;border:0;background:transparent;color:#DCE7F5;font:inherit;font-size:12px;font-weight:700;cursor:pointer;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.kl-place b{color:#fff;font-weight:800}',
            '.kl-place .miss{color:#FCD34D}',
            '.kl-place .ok{color:#86EFAC}',
            '.kl-sos{flex:0 0 auto;display:flex;gap:3px}',
            '.kl-sos a{display:inline-flex;align-items:center;justify-content:center;width:34px;height:32px;border-radius:8px;background:#DC2626;color:#fff;font-size:11.5px;font-weight:900;text-decoration:none;letter-spacing:-.3px}',
            '.kl-sos a.b{background:#fff;color:#B91C1C}',
            '.kl-sos a.c{background:#D97706}',
            '.kl-sos a:active{transform:scale(.93)}',

            /* Popover οχήματος */
            '.kl-vpop{position:absolute;z-index:9990;background:#fff;border:1.5px solid #D9B36C;border-radius:12px;padding:5px;box-shadow:0 10px 30px rgba(11,31,58,.3);display:none}',
            '.kl-vpop.on{display:block}',
            '.kl-vpop button{display:block;width:100%;min-height:42px;padding:0 14px;border:0;border-radius:8px;background:transparent;color:#0B1F3A;font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-align:left;white-space:nowrap}',
            '.kl-vpop button:hover{background:#FFF7E6}',
            '.kl-vpop button.on{background:#0B1F3A;color:#fff}',

            /* Κάρτα */
            'body.kl-on .violation-card{padding:0;border-left-width:4px}',
            'body.kl-on .card-top{display:none!important}',
            'body.kl-on .card-expand-toggle{display:none!important}',
            '.kl-c{padding:11px 12px}',
            '.kl-r1{display:flex;align-items:flex-start;gap:10px}',
            '.kl-t{flex:1;min-width:0;font-size:14.5px;font-weight:700;line-height:1.3;color:var(--text,#0F172A)}',
            '.kl-f{flex:0 0 auto;text-align:right;font-size:23px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}',
            '.kl-f s{display:block;font-size:12px;font-weight:600;color:#94A3B8;margin-top:3px}',
            '.kl-r2{display:flex;align-items:baseline;gap:8px;margin-top:5px}',
            '.kl-a{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;font-weight:700;color:#3D5A80}',
            'body.dark .kl-a{color:#9FB6D4}',
            '.kl-sev{margin-left:auto;font-size:9.5px;font-weight:800;letter-spacing:.4px;padding:2px 7px;border-radius:5px;background:#EEF3F9;color:#42536B;white-space:nowrap}',
            'body.dark .kl-sev{background:#24406B;color:#C9D9EE}',
            '.kl-r3{margin-top:6px;font-size:12.5px;font-weight:600;line-height:1.4;color:#42536B}',
            'body.dark .kl-r3{color:#A9C0DC}',
            '.kl-r3 .none{color:#16A34A}',
            '.kl-r3 .life{color:#DC2626;font-weight:800}',
            '.kl-r4{display:flex;align-items:center;gap:6px;margin-top:9px}',
            '.kl-crim{font-size:9px;font-weight:900;letter-spacing:.6px;padding:3px 7px;border-radius:5px;background:#7F1D1D;color:#fff}',
            '.kl-half{font-size:9px;font-weight:800;letter-spacing:.4px;padding:3px 7px;border-radius:5px;background:#16A34A;color:#fff}',
            '.kl-sp{flex:1}',
            '.kl-b{width:34px;height:34px;border-radius:9px;border:1.5px solid #DCE4EE;background:#F4F7FB;color:#42536B;font-size:14px;cursor:pointer;display:grid;place-items:center;padding:0}',
            'body.dark .kl-b{background:#24406B;border-color:#3A5580;color:#C9D9EE}',
            '.kl-b:active{transform:scale(.93)}',
            '.kl-b.copy{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.kl-b.on{background:#FFF3D6;border-color:#D9B36C;color:#B8860B}',
            '.kl-b.sel{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.kl-b svg{width:15px;height:15px}',
            '.kl-exp{border-top:1px solid #E2E8F0;margin-top:10px;padding-top:10px}',
            'body.dark .kl-exp{border-top-color:#2A4468}',

            /* Footer */
            '.kl-tot{display:flex;align-items:baseline;gap:10px;padding:0 0 6px}',
            '.kl-tot b{font-size:22px;font-weight:900;color:#DC2626;line-height:1;font-variant-numeric:tabular-nums}',
            '.kl-tot span{font-size:11px;font-weight:600;color:#5B6B80;line-height:1.35}',
            'body.dark .kl-tot span{color:#A9C0DC}',
            '.kl-tot-l{font-size:9px;font-weight:800;letter-spacing:.7px;color:#5B6B80;text-transform:uppercase;display:block;margin-bottom:2px}',
            '@media(max-width:380px){.kl-sos a{width:30px;font-size:10.5px}.kl-f{font-size:20px}.kl-bar{margin:8px 8px 0}}'
        ].join('\n');
        document.head.appendChild(s);
    }

    // ------------------------------------------------------------
    // ΓΡΑΜΜΗ ΚΑΤΑΣΤΑΣΗΣ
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
            '<button type="button" class="kl-veh" id="klVeh" aria-label="Τύπος οχήματος"></button>' +
            '<button type="button" class="kl-place" id="klPlace" aria-label="Δήμος και σημείο ελέγχου"></button>' +
            '<span class="kl-sos">' +
            '<a href="tel:166" aria-label="Κλήση 166 ΕΚΑΒ">166</a>' +
            '<a class="b" href="tel:112" aria-label="Κλήση 112">112</a>' +
            '<a class="c" href="tel:199" aria-label="Κλήση 199 Πυροσβεστική">199</a>' +
            '</span>';
        anchor.parentNode.insertBefore(bar, anchor);

        const pop = document.createElement('div');
        pop.className = 'kl-vpop';
        pop.id = 'klVpop';
        pop.innerHTML = Object.keys(VEH).map(function (k) {
            return '<button type="button" data-kl-v="' + k + '">' + esc(VEH[k].full) + '</button>';
        }).join('');
        document.body.appendChild(pop);

        els = { bar: bar, veh: bar.querySelector('#klVeh'), place: bar.querySelector('#klPlace'), pop: pop };

        els.veh.addEventListener('click', function (e) {
            e.stopPropagation();
            vehOpen = !vehOpen;
            if (vehOpen) {
                const r = els.veh.getBoundingClientRect();
                pop.style.left = Math.max(8, r.left) + 'px';
                pop.style.top = (r.bottom + window.scrollY + 5) + 'px';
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

        document.addEventListener('click', function (e) {
            if (!vehOpen) return;
            if (pop.contains(e.target) || e.target === els.veh) return;
            vehOpen = false;
            pop.classList.remove('on');
        });

        paintBar();
    }

    function openPlace() {
        const sec = document.getElementById('otaSection');
        if (!sec) return;
        const isOpen = sec.classList.contains('open');
        if (!isOpen) {
            sec.classList.add('open');
            const t = sec.querySelector('.ota-section-toggle');
            if (t) t.setAttribute('aria-expanded', 'true');
        }
        try { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        setTimeout(function () {
            const inp = document.getElementById('otaSearchInput');
            if (inp && !isOpen) inp.focus();
        }, 250);
    }

    function paintBar() {
        if (!els) return;
        const v = vehicle();
        els.veh.textContent = VEH[v].short + ' ▾';
        const o = ota();
        const a = address();
        const code = o ? esc(o.code) : '<span class="miss">ΟΤΑ;</span>';
        const addr = a ? esc(a) : '<span class="miss">Σημείο;</span>';
        els.place.innerHTML = '<b>' + code + '</b> · ' + addr +
            (o && a ? ' <span class="ok">✓</span>' : '');
        els.place.title = (o ? o.name + ' (' + o.code + ')' : 'Χωρίς δήμο') + ' · ' + (a || 'Χωρίς σημείο');
        els.pop.querySelectorAll('[data-kl-v]').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-kl-v') === v);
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
        let color = '#DC2626';
        if (v.criminal || s.lifeLicense) color = '#7F1D1D';
        else if (total >= 180) color = '#DC2626';
        else if (total >= 70) color = '#EA580C';
        else if (total >= 40) color = '#D97706';
        else if (total > 0) color = '#B45309';
        else color = '#15803D';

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
        const catIcon = (typeof categoryIcons !== 'undefined' && categoryIcons[v.category]) || 'alertTriangle';

        let exp = '';
        if (expanded) {
            const signs = (typeof window.safeRenderSignIcons === 'function') ? window.safeRenderSignIcons(v.name, v.id) : '';
            const off = v.offloader_fine
                ? '<div class="card-offloader">' + ic('truck', 'icon-svg offloader-icon') +
                  '<span>Υπεύθυνος φόρτωσης: <strong>+' + esc(v.offloader_fine) + '€</strong></span></div>'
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
            '<div class="kl-r2">' +
            '<span class="kl-a">' + esc(v.article) + '</span>' +
            (sev ? '<span class="kl-sev">' + esc(sev) + '</span>' : '') +
            '</div>' +
            '<div class="kl-r3">' + bits.join(' · ') + '</div>' +
            '<div class="kl-r4">' +
            (v.criminal ? '<span class="kl-crim">ΠΛΗΜΜΕΛΗΜΑ</span>' : '') +
            (half ? '<span class="kl-half">½ 38§11</span>' : '') +
            '<span class="kl-sp"></span>' +
            '<button type="button" class="kl-b copy" onclick="klCopy(' + v.id + ')" aria-label="Αντιγραφή στοιχείων" title="Αντιγραφή για το έντυπο">' + ic('copy') + '</button>' +
            '<button type="button" class="kl-b' + (isFav ? ' on' : '') + '" onclick="toggleFavorite(' + v.id + ')" aria-label="Αγαπημένο">' + (isFav ? '★' : '☆') + '</button>' +
            '<button type="button" class="kl-b' + (isSel ? ' sel' : '') + '" onclick="toggleSelection(' + v.id + ')" aria-label="Προσθήκη στο σύνολο">' + (isSel ? '✓' : '+') + '</button>' +
            '<button type="button" class="kl-b" onclick="toggleCardExpand(' + v.id + ')" aria-label="Λεπτομέρειες">' + (expanded ? '▴' : '▾') + '</button>' +
            '</div>' + exp +
            '</div></div>';
    }

    // ------------------------------------------------------------
    // FOOTER
    // ------------------------------------------------------------
    function paintFooter() {
        const footer = document.getElementById('selectionFooter');
        if (!footer) return;
        const sel = selection();
        let box = document.getElementById('klTot');
        if (!sel.length) { if (box) box.remove(); return; }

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
        box.innerHTML =
            '<div><span class="kl-tot-l">Σύνολο κατά 107§9</span><b>' + money(totalFine(sel)) + '</b></div>' +
            '<span>' + (life ? 'δια βίου' : lic + ' ημ. άδεια') + '<br>' + doc + ' ημ. στοιχεία · ΣΕΣΟ ' + pts + '</span>' +
            '<span class="kl-sp" style="flex:1"></span>' +
            '<button type="button" class="kl-b copy" onclick="klCopySummary()" aria-label="Αντιγραφή σύνοψης">' + ic('copy') + '</button>';

        const names = document.getElementById('selectedNames');
        if (names) names.style.display = 'none';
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
        paintBar();
        paintFooter();
        if (typeof window.render === 'function') window.render();

        const obs = new MutationObserver(function () { paintBar(); });
        const sec = document.getElementById('otaSection');
        if (sec) obs.observe(sec, { attributes: true, attributeFilter: ['class'] });

        document.addEventListener('click', function () { setTimeout(function () { hook(); paintBar(); paintFooter(); }, 80); });
        window.addEventListener('focus', function () { paintBar(); });
        setInterval(paintBar, 4000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 400); });
    else setTimeout(init, 400);

    window.klCopy = copyViolation;
    window.klCopySummary = copySummary;
    window.klPaintBar = paintBar;
})();