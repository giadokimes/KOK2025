// ============================================================
// preflight.js — Έλεγχος πριν φύγεις από το σημείο (v2, final)
// ΔΕΝ χρησιμοποιεί MutationObserver. Ενημερώνεται μέσω hook στο
// updateSelectionUI/render του app.js — μηδέν βρόχος ανανέωσης.
// Δεν παρεμβαίνει στην εκτύπωση: το PDF είναι πληροφοριακό.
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
    let pending = false;

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(s);
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function fmtMoney(n) {
        if (typeof window.money === 'function') return window.money(n);
        return (Math.round(Number(n) * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
    }
    function setHtml(el, html) {
        if (!el || el.__pfH === html) return;
        el.__pfH = html;
        el.innerHTML = html;
    }
    function setCls(el, cls) {
        if (!el || el.__pfC === cls) return;
        el.__pfC = cls;
        el.className = cls;
    }
    function setTxt(el, txt) {
        if (!el || el.__pfT === txt) return;
        el.__pfT = txt;
        el.textContent = txt;
    }

    function vehicleKey() {
        try { if (typeof currentVehicle !== 'undefined' && VEHICLE_RULES[currentVehicle]) return currentVehicle; } catch (e) {}
        try { const v = localStorage.getItem('kok_vehicle'); if (VEHICLE_RULES[v]) return v; } catch (e) {}
        return 'car';
    }
    function selected() {
        try {
            if (typeof data === 'undefined' || !Array.isArray(data)) return [];
            if (typeof selectedIds === 'undefined' || !selectedIds) return [];
            return data.filter(function (v) { return selectedIds.has(v.id); });
        } catch (e) { return []; }
    }
    function sanctionsOf(v) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(v.suspend);
        return { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false, notes: [] };
    }
    function otaNow() {
        try { if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) return selectedOta; } catch (e) {}
        try { const o = JSON.parse(localStorage.getItem('kok_selected_ota') || 'null'); if (o && o.code) return o; } catch (e) {}
        return null;
    }
    function addressNow() {
        try { return (localStorage.getItem('kok_last_address') || '').trim(); } catch (e) { return ''; }
    }
    function toast(m) { if (typeof window.showToast === 'function') window.showToast(m); }

    // ------------------------------------------------------------
    // ΕΛΕΓΧΟΙ — «πριν φύγεις», όχι «πριν τυπώσεις»
    // ------------------------------------------------------------
    function runChecks() {
        const sel = selected();
        const vk = vehicleKey();
        const rule = VEHICLE_RULES[vk];
        const items = [];
        function add(level, title, detail, fix) {
            items.push({ level: level, title: title, detail: detail || '', fix: fix || null });
        }

        if (!sel.length) {
            add('info', 'Καμία επιλεγμένη παράβαση',
                'Πρόσθεσε παραβάσεις με το «+» για να δεις τι χρειάζεται πριν φύγεις από το σημείο.');
            return { items: items, sel: sel, vehicle: vk, totals: null };
        }

        // Πλημμελήματα
        const criminal = sel.filter(function (v) { return v.criminal; });
        if (criminal.length) {
            add('warn', 'Πλημμέλημα — χρειάζεται δικογραφία',
                criminal.map(function (v) { return v.name + ' (' + v.article + ')'; }).join(' · ') +
                '. Πέραν της διοικητικής βεβαίωσης απαιτείται σχηματισμός δικογραφίας.');
        }

        // Αφαίρεση στοιχείων κυκλοφορίας
        let daysDoc = 0, daysLic = 0, immob = 0, life = false, points = 0;
        const docNames = [], immobNames = [];
        sel.forEach(function (v) {
            const s = sanctionsOf(v);
            daysLic += s.licenseDays;
            daysDoc += s.documentDays;
            immob += s.immobilizationDays;
            if (s.lifeLicense) life = true;
            points += (v.points || 0);
            if (s.documentDays > 0) docNames.push(v.name);
            if (s.immobilizationDays > 0) immobNames.push(v.name);
        });

        if (daysDoc > 0) {
            add('warn', 'Αφαίρεση στοιχείων — πάρε τα τώρα',
                daysDoc + ' ημέρες συνολικά (' + docNames.join(', ') +
                '). Αφαίρεσε άδεια κυκλοφορίας και πινακίδες στο σημείο, όχι αργότερα.');
        }
        if (daysLic > 0 || life) {
            add('warn', life ? 'Δια βίου αφαίρεση άδειας' : 'Αφαίρεση άδειας οδήγησης',
                (life ? 'Δια βίου' : daysLic + ' ημέρες') +
                '. Πάρε το δίπλωμα στο σημείο και επιβεβαίωσε ότι η φορά διάπραξης είναι σωστή.');
        }
        if (immob > 0) {
            add('info', 'Ακινητοποίηση οχήματος',
                immob + ' ημέρες (' + immobNames.join(', ') + '). Κατέγραψε τη θέση ακινητοποίησης.');
        }
        if (points > 0) {
            add('info', 'Βαθμοί ΣΕΣΟ: ' + points,
                'Άθροισμα από τις επιλεγμένες παραβάσεις. Έλεγξε το ισχύον όριο παραπομπής.');
        }

        // Ανασφάλιστο
        const uninsured = sel.filter(function (v) { return /ανασφάλιστ/i.test(v.name || ''); });
        if (uninsured.length) {
            add('info', 'Ανασφάλιστο όχημα',
                uninsured.map(function (v) { return v.name; }).join(', ') +
                '. Πρόσθετες ενέργειες κατά τον ν.489/1976 και το π.δ. 237/1986.');
        }

        // Διπλοεγγραφή ίδιου άρθρου
        const byArt = {};
        sel.forEach(function (v) {
            const k = String(v.article || '').trim();
            if (!k) return;
            (byArt[k] = byArt[k] || []).push(v);
        });
        Object.keys(byArt).forEach(function (k) {
            if (byArt[k].length > 1) {
                add('warn', 'Ίδιο άρθρο σε ' + byArt[k].length + ' επιλογές',
                    k + ': ' + byArt[k].map(function (v) { return v.name; }).join(' · ') +
                    '. Έλεγξε μήπως βεβαιώνεται δύο φορές η ίδια παράβαση.');
            }
        });

        // Υποτροπές
        const recid = sel.filter(function (v) { return v.category === 'υποτροπή'; });
        if (recid.length) {
            add('info', 'Υποτροπή — επιβεβαίωσε ιστορικό',
                recid.map(function (v) { return v.name; }).join(' · ') +
                '. Η υποτροπή κρίνεται εντός πενταετίας από την τελευταία παράβαση.',
                { label: 'Υπολογιστής υποτροπής', action: 'recidivism' });
        }

        // Αντιστοίχιση οχήματος
        const conflicts = sel.filter(function (v) { return rule.block.indexOf(v.category) >= 0; });
        if (conflicts.length) {
            add('warn', 'Παραβάσεις άλλου τύπου οχήματος',
                'Με «' + rule.label + '» δεν ταιριάζουν: ' +
                conflicts.map(function (v) { return v.name; }).join(', ') + '.',
                { label: 'Αλλαγή οχήματος', action: 'vehicle' });
        }

        // Ήμισυ
        const halfOnes = sel.filter(function (v) {
            return typeof window.isHalfApplied === 'function' && window.isHalfApplied(v);
        });
        if (halfOnes.length) {
            add('info', 'Εφαρμόστηκε ήμισυ προστίμου',
                halfOnes.length + ' παράβαση/παραβάσεις με ήμισυ για μοτοποδήλατο/μοτοσικλέτα (38§11). Οι αφαιρέσεις δεν υποδιπλασιάζονται.');
        }

        // Στοιχεία για τη σύνοψη (δευτερεύοντα — το έντυπο είναι χειρόγραφο)
        const o = otaNow(), a = addressNow();
        if (!o || !a) {
            const missing = [!o ? 'δήμος (ΟΤΑ)' : null, !a ? 'σημείο ελέγχου' : null].filter(Boolean).join(' και ');
            add('info', 'Λείπει ' + missing,
                'Χρειάζεται μόνο για τη σύνοψη/PDF. Το επίσημο έντυπο συμπληρώνεται χειρόγραφα.',
                { label: 'Συμπλήρωση', action: 'place' });
        }

        const totalFine = (typeof window.calculateTotalFine === 'function') ? window.calculateTotalFine(sel) : 0;
        const offloader = (typeof window.calculateOffloaderFine === 'function') ? window.calculateOffloaderFine(sel) : 0;

        add('ok', 'Σύνολο κατά 107§9', fmtMoney(totalFine) +
            (offloader > 0 ? ' + ' + fmtMoney(offloader) + ' υπεύθυνος φόρτωσης' : '') +
            ' · ' + sel.length + ' παραβάσεις');

        return {
            items: items, sel: sel, vehicle: vk,
            totals: { fine: totalFine, offloader: offloader, daysLic: daysLic, daysDoc: daysDoc, immob: immob, life: life, points: points }
        };
    }

    function issueCount(rep) {
        return rep.items.filter(function (i) { return i.level === 'warn'; }).length;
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
            '.pf-card{width:100%;max-width:560px;max-height:92vh;display:flex;flex-direction:column;background:var(--bg,#f4f7fb);border-top:4px solid var(--gold,#D9B36C);border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -16px 54px rgba(4,21,46,.5)}',
            '.pf-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 58%,#3B1F45);color:#fff}',
            '.pf-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.pf-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.pf-x{margin-left:auto;flex:0 0 auto;width:40px;height:40px;border-radius:11px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:16px;cursor:pointer}',
            '.pf-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.pf-tools::-webkit-scrollbar{height:7px}',
            '.pf-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.pf-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.pf-tool{flex:0 0 auto;height:40px;padding:0 13px;border-radius:10px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.pf-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.pf-body{flex:1;overflow-y:auto;padding:14px;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(0,0,0,.07)}',
            '.pf-body::-webkit-scrollbar{width:11px}',
            '.pf-body::-webkit-scrollbar-track{background:rgba(0,0,0,.06);border-radius:8px}',
            '.pf-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid transparent;background-clip:padding-box}',
            '.pf-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(102px,1fr));gap:8px;margin-bottom:12px}',
            '.pf-stat{background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-top:3px solid var(--border,rgba(0,0,0,.08));border-radius:12px;padding:10px 11px}',
            '.pf-stat b{display:block;font-size:19px;font-weight:900;line-height:1.15;color:var(--text,#0B1F3A);font-variant-numeric:tabular-nums}',
            '.pf-stat span{display:block;font-size:9px;font-weight:800;letter-spacing:.6px;color:var(--text2,#5B6B80);text-transform:uppercase;margin-top:3px}',
            '.pf-stat.fine{border-top-color:var(--red,#dc2626)}.pf-stat.fine b{color:var(--red,#dc2626)}',
            '.pf-stat.warn{border-top-color:var(--orange,#F59E0B)}.pf-stat.warn b{color:var(--orange-dark,#f97316)}',
            '.pf-stat.ok{border-top-color:var(--green,#22C55E)}',
            '.pf-banner{border-radius:13px;padding:13px 14px;margin-bottom:12px;font-size:calc(13px * var(--pf-scale,1));line-height:1.55;font-weight:600;border:1px solid}',
            '.pf-banner.clean{background:rgba(34,197,94,.12);border-color:rgba(34,197,94,.4);color:var(--text,#14532D)}',
            '.pf-banner.issues{background:rgba(245,158,11,.12);border-color:rgba(245,158,11,.4);color:var(--text,#78350F)}',
            '.pf-banner.empty{background:var(--surface2,rgba(0,0,0,.04));border-color:var(--border,rgba(0,0,0,.08));color:var(--text2,#475569)}',
            '.pf-banner b{display:block;font-weight:800;margin-bottom:3px}',
            '.pf-item{display:flex;gap:10px;background:var(--bg2,#fff);border:1px solid var(--border,rgba(0,0,0,.08));border-left:4px solid var(--border,rgba(0,0,0,.08));border-radius:12px;padding:11px 12px;margin-bottom:8px}',
            '.pf-item.ok{border-left-color:var(--green,#22C55E)}',
            '.pf-item.info{border-left-color:var(--blue,#1E5AA8)}',
            '.pf-item.warn{border-left-color:var(--orange,#F59E0B)}',
            '.pf-mark{flex:0 0 auto;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-size:13px;font-weight:900;color:#fff}',
            '.pf-item.ok .pf-mark{background:#16A34A}',
            '.pf-item.info .pf-mark{background:#2563EB}',
            '.pf-item.warn .pf-mark{background:#D97706}',
            '.pf-txt{flex:1;min-width:0}',
            '.pf-txt b{display:block;font-size:calc(13.5px * var(--pf-scale,1));font-weight:800;color:var(--text,#0B1F3A);line-height:1.3}',
            '.pf-txt p{margin:4px 0 0;font-size:calc(12.5px * var(--pf-scale,1));line-height:1.55;color:var(--text2,#334155)}',
            '.pf-fix{margin-top:9px;min-height:40px;padding:0 14px;border-radius:10px;border:1.5px solid var(--border,rgba(0,0,0,.1));background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0B1F3A);font:inherit;font-size:12px;font-weight:800;cursor:pointer}',
            '.pf-empty{text-align:center;color:var(--text2,#5B6B80);font-size:13px;padding:24px 14px;background:var(--bg2,#fff);border:2px dashed var(--border,rgba(0,0,0,.1));border-radius:14px}',
            '.pf-hint{font-size:11.5px;color:var(--text2,#5B6B80);line-height:1.55;margin:12px 2px 0}',
            '.pf-foot{display:flex;gap:9px;padding:12px;background:var(--bg2,#fff);border-top:1px solid var(--border,rgba(0,0,0,.08))}',
            '.pf-foot button{flex:1;min-height:50px;border:0;border-radius:13px;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}',
            '.pf-close{background:var(--surface2,rgba(0,0,0,.04));color:var(--text,#0B1F3A);border:1.5px solid var(--border,rgba(0,0,0,.1))!important}',
            '.pf-copy{background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A}',
            '#pfBadge{display:none;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.3px;cursor:pointer;border:1px solid transparent;white-space:nowrap;font-family:inherit}',
            '#pfBadge.on{display:inline-flex}',
            '#pfBadge.clean{background:rgba(34,197,94,.16);color:var(--text,#166534);border-color:rgba(34,197,94,.45)}',
            '#pfBadge.issues{background:rgba(245,158,11,.18);color:var(--text,#92400E);border-color:rgba(245,158,11,.5)}',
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
        ov.setAttribute('aria-label', 'Έλεγχος πριν φύγεις από το σημείο');
        ov.innerHTML =
            '<div class="pf-card">' +
            '<div class="pf-head"><div><h2>Πριν φύγεις από το σημείο</h2><small>ΤΙ ΠΡΕΠΕΙ ΝΑ ΕΧΕΙΣ ΚΑΝΕΙ</small></div>' +
            '<button type="button" class="pf-x" data-pf-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="pf-tools">' +
            '<button type="button" class="pf-tool" data-pf-filter></button>' +
            '<button type="button" class="pf-tool" data-pf-smaller>A−</button>' +
            '<button type="button" class="pf-tool" data-pf-bigger>A+</button>' +
            '<button type="button" class="pf-tool" data-pf-refresh>Ανανέωση</button>' +
            '<button type="button" class="pf-tool" data-pf-place>ΟΤΑ / σημείο</button>' +
            '<button type="button" class="pf-tool" data-pf-vehicle>Όχημα</button>' +
            '</div>' +
            '<div class="pf-body" data-pf-body></div>' +
            '<div class="pf-foot">' +
            '<button type="button" class="pf-close" data-pf-close>Κλείσιμο</button>' +
            '<button type="button" class="pf-copy" data-pf-copy>Αντιγραφή σύνοψης</button>' +
            '</div></div>';
        document.body.appendChild(ov);
        els = { ov: ov, body: ov.querySelector('[data-pf-body]'), filter: ov.querySelector('[data-pf-filter]') };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-pf-close]')) { closePreflight(); return; }
            if (hit('[data-pf-filter]')) { st.onlyIssues = !st.onlyIssues; render(); return; }
            if (hit('[data-pf-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-pf-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-pf-refresh]')) { render(); return; }
            if (hit('[data-pf-copy]')) { copySummary(); return; }
            if (hit('[data-pf-place]')) { doFix('place'); return; }
            if (hit('[data-pf-vehicle]')) { doFix('vehicle'); return; }
            const fx = hit('[data-pf-fix]');
            if (fx) doFix(fx.getAttribute('data-pf-fix'));
        });

        document.addEventListener('keydown', function (e) {
            if (els.ov.classList.contains('on') && e.key === 'Escape') closePreflight();
        });
    }

    function markFor(level) { return level === 'ok' ? '✓' : level === 'info' ? 'i' : '!'; }

    function render() {
        build();
        const rep = runChecks();
        lastReport = rep;
        const issues = issueCount(rep);

        els.ov.style.setProperty('--pf-scale', st.scale);
        setTxt(els.filter, st.onlyIssues ? 'Μόνο εκκρεμότητες' : 'Όλοι οι έλεγχοι');
        els.filter.classList.toggle('on', st.onlyIssues);

        let html = '';
        if (rep.totals) {
            const t = rep.totals;
            html += '<div class="pf-sum">' +
                '<div class="pf-stat fine"><b>' + fmtMoney(t.fine) + '</b><span>Πρόστιμο</span></div>' +
                (t.offloader > 0 ? '<div class="pf-stat warn"><b>+' + fmtMoney(t.offloader) + '</b><span>Φόρτωση</span></div>' : '') +
                '<div class="pf-stat"><b>' + (t.life ? 'Δια βίου' : t.daysLic) + '</b><span>' + (t.life ? 'Άδεια' : 'Ημ. άδειας') + '</span></div>' +
                '<div class="pf-stat"><b>' + t.daysDoc + '</b><span>Ημ. στοιχείων</span></div>' +
                '<div class="pf-stat"><b>' + t.points + '</b><span>ΣΕΣΟ</span></div>' +
                '<div class="pf-stat ' + (issues ? 'warn' : 'ok') + '"><b>' + issues + '</b><span>Εκκρεμότητες</span></div>' +
                '</div>';
        }

        if (!rep.sel.length) {
            html += '<div class="pf-banner empty"><b>Καμία παράβαση επιλεγμένη</b>Πρόσθεσε με το «+» στις κάρτες για να δεις τι χρειάζεται πριν φύγεις.</div>';
        } else if (issues) {
            html += '<div class="pf-banner issues"><b>' + issues + ' ενέργεια/ενέργειες στο σημείο</b>Αφορούν πράξεις που γίνονται τώρα — αφαίρεση διπλώματος, πινακίδων, δικογραφία. Δεν εμποδίζουν την εκτύπωση.</div>';
        } else {
            html += '<div class="pf-banner clean"><b>Δεν εκκρεμεί ενέργεια στο σημείο</b>Οι αφαιρέσεις και οι λοιπές υποχρεώσεις καλύπτονται από τις επιλεγμένες παραβάσεις.</div>';
        }

        const items = rep.items.filter(function (i) { return st.onlyIssues ? i.level === 'warn' : true; });
        if (!items.length) {
            html += '<div class="pf-empty">Καμία εκκρεμότητα. Όλοι οι έλεγχοι πέρασαν.</div>';
        } else {
            html += items.map(function (i) {
                return '<div class="pf-item ' + i.level + '"><span class="pf-mark">' + markFor(i.level) + '</span>' +
                    '<div class="pf-txt"><b>' + esc(i.title) + '</b>' +
                    (i.detail ? '<p>' + esc(i.detail) + '</p>' : '') +
                    (i.fix ? '<button type="button" class="pf-fix" data-pf-fix="' + esc(i.fix.action) + '">' + esc(i.fix.label) + '</button>' : '') +
                    '</div></div>';
            }).join('');
        }

        html += '<p class="pf-hint">Ο έλεγχος αφορά τις ενέργειες στο σημείο και τη συνοχή των επιλογών, όχι την ορθότητα της νομικής κρίσης. Το επίσημο έντυπο συμπληρώνεται χειρόγραφα· η ευθύνη της βεβαίωσης παραμένει στον βεβαιούντα.</p>';
        setHtml(els.body, html);
        paintBadge();
    }

    // ------------------------------------------------------------
    // ΕΝΕΡΓΕΙΕΣ
    // ------------------------------------------------------------
    function doFix(action) {
        if (action === 'place') {
            closePreflight();
            setTimeout(function () {
                if (typeof window.klOpenPlace === 'function') { window.klOpenPlace(); return; }
                const sec = document.getElementById('otaSection');
                if (sec) {
                    if (!sec.classList.contains('open')) sec.classList.add('open');
                    try { sec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
                    const inp = document.getElementById('otaSearchInput');
                    if (inp) inp.focus();
                }
            }, 180);
            return;
        }
        if (action === 'vehicle') {
            closePreflight();
            setTimeout(function () {
                if (typeof window.klOpenVehicle === 'function') { window.klOpenVehicle(); return; }
                const bar = document.getElementById('kokVehicleBar');
                if (bar) { try { bar.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
            }, 180);
            return;
        }
        if (action === 'recidivism') {
            closePreflight();
            if (typeof window.openRecidivism === 'function') setTimeout(window.openRecidivism, 200);
        }
    }

    function copySummary() {
        const rep = lastReport || runChecks();
        if (!rep.sel.length) { toast('Δεν έχει επιλεγεί παράβαση.'); return; }
        const o = otaNow(), a = addressNow();
        const lines = [];
        lines.push('ΣΥΝΟΨΗ ΕΛΕΓΧΟΥ — ΚΟΚ Τσέπης');
        lines.push(new Date().toLocaleString('el-GR'));
        lines.push('Όχημα: ' + VEHICLE_RULES[rep.vehicle].label);
        if (o) lines.push('Δήμος: ' + o.name + ' (' + o.code + ')');
        if (a) lines.push('Σημείο: ' + a);
        if (rep.totals) {
            const t = rep.totals;
            lines.push('Σύνολο 107§9: ' + fmtMoney(t.fine) + (t.offloader > 0 ? ' + ' + fmtMoney(t.offloader) + ' φόρτωση' : ''));
            lines.push('Άδεια: ' + (t.life ? 'δια βίου' : t.daysLic + ' ημ.') + ' · Στοιχεία: ' + t.daysDoc + ' ημ. · ΣΕΣΟ: ' + t.points);
        }
        lines.push('');
        rep.sel.forEach(function (v, i) {
            const fine = (typeof window.effectiveFine === 'function') ? window.effectiveFine(v) : v.fine;
            lines.push((i + 1) + '. ' + v.article + ' · ' + v.name + ' · ' +
                (typeof fine === 'number' ? fmtMoney(fine) : String(fine)) +
                (v.suspend && v.suspend !== '-' ? ' · ' + v.suspend : ''));
        });
        const warns = rep.items.filter(function (i) { return i.level === 'warn'; });
        if (warns.length) {
            lines.push('');
            lines.push('ΕΚΚΡΕΜΕΙ ΣΤΟ ΣΗΜΕΙΟ:');
            warns.forEach(function (w) { lines.push('! ' + w.title + (w.detail ? ' — ' + w.detail : '')); });
        }
        const text = lines.join('\n');
        try {
            navigator.clipboard.writeText(text).then(function () { toast('Αντιγράφηκε η σύνοψη.'); })
                .catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    // ------------------------------------------------------------
    // BADGE — χωρίς MutationObserver
    // ------------------------------------------------------------
    function mountBadge() {
        if (document.getElementById('pfBadge')) return;
        const footer = document.getElementById('selectionFooter');
        if (!footer) return;
        const badge = document.createElement('span');
        badge.id = 'pfBadge';
        badge.setAttribute('role', 'button');
        badge.setAttribute('tabindex', '0');
        badge.title = 'Πριν φύγεις από το σημείο';
        badge.innerHTML = '<i></i><span data-pf-badge-text></span>';
        badge.addEventListener('click', openPreflight);
        badge.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPreflight(); }
        });
        const host = footer.querySelector('.info') || footer;
        host.appendChild(badge);
    }

    function paintBadge() {
        const badge = document.getElementById('pfBadge');
        if (!badge) return;
        const footer = document.getElementById('selectionFooter');
        const visible = footer && footer.classList.contains('show');
        const rep = lastReport || runChecks();
        const txt = badge.querySelector('[data-pf-badge-text]');

        if (!visible || !rep.sel.length) {
            setCls(badge, '');
            return;
        }
        const issues = issueCount(rep);
        setCls(badge, 'on ' + (issues ? 'issues' : 'clean'));
        setTxt(txt, issues ? issues + (issues === 1 ? ' εκκρεμότητα' : ' εκκρεμότητες') : 'Έτοιμο');
    }

    function refreshBadge() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () {
            pending = false;
            try {
                mountBadge();
                lastReport = runChecks();
                paintBadge();
            } catch (e) { /* never throw into host */ }
        });
    }

    // ------------------------------------------------------------
    // HOOKS — αντικαθιστούν τον observer
    // ------------------------------------------------------------
    function hookHost() {
        if (typeof window.updateSelectionUI === 'function' && !window.updateSelectionUI.__pf) {
            const orig = window.updateSelectionUI;
            const wrapped = function () {
                const r = orig.apply(this, arguments);
                refreshBadge();
                return r;
            };
            wrapped.__pf = true;
            window.updateSelectionUI = wrapped;
        }
        if (typeof window.render === 'function' && !window.render.__pf) {
            const orig = window.render;
            const wrapped = function () {
                const r = orig.apply(this, arguments);
                refreshBadge();
                return r;
            };
            wrapped.__pf = true;
            window.render = wrapped;
        }
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openPreflight() {
        build();
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
    }

    function closePreflight() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
    }

    // ------------------------------------------------------------
    // ΜΕΝΟΥ + QUICK ACTION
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
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:22px;height:22px"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>' +
            '<span>Πριν φύγεις από το σημείο</span>';
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows.length; i++) {
            if (/Υπολογιστής|Ειδοποιήσεις|Οδηγός χρήσης/.test(rows[i].textContent || '')) {
                sheet.insertBefore(btn, rows[i]); placed = true; break;
            }
        }
        if (!placed) sheet.appendChild(btn);
    }

    function init() {
        styles();
        mountRow();
        mountBadge();
        hookHost();
        refreshBadge();
        setTimeout(function () { hookHost(); refreshBadge(); }, 700);
        setTimeout(function () { hookHost(); refreshBadge(); }, 2000);

        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            if (q === 'check' || h === 'check') {
                u.searchParams.delete('quick'); u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(openPreflight, 520);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 320); });
    else setTimeout(init, 320);

    window.openPreflight = openPreflight;
    window.closePreflight = closePreflight;
    window.preflightReport = runChecks;
})();