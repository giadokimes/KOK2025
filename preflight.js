// ============================================================
// preflight.js — Έλεγχος βεβαίωσης πριν την εκτύπωση (v1)
// Παρεμβάλλεται στο exportSelectedToPDF χωρίς να αλλάζει το app.js.
// Ελέγχει ΟΤΑ, σημείο, όχημα, διπλοεγγραφές, υποτροπές, ποινικές,
// ακινητοποίηση, στοιχεία κυκλοφορίας και βαθμούς ΣΕΣΟ.
// Δεν μπλοκάρει: ο αστυνομικός αποφασίζει.
// ============================================================

(function () {
    'use strict';

    const VEHICLE_RULES = {
        car:   { label: 'Επιβατικό Ι.Χ.', block: ['φορτηγά', 'δίκυκλα', 'ΕΠΗΟ'] },
        moto:  { label: 'Μοτοσικλέτα / Μοτοποδήλατο', block: ['φορτηγά', 'ΕΠΗΟ', 'επαγγελματικά'] },
        truck: { label: 'Φορτηγό', block: ['δίκυκλα', 'ΕΠΗΟ'] },
        epho:  { label: 'ΕΠΗΟ', block: ['φορτηγά', 'δίκυκλα', 'ταχύτητα', 'επαγγελματικά'] }
    };

    let st = { onlyIssues: false, scale: 1 };
    let els = null;
    let lastReport = null;
    let bypass = false;
    let originalExport = null;
    let hooked = false;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function money(n) {
        return (Math.round(n * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
    }
    function vehicle() {
        try {
            if (typeof currentVehicle !== 'undefined' && VEHICLE_RULES[currentVehicle]) return currentVehicle;
        } catch (e) {}
        try {
            const saved = localStorage.getItem('kok_vehicle');
            if (VEHICLE_RULES[saved]) return saved;
        } catch (e) {}
        return 'car';
    }
    function selected() {
        try {
            if (typeof data === 'undefined' || !Array.isArray(data)) return [];
            if (typeof selectedIds === 'undefined' || !selectedIds) return [];
            return data.filter(function (v) { return selectedIds.has(v.id); });
        } catch (e) { return []; }
    }
    function sanctions(v) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(v.suspend);
        return { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false, notes: [] };
    }
    function ota() {
        try {
            if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) return selectedOta;
        } catch (e) {}
        try {
            const raw = localStorage.getItem('kok_selected_ota');
            if (raw) {
                const o = JSON.parse(raw);
                if (o && o.code) return o;
            }
        } catch (e) {}
        return null;
    }
    function address() {
        try { return (localStorage.getItem('kok_last_address') || '').trim(); } catch (e) { return ''; }
    }

    // ------------------------------------------------------------
    // ΕΛΕΓΧΟΙ
    // ------------------------------------------------------------
    function runChecks() {
        const sel = selected();
        const v = vehicle();
        const rule = VEHICLE_RULES[v];
        const out = [];

        function add(level, title, detail, fix) {
            out.push({ level: level, title: title, detail: detail || '', fix: fix || null });
        }

        if (!sel.length) {
            add('error', 'Δεν έχει επιλεγεί παράβαση',
                'Τσέκαρε τουλάχιστον μία παράβαση για να παραχθεί βεβαίωση.',
                { label: 'Κλείσιμο', action: 'close' });
            return { items: out, sel: sel, vehicle: v, totals: null };
        }

        // --- ΟΤΑ ---
        const o = ota();
        if (!o) {
            add('warn', 'Λείπει ο κωδικός ΟΤΑ',
                'Χωρίς επιλεγμένο δήμο το PDF δεν γράφει κωδικό ΟΤΑ. Συμπλήρωσέ τον από την ενότητα ΟΤΑ.',
                { label: 'Άνοιγμα ΟΤΑ', action: 'ota' });
        } else {
            add('ok', 'Δήμος (ΟΤΑ)', o.name + ' (' + o.code + ')');
        }

        // --- Σημείο ελέγχου ---
        const addr = address();
        if (!addr) {
            add('warn', 'Λείπει το σημείο ελέγχου',
                'Η διεύθυνση στο PDF θα εμφανιστεί ως παύλα. Εντόπισέ την ή γράψέ τη χειρόγραφα μετά την εκτύπωση.',
                { label: 'Άνοιγμα ΟΤΑ / διεύθυνσης', action: 'ota' });
        } else {
            add('ok', 'Σημείο ελέγχου', addr);
        }

        // --- Αντιστοίχιση οχήματος ---
        const conflicts = sel.filter(function (r) { return rule.block.indexOf(r.category) >= 0; });
        if (conflicts.length) {
            add('warn', 'Παραβάσεις άλλου τύπου οχήματος',
                'Με επιλογή «' + rule.label + '» δεν ταιριάζουν: ' +
                conflicts.map(function (r) { return r.name + ' (' + r.category + ')'; }).join(', ') +
                '. Αν βεβαιώνεις για άλλο όχημα, άλλαξε την επιλογή οχήματος.',
                { label: 'Αλλαγή οχήματος', action: 'vehicle' });
        } else {
            add('ok', 'Όχημα', rule.label + ' — όλες οι παραβάσεις ταιριάζουν');
        }

        // --- Ήμισυ ---
        const halfOnes = sel.filter(function (r) {
            return typeof window.isHalfApplied === 'function' && window.isHalfApplied(r);
        });
        if (halfOnes.length) {
            add('info', 'Εφαρμόστηκε ήμισυ προστίμου',
                halfOnes.length + ' παράβαση/παραβάσεις στάθμευσης με ήμισυ για μοτοποδήλατο/μοτοσικλέτα (38§11): ' +
                halfOnes.map(function (r) { return r.name; }).join(', ') + '.');
        }

        // --- Διπλοεγγραφή ίδιου άρθρου ---
        const byArticle = {};
        sel.forEach(function (r) {
            const k = String(r.article || '').trim();
            if (!k) return;
            (byArticle[k] = byArticle[k] || []).push(r);
        });
        Object.keys(byArticle).forEach(function (k) {
            if (byArticle[k].length > 1) {
                add('warn', 'Ίδιο άρθρο σε ' + byArticle[k].length + ' επιλογές',
                    k + ': ' + byArticle[k].map(function (r) { return r.name; }).join(' · ') +
                    '. Έλεγξε μήπως βεβαιώνεται δύο φορές η ίδια παράβαση.',
                    { label: 'Καθαρισμός επιλογών', action: 'clear' });
            }
        });

        // --- Υποτροπές ---
        const recid = sel.filter(function (r) { return r.category === 'υποτροπή'; });
        if (recid.length) {
            add('info', 'Υποτροπή: ' + recid.length + ' εγγραφή/εγγραφές',
                'Η υποτροπή κρίνεται από το ιστορικό εντός πενταετίας, όχι από τη βασική παράβαση της ίδιας βεβαίωσης. ' +
                'Βεβαιώσου ότι η φορά διάπραξης είναι σωστή: ' +
                recid.map(function (r) { return r.name; }).join(', ') + '.',
                { label: 'Υπολογιστής υποτροπής', action: 'recidivism' });
        }

        // --- Ποινικές ---
        const criminal = sel.filter(function (r) { return r.criminal; });
        if (criminal.length) {
            add('warn', 'Πλημμέλημα: ' + criminal.length + ' παράβαση/παραβάσεις',
                criminal.map(function (r) { return r.name + ' (' + r.article + ')'; }).join(', ') +
                '. Απαιτείται σχηματισμός δικογραφίας πέραν της διοικητικής βεβαίωσης.');
        }

        // --- Ακινητοποίηση ---
        let immob = 0;
        const immobNames = [];
        sel.forEach(function (r) {
            const s = sanctions(r);
            if (s.immobilizationDays > 0) { immob += s.immobilizationDays; immobNames.push(r.name); }
        });
        if (immob > 0) {
            add('info', 'Ακινητοποίηση οχήματος',
                immob + ' ημέρες συνολικά (' + immobNames.join(', ') + '). Καταγράφεται ανά παράβαση στο PDF, όχι στη σύνοψη.');
        }

        // --- Σύνολα ---
        let daysLic = 0, daysDoc = 0, life = false, points = 0;
        sel.forEach(function (r) {
            const s = sanctions(r);
            daysLic += s.licenseDays;
            daysDoc += s.documentDays;
            if (s.lifeLicense) life = true;
            points += (r.points || 0);
        });
        const totalFine = (typeof window.calculateTotalFine === 'function')
            ? window.calculateTotalFine(sel) : 0;
        const offloader = (typeof window.calculateOffloaderFine === 'function')
            ? window.calculateOffloaderFine(sel) : 0;

        if (daysDoc > 0) {
            add('info', 'Αφαίρεση στοιχείων κυκλοφορίας',
                daysDoc + ' ημέρες συνολικά. Απαιτείται αφαίρεση άδειας και πινακίδων κυκλοφορίας.');
        }
        if (life) {
            add('warn', 'Δια βίου αφαίρεση άδειας',
                'Προκύπτει από τις επιλεγμένες υποτροπές. Έλεγξε ότι η φορά διάπραξης είναι ακριβής.');
        }
        if (points > 0) {
            add('info', 'Βαθμοί ΣΕΣΟ: ' + points,
                'Άθροισμα βαθμών από τις επιλεγμένες παραβάσεις. Έλεγξε το ισχύον όριο παραπομπής.');
        }
        const uninsured = sel.filter(function (r) { return /ανασφάλιστ/i.test(r.name || ''); });
        if (uninsured.length) {
            add('info', 'Ανασφάλιστο όχημα',
                uninsured.map(function (r) { return r.name; }).join(', ') +
                '. Προβλέπονται πρόσθετες ενέργειες κατά τον ν.489/1976 και το π.δ. 237/1986.');
        }

        add('ok', 'Σύνολο προστίμου', money(totalFine) +
            (offloader > 0 ? ' + ' + money(offloader) + ' υπεύθυνος φόρτωσης' : '') +
            ' · ' + sel.length + ' παραβάσεις');

        return {
            items: out, sel: sel, vehicle: v,
            totals: { fine: totalFine, offloader: offloader, daysLic: daysLic, daysDoc: daysDoc, life: life, points: points }
        };
    }

    function issueCount(rep) {
        return rep.items.filter(function (i) { return i.level === 'warn' || i.level === 'error'; }).length;
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('pfStyles')) return;
        const s = document.createElement('style');
        s.id = 'pfStyles';
        s.textContent = [
            '#pfOverlay{position:fixed;inset:0;z-index:10004;background:rgba(4,21,46,.7);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#pfOverlay.on{display:flex}',
            '#pfOverlay *{box-sizing:border-box}',
            '.pf-card{width:100%;max-width:540px;max-height:94vh;display:flex;flex-direction:column;background:#F1F4F9;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -16px 54px rgba(4,21,46,.5)}',
            '.pf-card.blocked{border-top-color:#DC2626}',
            '.pf-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 58%,#3B1F45);color:#fff}',
            '.pf-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.pf-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.pf-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.pf-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.pf-tools::-webkit-scrollbar{height:7px}',
            '.pf-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.pf-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.pf-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.pf-tool{flex:0 0 auto;height:36px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.pf-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.pf-body{flex:1;overflow-y:auto;padding:14px;scrollbar-width:thin;scrollbar-color:#D9B36C #E3E9F1}',
            '.pf-body::-webkit-scrollbar{width:10px}',
            '.pf-body::-webkit-scrollbar-track{background:#E3E9F1;border-radius:8px}',
            '.pf-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #E3E9F1;background-clip:padding-box}',
            '.pf-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.pf-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px;margin-bottom:12px}',
            '.pf-stat{background:#fff;border:1px solid #DCE4EE;border-radius:12px;padding:10px 11px}',
            '.pf-stat b{display:block;font-size:19px;font-weight:900;line-height:1.15;color:#0B1F3A;font-variant-numeric:tabular-nums}',
            '.pf-stat span{display:block;font-size:9.5px;font-weight:800;letter-spacing:.7px;color:#5B6B80;text-transform:uppercase;margin-top:2px}',
            '.pf-stat.fine b{color:#DC2626}',
            '.pf-stat.warn b{color:#D97706}',
            '.pf-stat.ok b{color:#16A34A}',
            '.pf-banner{border-radius:13px;padding:12px 14px;margin-bottom:12px;font-size:calc(13px * var(--pf-scale,1));line-height:1.5;font-weight:600;border:1px solid}',
            '.pf-banner.clean{background:#ECFDF3;border-color:#A7F3D0;color:#14532D}',
            '.pf-banner.issues{background:#FFFBEB;border-color:#FDE68A;color:#78350F}',
            '.pf-banner.blocked{background:#FEF2F2;border-color:#FECACA;color:#7F1D1D}',
            '.pf-banner b{display:block;font-weight:800;margin-bottom:3px}',
            '.pf-item{display:flex;gap:10px;background:#fff;border:1px solid #DCE4EE;border-left:4px solid #DCE4EE;border-radius:12px;padding:11px 12px;margin-bottom:8px}',
            '.pf-item.ok{border-left-color:#16A34A}',
            '.pf-item.info{border-left-color:#2563EB}',
            '.pf-item.warn{border-left-color:#D97706;background:linear-gradient(100deg,#FFFDF5,#fff 55%)}',
            '.pf-item.error{border-left-color:#DC2626;background:linear-gradient(100deg,#FFF6F6,#fff 55%)}',
            '.pf-mark{flex:0 0 auto;width:24px;height:24px;border-radius:8px;display:grid;place-items:center;font-size:13px;font-weight:900;color:#fff}',
            '.pf-item.ok .pf-mark{background:#16A34A}',
            '.pf-item.info .pf-mark{background:#2563EB}',
            '.pf-item.warn .pf-mark{background:#D97706}',
            '.pf-item.error .pf-mark{background:#DC2626}',
            '.pf-txt{flex:1;min-width:0}',
            '.pf-txt b{display:block;font-size:calc(13.5px * var(--pf-scale,1));font-weight:800;color:#0B1F3A;line-height:1.3}',
            '.pf-txt p{margin:4px 0 0;font-size:calc(12px * var(--pf-scale,1));line-height:1.55;color:#334155}',
            '.pf-fix{margin-top:8px;height:34px;padding:0 12px;border-radius:9px;border:1.5px solid #DCE4EE;background:#F1F4F9;color:#0B1F3A;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer}',
            '.pf-fix:hover{border-color:#D9B36C;background:#FFF7E6}',
            '.pf-empty{text-align:center;color:#5B6B80;font-size:13px;padding:24px 12px;background:#fff;border:2px dashed #DCE4EE;border-radius:14px}',
            '.pf-hint{font-size:11px;color:#5B6B80;line-height:1.5;margin:10px 2px 0}',
            '.pf-foot{display:flex;gap:9px;padding:12px;background:#fff;border-top:1px solid #DCE4EE}',
            '.pf-foot button{flex:1;min-height:50px;border:0;border-radius:13px;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}',
            '.pf-go{background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A}',
            '.pf-go.dz{background:linear-gradient(135deg,#DC2626,#991B1B);color:#fff}',
            '.pf-back{background:#EEF3F9;color:#0B1F3A;border:1.5px solid #DCE4EE!important}',
            '.pf-foot button:disabled{opacity:.4;cursor:not-allowed}',
            '.pf-foot button:active{transform:scale(.98)}',
            '#pfBadge{display:none;align-items:center;gap:5px;margin-left:8px;padding:3px 9px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.3px;cursor:pointer;border:1px solid transparent;white-space:nowrap}',
            '#pfBadge.on{display:inline-flex}',
            '#pfBadge.clean{background:#DCFCE7;color:#166534;border-color:#A7F3D0}',
            '#pfBadge.issues{background:#FEF3C7;color:#92400E;border-color:#FDE68A}',
            '#pfBadge.blocked{background:#FEE2E2;color:#991B1B;border-color:#FECACA}',
            '#pfBadge i{width:6px;height:6px;border-radius:50%;background:currentColor;flex:0 0 auto}'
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
        ov.id = 'pfOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Έλεγχος βεβαίωσης');
        ov.innerHTML =
            '<div class="pf-card" data-pf-card>' +
            '<div class="pf-head"><div><h2>Έλεγχος βεβαίωσης</h2><small>ΠΡΙΝ ΤΗΝ ΕΚΤΥΠΩΣΗ</small></div>' +
            '<button type="button" class="pf-x" data-pf-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="pf-tools">' +
            '<button type="button" class="pf-tool" data-pf-filter></button>' +
            '<button type="button" class="pf-tool" data-pf-smaller>A−</button>' +
            '<button type="button" class="pf-tool" data-pf-bigger>A+</button>' +
            '<button type="button" class="pf-tool" data-pf-refresh>Ανανέωση</button>' +
            '<button type="button" class="pf-tool" data-pf-copy>Αντιγραφή σύνοψης</button>' +
            '<button type="button" class="pf-tool" data-pf-ota>ΟΤΑ / σημείο</button>' +
            '<button type="button" class="pf-tool" data-pf-vehicle>Όχημα</button>' +
            '</div>' +
            '<div class="pf-body" data-pf-body></div>' +
            '<div class="pf-foot">' +
            '<button type="button" class="pf-back" data-pf-close>Πίσω στη λίστα</button>' +
            '<button type="button" class="pf-go" data-pf-go>Συνέχεια στην εκτύπωση</button>' +
            '</div></div>';
        document.body.appendChild(ov);

        els = {
            ov: ov,
            card: ov.querySelector('[data-pf-card]'),
            body: ov.querySelector('[data-pf-body]'),
            go: ov.querySelector('[data-pf-go]'),
            filter: ov.querySelector('[data-pf-filter]')
        };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-pf-close]')) { closePreflight(); return; }
            if (hit('[data-pf-filter]')) { st.onlyIssues = !st.onlyIssues; render(); return; }
            if (hit('[data-pf-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-pf-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-pf-refresh]')) { render(); return; }
            if (hit('[data-pf-copy]')) { copySummary(); return; }
            if (hit('[data-pf-ota]')) { doFix('ota'); return; }
            if (hit('[data-pf-vehicle]')) { doFix('vehicle'); return; }
            const fx = hit('[data-pf-fix]');
            if (fx) { doFix(fx.getAttribute('data-pf-fix')); return; }
            if (hit('[data-pf-go]')) { proceed(); return; }
        });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key === 'Escape') closePreflight();
        });
    }

    function markFor(level) {
        return level === 'ok' ? '✓' : (level === 'info' ? 'i' : (level === 'warn' ? '!' : '✕'));
    }

    function render() {
        build();
        const rep = runChecks();
        lastReport = rep;
        const issues = issueCount(rep);
        const blocked = rep.items.some(function (i) { return i.level === 'error'; });

        els.ov.style.setProperty('--pf-scale', st.scale);
        els.card.classList.toggle('blocked', blocked);
        els.filter.textContent = st.onlyIssues ? 'Μόνο προβλήματα' : 'Όλοι οι έλεγχοι';
        els.filter.classList.toggle('on', st.onlyIssues);
        els.go.disabled = blocked;
        els.go.classList.toggle('dz', issues > 0 && !blocked);
        els.go.textContent = blocked ? 'Δεν μπορεί να εκτυπωθεί'
            : (issues > 0 ? 'Εκτύπωση παρά τις επισημάνσεις' : 'Συνέχεια στην εκτύπωση');

        let html = '';
        if (rep.totals) {
            const t = rep.totals;
            html += '<div class="pf-sum">' +
                '<div class="pf-stat fine"><b>' + money(t.fine) + '</b><span>Πρόστιμο</span></div>' +
                (t.offloader > 0 ? '<div class="pf-stat warn"><b>+' + money(t.offloader) + '</b><span>Υπεύθ. φόρτωσης</span></div>' : '') +
                '<div class="pf-stat"><b>' + (t.life ? 'Δια βίου' : t.daysLic) + '</b><span>' + (t.life ? 'Άδεια' : 'Ημέρες άδειας') + '</span></div>' +
                '<div class="pf-stat"><b>' + t.daysDoc + '</b><span>Ημέρες στοιχείων</span></div>' +
                '<div class="pf-stat"><b>' + t.points + '</b><span>Βαθμοί ΣΕΣΟ</span></div>' +
                '<div class="pf-stat ' + (issues ? 'warn' : 'ok') + '"><b>' + issues + '</b><span>Επισημάνσεις</span></div>' +
                '</div>';
        }

        if (blocked) {
            html += '<div class="pf-banner blocked"><b>Δεν υπάρχει κάτι να εκτυπωθεί</b>Επίλεξε τουλάχιστον μία παράβαση και ξανατρέξε τον έλεγχο.</div>';
        } else if (issues) {
            html += '<div class="pf-banner issues"><b>' + issues + ' επισήμανση/επισημάνσεις</b>Δεν εμποδίζουν την εκτύπωση. Διόρθωσέ τις ή προχώρα knowing ότι το PDF θα έχει τα κενά.</div>';
        } else {
            html += '<div class="pf-banner clean"><b>Έτοιμο για εκτύπωση</b>ΟΤΑ, σημείο ελέγχου και αντιστοίχιση οχήματος είναι συμπληρωμένα.</div>';
        }

        const items = rep.items.filter(function (i) {
            return st.onlyIssues ? (i.level === 'warn' || i.level === 'error') : true;
        });

        if (!items.length) {
            html += '<div class="pf-empty">Καμία επισήμανση. Όλοι οι έλεγχοι πέρασαν.</div>';
        } else {
            html += items.map(function (i) {
                return '<div class="pf-item ' + i.level + '">' +
                    '<span class="pf-mark">' + markFor(i.level) + '</span>' +
                    '<div class="pf-txt"><b>' + esc(i.title) + '</b>' +
                    (i.detail ? '<p>' + esc(i.detail) + '</p>' : '') +
                    (i.fix ? '<button type="button" class="pf-fix" data-pf-fix="' + esc(i.fix.action) + '">' + esc(i.fix.label) + '</button>' : '') +
                    '</div></div>';
            }).join('');
        }

        html += '<p class="pf-hint">Ο έλεγχος αφορά την πληρότητα και τη συνοχή των επιλογών, όχι την ορθότητα της νομικής κρίσης. Η ευθύνη της βεβαίωσης παραμένει στον βεβαιούντα.</p>';
        els.body.innerHTML = html;
        paintBadge();
    }

    // ------------------------------------------------------------
    // ΕΝΕΡΓΕΙΕΣ
    // ------------------------------------------------------------
    function doFix(action) {
        if (action === 'close') { closePreflight(); return; }
        if (action === 'clear') {
            if (window.confirm('Καθαρισμός όλων των επιλεγμένων παραβάσεων;')) {
                if (typeof window.clearSelection === 'function') window.clearSelection();
                render();
            }
            return;
        }
        if (action === 'ota') {
            closePreflight();
            const sec = document.getElementById('otaSection');
            if (sec && !sec.classList.contains('open') && typeof window.toggleOtaSection === 'function') window.toggleOtaSection();
            setTimeout(function () {
                if (sec) { try { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
                const inp = document.getElementById('otaSearchInput');
                if (inp) inp.focus();
            }, 220);
            return;
        }
        if (action === 'vehicle') {
            closePreflight();
            const bar = document.getElementById('kokVehicleBar');
            if (bar) {
                try { bar.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
                bar.style.transition = 'box-shadow .3s';
                bar.style.boxShadow = '0 0 0 3px #D9B36C';
                setTimeout(function () { bar.style.boxShadow = ''; }, 1600);
            }
            return;
        }
        if (action === 'recidivism') {
            closePreflight();
            if (typeof window.openRecidivism === 'function') setTimeout(window.openRecidivism, 200);
            return;
        }
    }

    function copySummary() {
        const rep = lastReport || runChecks();
        const lines = [];
        lines.push('ΕΛΕΓΧΟΣ ΒΕΒΑΙΩΣΗΣ — ΚΟΚ Τσέπης');
        lines.push(new Date().toLocaleString('el-GR'));
        if (rep.totals) {
            lines.push('Πρόστιμο: ' + money(rep.totals.fine) +
                (rep.totals.offloader > 0 ? ' (+ ' + money(rep.totals.offloader) + ' υπεύθ. φόρτωσης)' : ''));
            lines.push('Άδεια: ' + (rep.totals.life ? 'δια βίου' : rep.totals.daysLic + ' ημέρες') +
                ' · Στοιχεία: ' + rep.totals.daysDoc + ' ημέρες · ΣΕΣΟ: ' + rep.totals.points);
        }
        lines.push('Όχημα: ' + VEHICLE_RULES[rep.vehicle].label + ' · Παραβάσεις: ' + rep.sel.length);
        lines.push('');
        rep.items.forEach(function (i) {
            const tag = i.level === 'ok' ? '[OK]' : (i.level === 'info' ? '[i]' : (i.level === 'warn' ? '[!]' : '[X]'));
            lines.push(tag + ' ' + i.title + (i.detail ? ' — ' + i.detail : ''));
        });
        const text = lines.join('\n');
        try {
            navigator.clipboard.writeText(text).then(function () {
                if (typeof showToast === 'function') showToast('Η σύνοψη αντιγράφηκε.');
            }).catch(function () {
                window.prompt('Αντιγραφή χειροκίνητα:', text);
            });
        } catch (e) {
            window.prompt('Αντιγραφή χειροκίνητα:', text);
        }
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openPreflight() {
        build();
        bypass = false;
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
    }

    function closePreflight() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
        bypass = false;
    }

    function proceed() {
        const rep = lastReport || runChecks();
        if (rep.items.some(function (i) { return i.level === 'error'; })) return;
        bypass = true;
        closePreflight();
        setTimeout(function () {
            try {
                if (typeof originalExport === 'function') originalExport();
                else if (typeof window.exportSelectedToPDF === 'function') window.exportSelectedToPDF();
            } catch (e) {
                console.warn('preflight export:', e);
            }
            bypass = false;
        }, 160);
    }

    // ------------------------------------------------------------
    // ΠΑΡΕΜΒΑΣΗ ΣΤΗΝ ΕΚΤΥΠΩΣΗ
    // ------------------------------------------------------------
    function hookExport() {
        if (hooked) return;
        if (typeof window.exportSelectedToPDF !== 'function') return;
        originalExport = window.exportSelectedToPDF;
        hooked = true;
        window.exportSelectedToPDF = function () {
            if (bypass) { bypass = false; return originalExport(); }
            const rep = runChecks();
            if (!rep.sel.length) return originalExport();
            if (issueCount(rep) === 0) return originalExport();
            openPreflight();
        };
    }

    // ------------------------------------------------------------
    // BADGE ΣΤΟ FOOTER ΕΠΙΛΟΓΗΣ
    // ------------------------------------------------------------
    function mountBadge() {
        if (document.getElementById('pfBadge')) return;
        const footer = document.getElementById('selectionFooter');
        if (!footer) return;
        const host = footer.querySelector('#selectedCount');
        const badge = document.createElement('span');
        badge.id = 'pfBadge';
        badge.setAttribute('role', 'button');
        badge.setAttribute('tabindex', '0');
        badge.title = 'Έλεγχος βεβαίωσης πριν την εκτύπωση';
        badge.innerHTML = '<i></i><span data-pf-badge-text></span>';
        badge.addEventListener('click', openPreflight);
        badge.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPreflight(); }
        });
        if (host && host.parentNode) host.parentNode.insertBefore(badge, host.nextSibling);
        else footer.appendChild(badge);
    }

    function paintBadge() {
        const badge = document.getElementById('pfBadge');
        if (!badge) return;
        const rep = lastReport || runChecks();
        const txt = badge.querySelector('[data-pf-badge-text]');
        if (!rep.sel.length) {
            badge.className = '';
            badge.classList.remove('on');
            return;
        }
        const issues = issueCount(rep);
        const blocked = rep.items.some(function (i) { return i.level === 'error'; });
        badge.className = 'on ' + (blocked ? 'blocked' : (issues ? 'issues' : 'clean'));
        if (txt) txt.textContent = blocked ? 'Χωρίς παραβάσεις' : (issues ? issues + ' επισήμανση' + (issues > 1 ? 'εις' : '') : 'Έτοιμο');
    }

    function refreshBadge() {
        const footer = document.getElementById('selectionFooter');
        if (!footer || !footer.classList.contains('show')) {
            const badge = document.getElementById('pfBadge');
            if (badge) badge.classList.remove('on');
            return;
        }
        lastReport = runChecks();
        paintBadge();
    }

    // ------------------------------------------------------------
    // ΚΟΥΜΠΙ ΣΤΟ ΜΕΝΟΥ + QUICK ACTION
    // ------------------------------------------------------------
    function mountRow() {
        if (document.getElementById('pfMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'pfMenuBtn';
        btn.setAttribute('onclick', 'openPreflight()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>' +
            '<span>Έλεγχος βεβαίωσης</span>';
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows.length; i++) {
            if (/Υπολογιστής|Ειδοποιήσεις|Οδηγός χρήσης/.test(rows[i].textContent || '')) {
                sheet.insertBefore(btn, rows[i]);
                placed = true;
                break;
            }
        }
        if (!placed) sheet.appendChild(btn);
    }

    function init() {
        styles();
        mountRow();
        mountBadge();
        hookExport();

        const obs = new MutationObserver(function () { refreshBadge(); });
        const footer = document.getElementById('selectionFooter');
        if (footer) obs.observe(footer, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });

        document.addEventListener('click', function () { setTimeout(function () { hookExport(); refreshBadge(); }, 60); });
        setTimeout(function () { hookExport(); refreshBadge(); }, 600);

        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            if (q === 'check' || h === 'check') {
                u.searchParams.delete('quick');
                u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(openPreflight, 500);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 300);

    window.openPreflight = openPreflight;
    window.closePreflight = closePreflight;
    window.preflightReport = runChecks;
})();