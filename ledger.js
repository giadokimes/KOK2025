// ============================================================
// ledger.js — Τοπικό ημερολόγιο βεβαιώσεων (v1)
// Προαιρετικό (opt-in). Όλα μένουν στη συσκευή, καμία διαβίβαση.
// Καταχώρηση μόνο με ρητή ενέργεια — ποτέ σιωπηρή.
// Συνεργάζεται με app.js (selectedIds, calculateTotalFine,
// parseSanctions, effectiveFine, getPdfLogo, syncModalLock).
// ============================================================

(function () {
    'use strict';

    const KEY = 'kok_ledger_v1';
    const OPTIN = 'kok_ledger_enabled';

    let enabled = false;
    try { enabled = localStorage.getItem(OPTIN) === '1'; } catch (e) {}

    let rows = [];
    try { rows = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { rows = []; }
    if (!Array.isArray(rows)) rows = [];

    let st = { q: '', range: 'all', vehicle: 'all', onlyCriminal: false, sort: 'new', scale: 1, openId: null };
    let els = null;
    let undoStack = [];

    const VEHICLES = {
        car: 'Επιβατικό Ι.Χ.', moto: 'Μοτοσικλέτα / Μοτοποδήλατο',
        truck: 'Φορτηγό', epho: 'ΕΠΗΟ'
    };

    // ------------------------------------------------------------
    // ΒΟΗΘΗΤΙΚΑ
    // ------------------------------------------------------------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function norm(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    function money(n) {
        return (Math.round(Number(n) * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
    }
    function uid() {
        return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }
    function save() {
        try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) {
            if (typeof showToast === 'function') showToast('Δεν αποθηκεύτηκε — ο χώρος της συσκευής είναι πλήρης.');
        }
    }
    function vehicleNow() {
        try { if (typeof currentVehicle !== 'undefined' && VEHICLES[currentVehicle]) return currentVehicle; } catch (e) {}
        try { const v = localStorage.getItem('kok_vehicle'); if (VEHICLES[v]) return v; } catch (e) {}
        return 'car';
    }
    function otaNow() {
        try { if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) return { name: selectedOta.name, code: selectedOta.code }; } catch (e) {}
        try { const o = JSON.parse(localStorage.getItem('kok_selected_ota') || 'null'); if (o && o.code) return o; } catch (e) {}
        return null;
    }
    function addressNow() {
        try { return (localStorage.getItem('kok_last_address') || '').trim(); } catch (e) { return ''; }
    }
    function sanctionsOf(v) {
        if (typeof window.parseSanctions === 'function') return window.parseSanctions(v.suspend);
        return { licenseDays: 0, documentDays: 0, immobilizationDays: 0, lifeLicense: false };
    }

    // ------------------------------------------------------------
    // ΚΑΤΑΧΩΡΗΣΗ
    // ------------------------------------------------------------
    function buildSnapshot() {
        let sel = [];
        try {
            if (typeof data !== 'undefined' && Array.isArray(data) && typeof selectedIds !== 'undefined') {
                sel = data.filter(function (v) { return selectedIds.has(v.id); });
            }
        } catch (e) {}
        if (!sel.length) return null;

        const items = sel.map(function (v) {
            const s = sanctionsOf(v);
            const fine = (typeof window.effectiveFine === 'function') ? window.effectiveFine(v) : v.fine;
            return {
                id: v.id, name: v.name, article: v.article, category: v.category,
                fine: fine, fineOriginal: v.fine,
                half: !!(typeof window.isHalfApplied === 'function' && window.isHalfApplied(v)),
                suspend: v.suspend || '-', details: v.details || '',
                points: v.points || 0, criminal: !!v.criminal,
                offloader: v.offloader_fine || null,
                description: v.fullDescription || '',
                licenseDays: s.licenseDays, documentDays: s.documentDays,
                immobilizationDays: s.immobilizationDays, life: s.lifeLicense
            };
        });

        const totalFine = (typeof window.calculateTotalFine === 'function') ? window.calculateTotalFine(sel) : 0;
        const offloader = (typeof window.calculateOffloaderFine === 'function') ? window.calculateOffloaderFine(sel) : 0;
        const points = items.reduce(function (a, b) { return a + b.points; }, 0);
        const lic = items.reduce(function (a, b) { return a + b.licenseDays; }, 0);
        const doc = items.reduce(function (a, b) { return a + b.documentDays; }, 0);
        const life = items.some(function (i) { return i.life; });

        return {
            uid: uid(), ts: Date.now(), serial: '', note: '',
            vehicle: vehicleNow(), ota: otaNow(), address: addressNow(),
            items: items, totalFine: totalFine, offloader: offloader,
            points: points, licenseDays: lic, documentDays: doc, life: life,
            criminal: items.some(function (i) { return i.criminal; }),
            dataVersion: (typeof DATA_VERSION !== 'undefined' ? DATA_VERSION : '—')
        };
    }

    function commitCurrent() {
        if (!enabled) {
            if (typeof showToast === 'function') showToast('Ενεργοποίησε πρώτα το ημερολόγιο.');
            return;
        }
        const snap = buildSnapshot();
        if (!snap) {
            if (typeof showToast === 'function') showToast('Δεν έχει επιλεγεί παράβαση για καταχώρηση.');
            return;
        }
        rows.unshift(snap);
        save();
        st.openId = snap.uid;
        render();
        if (typeof showToast === 'function') showToast('Καταχωρήθηκε: ' + snap.items.length + ' παραβάσεις.');
    }

    function removeRow(id) {
        const idx = rows.findIndex(function (r) { return r.uid === id; });
        if (idx < 0) return;
        const removed = rows[idx];
        undoStack.push({ row: removed, index: idx });
        if (undoStack.length > 12) undoStack.shift();
        rows.splice(idx, 1);
        save();
        if (st.openId === id) st.openId = null;
        render();
        if (typeof showToast === 'function') showToast('Διαγράφηκε. Πάτα «Αναίρεση» στην εργαλειοθήκη για επαναφορά.');
    }

    function undo() {
        const last = undoStack.pop();
        if (!last) {
            if (typeof showToast === 'function') showToast('Δεν υπάρχει διαγραφή για αναίρεση.');
            return;
        }
        rows.splice(Math.min(last.index, rows.length), 0, last.row);
        save();
        render();
        if (typeof showToast === 'function') showToast('Επαναφέρθηκε η εγγραφή.');
    }

    function clearAll() {
        if (!rows.length) return;
        if (!window.confirm('Διαγραφή ΟΛΩΝ των ' + rows.length + ' εγγραφών του ημερολογίου;\n\nΗ ενέργεια δεν αναιρείται. Κάνε πρώτα εξαγωγή αντιγράφου αν τις χρειάζεσαι.')) return;
        rows = [];
        undoStack = [];
        save();
        st.openId = null;
        render();
        if (typeof showToast === 'function') showToast('Το ημερολόγιο άδειασε.');
    }

    function patchRow(id, patch) {
        const r = rows.find(function (x) { return x.uid === id; });
        if (!r) return;
        Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
        save();
        render();
    }

    // ------------------------------------------------------------
    // ΦΙΛΤΡΑ / ΤΑΞΙΝΟΜΗΣΗ
    // ------------------------------------------------------------
    function rangeStart() {
        const now = new Date();
        if (st.range === 'today') { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); }
        if (st.range === 'week') return now.getTime() - 7 * 86400000;
        if (st.range === 'month') return now.getTime() - 30 * 86400000;
        return 0;
    }

    function filtered() {
        const q = norm(st.q.trim());
        const from = rangeStart();
        let out = rows.filter(function (r) {
            if (r.ts < from) return false;
            if (st.vehicle !== 'all' && r.vehicle !== st.vehicle) return false;
            if (st.onlyCriminal && !r.criminal) return false;
            if (!q) return true;
            const hay = [
                r.serial, r.note, r.address,
                r.ota ? r.ota.name + ' ' + r.ota.code : '',
                VEHICLES[r.vehicle] || '',
                r.items.map(function (i) { return i.name + ' ' + i.article; }).join(' ')
            ].join(' ');
            return norm(hay).indexOf(q) >= 0;
        });
        out.sort(function (a, b) {
            if (st.sort === 'old') return a.ts - b.ts;
            if (st.sort === 'fine') return b.totalFine - a.totalFine;
            if (st.sort === 'count') return b.items.length - a.items.length;
            return b.ts - a.ts;
        });
        return out;
    }

    function stats(list) {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const t0 = today.getTime();
        const m0 = Date.now() - 30 * 86400000;
        return {
            shown: list.length,
            total: rows.length,
            today: rows.filter(function (r) { return r.ts >= t0; }).length,
            month: rows.filter(function (r) { return r.ts >= m0; }).length,
            sum: list.reduce(function (a, r) { return a + (Number(r.totalFine) || 0); }, 0),
            criminal: list.filter(function (r) { return r.criminal; }).length
        };
    }

    // ------------------------------------------------------------
    // ΕΞΑΓΩΓΗ / ΕΙΣΑΓΩΓΗ
    // ------------------------------------------------------------
    function download(name, text, mime) {
        try {
            const blob = new Blob([text], { type: mime + ';charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
            return true;
        } catch (e) { return false; }
    }

    function csvCell(v) {
        const s = String(v == null ? '' : v).replace(/"/g, '""');
        return '"' + s + '"';
    }

    function exportCsv() {
        const list = filtered();
        if (!list.length) { if (typeof showToast === 'function') showToast('Δεν υπάρχουν εγγραφές για εξαγωγή.'); return; }
        const head = ['Ημερομηνία', 'Ώρα', 'Αριθμός Δελτίου', 'Σημείο', 'Δήμος', 'Κωδικός ΟΤΑ', 'Όχημα',
            'Πλήθος', 'Σύνολο Προστίμου', 'Υπεύθ. Φόρτωσης', 'Ημέρες Άδειας', 'Ημέρες Στοιχείων',
            'Βαθμοί ΣΕΣΟ', 'Πλημμέλημα', 'Παραβάσεις', 'Σημείωση'];
        const lines = [head.map(csvCell).join(';')];
        list.forEach(function (r) {
            const d = new Date(r.ts);
            lines.push([
                d.toLocaleDateString('el-GR'), d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }),
                r.serial, r.address, r.ota ? r.ota.name : '', r.ota ? r.ota.code : '',
                VEHICLES[r.vehicle] || r.vehicle, r.items.length,
                Number(r.totalFine).toFixed(2), Number(r.offloader || 0).toFixed(2),
                r.life ? 'Δια βίου' : r.licenseDays, r.documentDays, r.points,
                r.criminal ? 'ΝΑΙ' : 'ΟΧΙ',
                r.items.map(function (i) { return i.name + ' [' + i.article + ']'; }).join(' | '),
                r.note
            ].map(csvCell).join(';'));
        });
        const ok = download('imerologio-bebaioseon.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv');
        if (typeof showToast === 'function') showToast(ok ? 'Κατέβηκε το CSV (' + list.length + ' εγγραφές).' : 'Η λήψη μπλοκαρίστηκε από τον browser.');
    }

    function exportJson() {
        if (!rows.length) { if (typeof showToast === 'function') showToast('Δεν υπάρχουν εγγραφές.'); return; }
        const payload = { schema: 1, exported: new Date().toISOString(), app: 'ΚΟΚ Τσέπης', rows: rows };
        const ok = download('imerologio-bebaioseon.json', JSON.stringify(payload, null, 2), 'application/json');
        if (typeof showToast === 'function') showToast(ok ? 'Κατέβηκε αντίγραφο JSON.' : 'Η λήψη μπλοκαρίστηκε.');
    }

    function importJson(file) {
        const reader = new FileReader();
        reader.onload = function () {
            let parsed;
            try { parsed = JSON.parse(String(reader.result)); } catch (e) {
                if (typeof showToast === 'function') showToast('Το αρχείο δεν είναι έγκυρο JSON.');
                return;
            }
            const incoming = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.rows) ? parsed.rows : null);
            if (!incoming) { if (typeof showToast === 'function') showToast('Δεν βρέθηκαν εγγραφές στο αρχείο.'); return; }
            const existing = {};
            rows.forEach(function (r) { existing[r.uid] = true; });
            let added = 0;
            incoming.forEach(function (r) {
                if (!r || !r.uid || !Array.isArray(r.items) || existing[r.uid]) return;
                rows.push(r); existing[r.uid] = true; added++;
            });
            rows.sort(function (a, b) { return b.ts - a.ts; });
            save(); render();
            if (typeof showToast === 'function') showToast('Προστέθηκαν ' + added + ' εγγραφές (οι υπάρχουσες δεν διπλοεγγράφηκαν).');
        };
        reader.onerror = function () { if (typeof showToast === 'function') showToast('Δεν διαβάστηκε το αρχείο.'); };
        reader.readAsText(file, 'utf-8');
    }

    // ------------------------------------------------------------
    // ΕΠΑΝΕΚΤΥΠΩΣΗ — ίδια διάταξη με τη βεβαίωση της εφαρμογής
    // ------------------------------------------------------------
    function reprint(r) {
        const logo = (typeof window.getPdfLogo === 'function') ? window.getPdfLogo() : 'logo-48-v2.png';
        const d = new Date(r.ts);
        const otaText = r.ota ? r.ota.name + ' (' + r.ota.code + ')' : '';
        const licenseText = r.life ? 'Δια βίου' : r.licenseDays + ' ημέρες';
        const halfUsed = r.items.some(function (i) { return i.half; });

        const html = '<!DOCTYPE html><html lang="el"><head><meta charset="UTF-8">' +
            '<title>Βεβαίωση Κλήσης - ΚΟΚ</title><style>' +
            '*{box-sizing:border-box}' +
            "body{font-family:Arial,'Helvetica Neue',sans-serif;padding:30px;max-width:900px;margin:auto;color:#0f172a;font-size:13px;line-height:1.5}" +
            '.pdf-header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #1e3a5f;padding-bottom:14px;margin-bottom:0}' +
            '.gold-rule{height:2px;background:linear-gradient(90deg,#D9B36C,transparent);margin-bottom:20px}' +
            '.pdf-logo{width:54px;height:54px;border-radius:8px;flex-shrink:0;object-fit:cover}' +
            '.pdf-title{font-size:22px;font-weight:700;color:#1e3a5f;margin:0 0 4px 0}' +
            '.pdf-subtitle{font-size:13px;color:#555;margin:0}' +
            '.meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;padding:14px 18px;background:#f5f7fb;border-radius:8px;margin-bottom:16px;font-size:13px}' +
            '.meta-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:3px 0}' +
            '.meta-label{color:#666;font-weight:500}' +
            '.meta-value{font-weight:700;color:#0f172a;text-align:right;border-bottom:1px solid #999;min-width:100px;padding:0 4px}' +
            '.meta-value.filled{border-bottom:none;padding:0}' +
            '.summary-box{background:#f0f4fa;border:2px solid #1e3a5f;border-radius:10px;padding:16px 20px;margin-bottom:22px}' +
            '.summary-title{font-size:14px;font-weight:700;color:#1e3a5f;text-transform:uppercase;letter-spacing:1px;margin:0 0 12px 0;padding-bottom:8px;border-bottom:1px solid #cdd7e5}' +
            '.summary-grid{display:grid;grid-template-columns:1fr;gap:8px}' +
            '.summary-row{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;padding:4px 0}' +
            '.summary-row .label{color:#333;font-weight:500}' +
            '.summary-row .value{font-weight:700;color:#0f172a;font-size:15px}' +
            '.summary-row.total{border-top:1px solid #cdd7e5;margin-top:4px;padding-top:10px}' +
            '.summary-row.total .label{font-weight:700;color:#1e3a5f}' +
            '.summary-row.total .value.fine{color:#c00;font-size:20px}' +
            '.summary-row.offloader .value{color:#f97316}' +
            '.kok-pdf-half{font-size:11px;font-weight:600;color:#8A6D2F;margin-left:6px}' +
            '.violations-title{font-size:14px;font-weight:700;color:#1e3a5f;text-transform:uppercase;letter-spacing:1px;margin:0 0 12px 0;padding-bottom:6px;border-bottom:2px solid #1e3a5f}' +
            '.violation{border:1px solid #ddd;border-left:4px solid #1e3a5f;border-radius:8px;padding:12px 14px;margin-bottom:10px;page-break-inside:avoid}' +
            '.violation-num{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#1e3a5f;color:#fff;font-size:12px;font-weight:700;margin-right:8px;vertical-align:middle}' +
            '.violation-name{font-weight:700;font-size:14px;color:#0f172a;display:inline;vertical-align:middle}' +
            '.violation-article{color:#555;font-size:12px;margin:4px 0 6px 30px}' +
            '.violation-desc{font-size:12px;color:#333;margin:4px 0 6px 30px;line-height:1.5}' +
            '.violation-fine{color:#c00;font-weight:700;font-size:13px;margin-left:30px}' +
            '.violation-extra{color:#555;font-size:12px;margin-left:30px;margin-top:4px}' +
            '.pdf-footer{margin-top:30px;padding-top:12px;border-top:1px solid #ddd;font-size:11px;color:#888;line-height:1.5;text-align:justify}' +
            '.pdf-footer strong{color:#666}' +
            '.note-box{margin-top:14px;padding:12px 14px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;font-size:12.5px;line-height:1.55;color:#78350F}' +
            '@media print{body{padding:15px;font-size:12px}.no-print{display:none!important}.violation{page-break-inside:avoid}.summary-box{page-break-inside:avoid}}' +
            '.print-btn-wrap{text-align:center;margin-top:30px;padding-top:20px;border-top:1px dashed #ccc}' +
            '.print-btn{padding:12px 32px;background:#1e3a5f;color:#fff;border:none;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit}' +
            '</style></head><body>' +
            '<div class="pdf-header"><img class="pdf-logo" src="' + esc(logo) + '" alt="ΚΟΚ Τσέπης"><div>' +
            '<h1 class="pdf-title">ΚΟΚ ΤΣΕΠΗΣ — Βεβαίωση Κλήσης</h1>' +
            '<p class="pdf-subtitle">Σημείωμα καταγραφής βεβαιωμένων παραβάσεων Κ.Ο.Κ.</p></div></div>' +
            '<div class="gold-rule"></div>' +
            '<div class="meta-grid">' +
            '<div class="meta-row"><span class="meta-label">Αριθμός Δελτίου</span><span class="meta-value' + (r.serial ? ' filled' : '') + '">' + esc(r.serial || '') + '</span></div>' +
            '<div class="meta-row"><span class="meta-label">Ημερομηνία</span><span class="meta-value filled">' + d.toLocaleDateString('el-GR') + '</span></div>' +
            '<div class="meta-row"><span class="meta-label">Ώρα</span><span class="meta-value filled">' + d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }) + '</span></div>' +
            '<div class="meta-row"><span class="meta-label">Σημείο ελέγχου</span><span class="meta-value filled">' + esc(r.address || '—') + '</span></div>' +
            (otaText ? '<div class="meta-row"><span class="meta-label">Δήμος (ΟΤΑ)</span><span class="meta-value filled">' + esc(otaText) + '</span></div>' : '') +
            '<div class="meta-row"><span class="meta-label">Όχημα</span><span class="meta-value filled">' + esc(VEHICLES[r.vehicle] || r.vehicle) + '</span></div>' +
            '<div class="meta-row"><span class="meta-label">Πλήθος παραβάσεων</span><span class="meta-value filled">' + r.items.length + '</span></div>' +
            '</div>' +
            '<div class="summary-box"><div class="summary-title">Σύνοψη</div><div class="summary-grid">' +
            '<div class="summary-row total"><span class="label">Σύνολο Προστίμου' + (halfUsed ? '<span class="kok-pdf-half">(με ήμισυ 38§11)</span>' : '') + '</span><span class="value fine">' + Number(r.totalFine).toFixed(2) + '€</span></div>' +
            (r.offloader > 0 ? '<div class="summary-row offloader"><span class="label">Πρόστιμο Υπεύθυνου Φόρτωσης</span><span class="value">+' + r.offloader + '€</span></div>' : '') +
            '<div class="summary-row"><span class="label">Αφαίρεση Άδειας Οδήγησης</span><span class="value">' + esc(licenseText) + '</span></div>' +
            '<div class="summary-row"><span class="label">Αφαίρεση Στοιχείων Κυκλοφορίας</span><span class="value">' + r.documentDays + ' ημέρες</span></div>' +
            '<div class="summary-row"><span class="label">Σύνολο Βαθμών ΣΕΣΟ</span><span class="value">' + r.points + ' βαθμοί</span></div>' +
            '</div></div>' +
            '<h2 class="violations-title">Βεβαιωμένες Παραβάσεις</h2>' +
            r.items.map(function (v, i) {
                const fineText = typeof v.fine === 'number'
                    ? (money(v.fine) + (v.half ? ' <span class="kok-pdf-half">(½ από ' + money(v.fineOriginal) + ')</span>' : ''))
                    : esc(v.fine);
                return '<div class="violation"><div><span class="violation-num">' + (i + 1) + '</span>' +
                    '<span class="violation-name">' + esc(v.name) + '</span></div>' +
                    '<div class="violation-article">Άρθρο: ' + esc(v.article) + '</div>' +
                    (v.description ? '<div class="violation-desc">' + esc(v.description) + '</div>' : '') +
                    '<div class="violation-fine">Πρόστιμο: ' + fineText + '</div>' +
                    (v.offloader ? '<div class="violation-extra">Υπεύθυνος φόρτωσης: +' + esc(v.offloader) + '€</div>' : '') +
                    (v.suspend && v.suspend !== '-' ? '<div class="violation-extra">Κύρωση: ' + esc(v.suspend) + '</div>' : '') +
                    (v.immobilizationDays > 0 ? '<div class="violation-extra">Ακινητοποίηση: ' + v.immobilizationDays + ' ημέρες</div>' : '') +
                    (v.points > 0 ? '<div class="violation-extra">Βαθμοί ΣΕΣΟ: ' + v.points + '</div>' : '') +
                    '</div>';
            }).join('') +
            (r.note ? '<div class="note-box"><strong>Σημείωση:</strong> ' + esc(r.note) + '</div>' : '') +
            '<div class="pdf-footer"><strong>Σημείωση:</strong> Το παρόν αποτελεί βοηθητικό σημείωμα καταγραφής και δεν υποκαθιστά το επίσημο έντυπο βεβαίωσης παράβασης. Τα στοιχεία πρέπει να επαληθεύονται με τις ισχύουσες διατάξεις του Κ.Ο.Κ.' +
            '<br>Ανατύπωση από το τοπικό ημερολόγιο — Δεδομένα: <strong>' + esc(r.dataVersion) + '</strong>. Καταχώρηση: ' + d.toLocaleString('el-GR') + '</div>' +
            '<div class="print-btn-wrap no-print"><button class="print-btn" onclick="window.print()">Εκτύπωση / Αποθήκευση ως PDF</button></div>' +
            '</body></html>';

        let win = null;
        try { win = window.open('', '_blank', 'width=900,height=700'); } catch (e) { win = null; }
        if (!win) {
            const ok = download('bebaiosi-' + (r.serial || d.toISOString().slice(0, 10)) + '.html', html, 'text/html');
            if (typeof showToast === 'function') showToast(ok ? 'Το popup μπλοκαρίστηκε — κατέβηκε αρχείο HTML.' : 'Δεν ήταν δυνατή η ανατύπωση.');
            return;
        }
        win.document.write(html);
        win.document.close();
        setTimeout(function () { win.focus(); }, 300);
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('lgStyles')) return;
        const s = document.createElement('style');
        s.id = 'lgStyles';
        s.textContent = [
            '#lgOverlay{position:fixed;inset:0;z-index:10006;background:rgba(4,21,46,.74);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#lgOverlay.on{display:flex}',
            '#lgOverlay *{box-sizing:border-box}',
            '.lg-card{width:100%;max-width:660px;height:95vh;display:flex;flex-direction:column;background:#EDF1F7;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 58px rgba(4,21,46,.55)}',
            '.lg-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 55%,#33244F);color:#fff}',
            '.lg-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.lg-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.lg-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.lg-search{padding:10px 12px;background:#0B1F3A}',
            '.lg-search input{width:100%;height:44px;padding:0 13px;border-radius:12px;border:1.5px solid rgba(217,179,108,.4);background:rgba(255,255,255,.09);color:#fff;font:inherit;font-size:14px}',
            '.lg-search input::placeholder{color:#93A9C6}',
            '.lg-search input:focus{outline:0;border-color:#D9B36C;background:rgba(255,255,255,.15)}',
            '.lg-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.lg-tools::-webkit-scrollbar{height:7px}',
            '.lg-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.lg-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.lg-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.lg-tool{flex:0 0 auto;height:36px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.lg-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.lg-tool.go{background:linear-gradient(135deg,#16A34A,#0F7A37);border-color:#0F7A37;color:#fff}',
            '.lg-tool.dz{background:#DC2626;border-color:#DC2626;color:#fff}',
            '.lg-tool select{background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;max-width:130px}',
            '.lg-tool select option{color:#0F172A}',
            '.lg-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:7px;padding:11px 12px;background:#E1E8F1;border-bottom:1px solid #CBD6E4}',
            '.lg-stat{background:#fff;border:1px solid #D3DCE8;border-radius:11px;padding:9px 10px}',
            '.lg-stat b{display:block;font-size:17px;font-weight:900;line-height:1.15;color:#0B1F3A;font-variant-numeric:tabular-nums}',
            '.lg-stat span{display:block;font-size:9px;font-weight:800;letter-spacing:.6px;color:#5B6B80;text-transform:uppercase;margin-top:2px}',
            '.lg-stat.sum b{color:#DC2626;font-size:15px}',
            '.lg-stat.crim b{color:#7F1D1D}',
            '.lg-body{flex:1;overflow-y:auto;padding:12px 14px 18px;scrollbar-width:thin;scrollbar-color:#D9B36C #DCE3EC}',
            '.lg-body::-webkit-scrollbar{width:11px}',
            '.lg-body::-webkit-scrollbar-track{background:#DCE3EC;border-radius:8px}',
            '.lg-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #DCE3EC;background-clip:padding-box}',
            '.lg-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.lg-gate{background:#fff;border:2px dashed #C9D4E2;border-radius:16px;padding:22px 18px;text-align:center}',
            '.lg-gate h3{margin:0 0 8px;font-size:16px;font-weight:800;color:#0B1F3A}',
            '.lg-gate p{margin:0 0 10px;font-size:12.5px;line-height:1.6;color:#42536B}',
            '.lg-gate .warn{background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:11px;font-size:12px;line-height:1.55;color:#78350F;text-align:left;margin-bottom:14px}',
            '.lg-gate button{min-height:48px;padding:0 22px;border:0;border-radius:12px;background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A;font:inherit;font-size:14px;font-weight:800;cursor:pointer}',
            '.lg-row{background:#fff;border:1px solid #D3DCE8;border-left:4px solid #D3DCE8;border-radius:13px;padding:11px 12px;margin-bottom:8px;box-shadow:0 2px 9px rgba(11,31,58,.05)}',
            '.lg-row.crim{border-left-color:#DC2626;background:linear-gradient(100deg,#FFF7F7,#fff 55%)}',
            '.lg-row.open{border-color:#D9B36C;border-left-color:#D9B36C}',
            '.lg-top{display:flex;align-items:flex-start;gap:9px}',
            '.lg-when{flex:1;min-width:0}',
            '.lg-when b{display:block;font-size:calc(13.5px * var(--lg-scale,1));font-weight:800;color:#0B1F3A;line-height:1.25}',
            '.lg-when span{display:block;font-size:11px;color:#5B6B80;margin-top:2px;line-height:1.4}',
            '.lg-fine{flex:0 0 auto;text-align:right;font-size:16px;font-weight:900;color:#DC2626;font-variant-numeric:tabular-nums;white-space:nowrap}',
            '.lg-fine small{display:block;font-size:9.5px;font-weight:700;color:#5B6B80;margin-top:1px}',
            '.lg-tags{display:flex;gap:5px;flex-wrap:wrap;margin:7px 0 0}',
            '.lg-tag{font-size:9.5px;font-weight:800;letter-spacing:.4px;padding:3px 8px;border-radius:6px;background:#EEF3F9;color:#42536B}',
            '.lg-tag.crim{background:#FEE2E2;color:#991B1B}',
            '.lg-tag.veh{background:#DBEAFE;color:#1E40AF}',
            '.lg-tag.ota{background:#DCFCE7;color:#166534}',
            '.lg-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}',
            '.lg-act{height:33px;padding:0 11px;border-radius:9px;border:1.5px solid #D3DCE8;background:#F3F6FA;color:#0B1F3A;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer}',
            '.lg-act:hover{border-color:#D9B36C;background:#FFF7E6}',
            '.lg-act.p{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.lg-act.dz{color:#991B1B;border-color:#FCA5A5;background:#FEF2F2}',
            '.lg-detail{margin-top:11px;border-top:1px solid #E2E8F0;padding-top:11px}',
            '.lg-field{margin-bottom:9px}',
            '.lg-field label{display:block;font-size:9.5px;font-weight:800;letter-spacing:.7px;color:#5B6B80;text-transform:uppercase;margin-bottom:4px}',
            '.lg-field input,.lg-field textarea{width:100%;padding:9px 11px;border-radius:10px;border:1.5px solid #D3DCE8;background:#F8FAFC;color:#0F172A;font:inherit;font-size:13px}',
            '.lg-field textarea{min-height:62px;resize:vertical;line-height:1.5}',
            '.lg-field input:focus,.lg-field textarea:focus{outline:0;border-color:#D9B36C;background:#fff}',
            '.lg-items{list-style:none;margin:0;padding:0}',
            '.lg-items li{display:flex;gap:8px;align-items:baseline;padding:7px 0;border-top:1px solid #EEF2F7;font-size:calc(12px * var(--lg-scale,1));line-height:1.45;color:#22303F}',
            '.lg-items li:first-child{border-top:0}',
            '.lg-items .n{flex:1;min-width:0}',
            '.lg-items .n b{color:#0B1F3A;font-weight:700}',
            '.lg-items .n em{font-style:normal;display:block;font-size:10.5px;color:#5B6B80;margin-top:1px}',
            '.lg-items .f{flex:0 0 auto;font-weight:800;color:#DC2626;white-space:nowrap}',
            '.lg-empty{text-align:center;color:#5B6B80;font-size:13px;padding:28px 14px;background:#fff;border:2px dashed #D3DCE8;border-radius:14px;line-height:1.6}',
            '.lg-note{font-size:11px;color:#5B6B80;line-height:1.5;margin:12px 2px 0}'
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
        ov.id = 'lgOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Ημερολόγιο βεβαιώσεων');
        ov.innerHTML =
            '<div class="lg-card">' +
            '<div class="lg-head"><div><h2>Ημερολόγιο βεβαιώσεων</h2><small>ΤΟΠΙΚΟ · ΚΑΜΙΑ ΔΙΑΒΙΒΑΣΗ</small></div>' +
            '<button type="button" class="lg-x" data-lg-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="lg-search"><input data-lg-q placeholder="Αναζήτηση: δελτίο, σημείο, δήμος, παράβαση…" autocomplete="off"></div>' +
            '<div class="lg-tools">' +
            '<button type="button" class="lg-tool go" data-lg-add>Καταχώρηση τρέχουσας</button>' +
            '<label class="lg-tool">Διάστημα <select data-lg-range>' +
            '<option value="all">Όλο</option><option value="today">Σήμερα</option>' +
            '<option value="week">7 ημέρες</option><option value="month">30 ημέρες</option></select></label>' +
            '<label class="lg-tool">Όχημα <select data-lg-vehicle>' +
            '<option value="all">Όλα</option><option value="car">ΙΧ</option><option value="moto">Μοτο</option>' +
            '<option value="truck">Φορτηγό</option><option value="epho">ΕΠΗΟ</option></select></label>' +
            '<label class="lg-tool">Ταξινόμηση <select data-lg-sort>' +
            '<option value="new">Νεότερες</option><option value="old">Παλαιότερες</option>' +
            '<option value="fine">Πρόστιμο</option><option value="count">Πλήθος</option></select></label>' +
            '<button type="button" class="lg-tool" data-lg-crim></button>' +
            '<button type="button" class="lg-tool" data-lg-smaller>A−</button>' +
            '<button type="button" class="lg-tool" data-lg-bigger>A+</button>' +
            '<button type="button" class="lg-tool" data-lg-csv>Εξαγωγή CSV</button>' +
            '<button type="button" class="lg-tool" data-lg-json>Αντίγραφο JSON</button>' +
            '<button type="button" class="lg-tool" data-lg-import>Εισαγωγή</button>' +
            '<button type="button" class="lg-tool" data-lg-undo>Αναίρεση</button>' +
            '<button type="button" class="lg-tool" data-lg-reset>Καθαρισμός φίλτρων</button>' +
            '<button type="button" class="lg-tool dz" data-lg-wipe>Διαγραφή όλων</button>' +
            '</div>' +
            '<div class="lg-stats" data-lg-stats></div>' +
            '<div class="lg-body" data-lg-body></div>' +
            '<input type="file" accept=".json,application/json" data-lg-file style="display:none">' +
            '</div>';
        document.body.appendChild(ov);

        els = {
            ov: ov,
            q: ov.querySelector('[data-lg-q]'),
            range: ov.querySelector('[data-lg-range]'),
            vehicle: ov.querySelector('[data-lg-vehicle]'),
            sort: ov.querySelector('[data-lg-sort]'),
            crim: ov.querySelector('[data-lg-crim]'),
            stats: ov.querySelector('[data-lg-stats]'),
            body: ov.querySelector('[data-lg-body]'),
            file: ov.querySelector('[data-lg-file]')
        };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-lg-close]')) { closeLedger(); return; }
            if (hit('[data-lg-enable]')) { enableLedger(); return; }
            if (hit('[data-lg-add]')) { commitCurrent(); return; }
            if (hit('[data-lg-crim]')) { st.onlyCriminal = !st.onlyCriminal; render(); return; }
            if (hit('[data-lg-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-lg-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-lg-csv]')) { exportCsv(); return; }
            if (hit('[data-lg-json]')) { exportJson(); return; }
            if (hit('[data-lg-import]')) { els.file.click(); return; }
            if (hit('[data-lg-undo]')) { undo(); return; }
            if (hit('[data-lg-wipe]')) { clearAll(); return; }
            if (hit('[data-lg-reset]')) {
                st.q = ''; st.range = 'all'; st.vehicle = 'all'; st.onlyCriminal = false; st.sort = 'new';
                els.q.value = ''; render(); return;
            }
            const open = hit('[data-lg-open]');
            if (open) {
                const id = open.getAttribute('data-lg-open');
                st.openId = (st.openId === id) ? null : id;
                render(); return;
            }
            const pr = hit('[data-lg-print]');
            if (pr) {
                const r = rows.find(function (x) { return x.uid === pr.getAttribute('data-lg-print'); });
                if (r) reprint(r);
                return;
            }
            const del = hit('[data-lg-del]');
            if (del) { removeRow(del.getAttribute('data-lg-del')); return; }
            const sv = hit('[data-lg-save]');
            if (sv) {
                const id = sv.getAttribute('data-lg-save');
                const serial = ov.querySelector('[data-lg-serial="' + id + '"]');
                const note = ov.querySelector('[data-lg-note="' + id + '"]');
                patchRow(id, { serial: serial ? serial.value.trim() : '', note: note ? note.value.trim() : '' });
                if (typeof showToast === 'function') showToast('Αποθηκεύτηκε η εγγραφή.');
                return;
            }
        });

        els.q.addEventListener('input', function () { st.q = this.value; renderBody(); });
        els.range.addEventListener('change', function () { st.range = this.value; render(); });
        els.vehicle.addEventListener('change', function () { st.vehicle = this.value; render(); });
        els.sort.addEventListener('change', function () { st.sort = this.value; render(); });
        els.file.addEventListener('change', function () {
            if (this.files && this.files[0]) importJson(this.files[0]);
            this.value = '';
        });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key === 'Escape') closeLedger();
        });
    }

    function enableLedger() {
        if (!window.confirm('Ενεργοποίηση τοπικού ημερολογίου βεβαιώσεων;\n\nΟι καταχωρήσεις αποθηκεύονται ΜΟΝΟ σε αυτή τη συσκευή και δεν αποστέλλονται πουθενά. Περιέχουν σημείο ελέγχου, δήμο, παραβάσεις και ποσά.\n\nΜπορείς να τις διαγράψεις οποιαδήποτε στιγμή.')) return;
        enabled = true;
        try { localStorage.setItem(OPTIN, '1'); } catch (e) {}
        render();
        if (typeof showToast === 'function') showToast('Το ημερολόγιο ενεργοποιήθηκε.');
    }

    function gateHtml() {
        return '<div class="lg-gate">' +
            '<h3>Το ημερολόγιο είναι ανενεργό</h3>' +
            '<p>Κράτα τοπικό αρχείο των βεβαιώσεων που εκδίδεις, ώστε να τις ξαναβρείς και να ξανατυπώσεις το σημείωμα.</p>' +
            '<div class="warn"><strong>Τι αποθηκεύεται:</strong> ημερομηνία, σημείο ελέγχου, δήμος, όχημα, παραβάσεις, ποσά και ό,τι σημείωση γράψεις. Όλα μένουν σε αυτή τη συσκευή — καμία διαβίβαση σε διακομιστή. Η καταχώρηση γίνεται μόνο όταν πατήσεις «Καταχώρηση τρέχουσας», ποτέ αυτόματα.</div>' +
            '<button type="button" data-lg-enable>Ενεργοποίηση ημερολογίου</button>' +
            '</div>';
    }

    function rowHtml(r) {
        const d = new Date(r.ts);
        const open = st.openId === r.uid;
        let html = '<div class="lg-row' + (r.criminal ? ' crim' : '') + (open ? ' open' : '') + '">' +
            '<div class="lg-top"><div class="lg-when">' +
            '<b>' + d.toLocaleDateString('el-GR') + ' · ' + d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }) +
            (r.serial ? ' · Δελτίο ' + esc(r.serial) : '') + '</b>' +
            '<span>' + esc(r.address || 'Χωρίς σημείο') + (r.ota ? ' · ' + esc(r.ota.name) : '') + '</span>' +
            '</div><div class="lg-fine">' + money(r.totalFine) +
            '<small>' + r.items.length + ' παραβάσεις</small></div></div>' +
            '<div class="lg-tags">' +
            '<span class="lg-tag veh">' + esc(VEHICLES[r.vehicle] || r.vehicle) + '</span>' +
            (r.ota ? '<span class="lg-tag ota">ΟΤΑ ' + esc(r.ota.code) + '</span>' : '') +
            (r.criminal ? '<span class="lg-tag crim">ΠΛΗΜΜΕΛΗΜΑ</span>' : '') +
            (r.life ? '<span class="lg-tag crim">ΔΙΑ ΒΙΟΥ</span>' : '') +
            (r.points > 0 ? '<span class="lg-tag">' + r.points + ' βαθμοί</span>' : '') +
            (r.documentDays > 0 ? '<span class="lg-tag">' + r.documentDays + ' ημ. στοιχεία</span>' : '') +
            '</div>' +
            '<div class="lg-acts">' +
            '<button type="button" class="lg-act p" data-lg-print="' + r.uid + '">Ανατύπωση</button>' +
            '<button type="button" class="lg-act" data-lg-open="' + r.uid + '">' + (open ? 'Κλείσιμο' : 'Λεπτομέρειες') + '</button>' +
            '<button type="button" class="lg-act dz" data-lg-del="' + r.uid + '">Διαγραφή</button>' +
            '</div>';

        if (open) {
            html += '<div class="lg-detail">' +
                '<div class="lg-field"><label>Αριθμός Δελτίου</label>' +
                '<input data-lg-serial="' + r.uid + '" value="' + esc(r.serial) + '" placeholder="π.χ. 0012345"></div>' +
                '<div class="lg-field"><label>Σημείωση</label>' +
                '<textarea data-lg-note="' + r.uid + '" placeholder="Παρατηρήσεις, στοιχεία οδηγού, εκκρεμότητες…">' + esc(r.note) + '</textarea></div>' +
                '<div class="lg-acts" style="margin-bottom:10px"><button type="button" class="lg-act p" data-lg-save="' + r.uid + '">Αποθήκευση στοιχείων</button></div>' +
                '<ul class="lg-items">' + r.items.map(function (i) {
                    return '<li><span class="n"><b>' + esc(i.name) + '</b><em>' + esc(i.article) +
                        (i.suspend && i.suspend !== '-' ? ' · ' + esc(i.suspend) : '') + '</em></span>' +
                        '<span class="f">' + (typeof i.fine === 'number' ? money(i.fine) : esc(i.fine)) + '</span></li>';
                }).join('') + '</ul>' +
                '<div class="lg-tags" style="margin-top:10px">' +
                '<span class="lg-tag">Άδεια: ' + (r.life ? 'δια βίου' : r.licenseDays + ' ημ.') + '</span>' +
                '<span class="lg-tag">Στοιχεία: ' + r.documentDays + ' ημ.</span>' +
                '<span class="lg-tag">ΣΕΣΟ: ' + r.points + '</span>' +
                (r.offloader > 0 ? '<span class="lg-tag">Φόρτωση: +' + money(r.offloader) + '</span>' : '') +
                '<span class="lg-tag">Δεδομένα ' + esc(r.dataVersion) + '</span>' +
                '</div></div>';
        }
        return html + '</div>';
    }

    function renderBody() {
        if (!enabled) { els.body.innerHTML = gateHtml(); return; }
        const list = filtered();
        if (!list.length) {
            els.body.innerHTML = '<div class="lg-empty">' +
                (rows.length ? 'Καμία εγγραφή με αυτά τα φίλτρα.<br>Πάτα «Καθαρισμός φίλτρων» για να δεις όλες.'
                    : 'Δεν έχει καταχωρηθεί βεβαίωση ακόμη.<br>Επίλεξε παραβάσεις στη λίστα και πάτα «Καταχώρηση τρέχουσας».') +
                '</div>';
            return;
        }
        els.body.innerHTML = list.map(rowHtml).join('') +
            '<p class="lg-note">Οι εγγραφές αποθηκεύονται μόνο σε αυτή τη συσκευή. Αν καθαρίσεις τα δεδομένα του browser ή απεγκαταστήσεις την εφαρμογή, χάνονται — κάνε τακτικά «Αντίγραφο JSON». Το ανατυπωμένο σημείωμα δεν υποκαθιστά το επίσημο έντυπο βεβαίωσης.</p>';
    }

    function render() {
        build();
        els.ov.style.setProperty('--lg-scale', st.scale);
        els.crim.textContent = st.onlyCriminal ? 'Μόνο πλημμελήματα' : 'Όλες οι εγγραφές';
        els.crim.classList.toggle('on', st.onlyCriminal);
        els.range.value = st.range;
        els.vehicle.value = st.vehicle;
        els.sort.value = st.sort;

        const list = enabled ? filtered() : [];
        const s = stats(list);
        els.stats.innerHTML = enabled
            ? '<div class="lg-stat"><b>' + s.shown + '</b><span>Εμφάνιση</span></div>' +
              '<div class="lg-stat"><b>' + s.total + '</b><span>Σύνολο</span></div>' +
              '<div class="lg-stat"><b>' + s.today + '</b><span>Σήμερα</span></div>' +
              '<div class="lg-stat"><b>' + s.month + '</b><span>30 ημέρες</span></div>' +
              '<div class="lg-stat sum"><b>' + money(s.sum) + '</b><span>Άθροισμα</span></div>' +
              '<div class="lg-stat crim"><b>' + s.criminal + '</b><span>Πλημμελ.</span></div>'
            : '<div class="lg-stat"><b>OFF</b><span>Ανενεργό</span></div>';
        renderBody();
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openLedger() {
        build();
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
    }

    function closeLedger() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
    }

    // ------------------------------------------------------------
    // ΚΟΥΜΠΙ ΣΤΟ ΜΕΝΟΥ + QUICK ACTION
    // ------------------------------------------------------------
    function mountRow() {
        if (document.getElementById('lgMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'lgMenuBtn';
        btn.setAttribute('onclick', 'openLedger()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="7" x2="16" y2="7"/><line x1="9" y1="11" x2="14" y2="11"/></svg>' +
            '<span>Ημερολόγιο βεβαιώσεων</span>';
        const rows_ = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows_.length; i++) {
            if (/Υπηρεσίες|Έλεγχος βεβαίωσης|Υπολογιστής|Ειδοποιήσεις/.test(rows_[i].textContent || '')) {
                sheet.insertBefore(btn, rows_[i]); placed = true; break;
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
            if (q === 'ledger' || h === 'ledger') {
                u.searchParams.delete('quick'); u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(openLedger, 500);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 340);

    window.openLedger = openLedger;
    window.closeLedger = closeLedger;
})();