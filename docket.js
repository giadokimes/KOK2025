// ============================================================
// docket.js — Πίνακας εκκρεμοτήτων & προθεσμιών (v1)
// Επιδόσεις ΠΒΠ, προσκλήσεις, αφαιρέσεις άδειας/στοιχείων, δικογραφίες.
// Προαιρετικό (opt-in). Όλα τοπικά — καμία διαβίβαση.
// Συνεργάζεται με ledger.js, services.js, app.js (syncModalLock).
// ============================================================

(function () {
    'use strict';

    const KEY = 'kok_docket_v1';
    const OPTIN = 'kok_docket_enabled';

    const TYPES = {
        epidosi:    { label: 'Επίδοση ΠΒΠ',        short: 'ΠΒΠ',      tone: 'blue',   days: 30, icon: 'M4 4h16v16H4z M8 9h8 M8 13h8 M8 17h5' },
        prosklisi:  { label: 'Πρόσκληση παραβάτη', short: 'Πρόσκληση', tone: 'violet', days: 15, icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 7v5l3 3' },
        adeia:      { label: 'Αφαίρεση άδειας',    short: 'Άδεια',     tone: 'red',    days: 0,  icon: 'M3 6h18v12H3z M7 10h4 M7 14h8' },
        stoixeia:   { label: 'Αφαίρεση στοιχείων', short: 'Στοιχεία',  tone: 'amber',  days: 0,  icon: 'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h3' },
        dikografia: { label: 'Δικογραφία',         short: 'Δικογρ.',   tone: 'crimson',days: 0,  icon: 'M6 2h9l5 5v15H6z M14 2v6h6' },
        allo:       { label: 'Άλλη εκκρεμότητα',   short: 'Άλλο',      tone: 'slate',  days: 0,  icon: 'M12 5v14 M5 12h14' }
    };

    const STATUS = {
        open:    { label: 'Εκκρεμεί',    tone: 'amber' },
        doing:   { label: 'Σε εξέλιξη',  tone: 'blue' },
        done:    { label: 'Ολοκληρώθηκε', tone: 'green' },
        dropped: { label: 'Ματαιώθηκε',  tone: 'slate' }
    };

    let enabled = false;
    try { enabled = localStorage.getItem(OPTIN) === '1'; } catch (e) {}

    let rows = [];
    try { rows = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { rows = []; }
    if (!Array.isArray(rows)) rows = [];

    let st = { q: '', type: 'all', status: 'active', urgent: false, group: true, sort: 'due', scale: 1, editId: null };
    let els = null;
    let undoStack = [];
    let draft = null;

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
    function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function todayISO() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function addDaysISO(iso, n) {
        const d = new Date(iso + 'T00:00:00');
        if (isNaN(d.getTime())) return '';
        d.setDate(d.getDate() + n);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function daysLeft(iso) {
        if (!iso) return null;
        const t = new Date(iso + 'T00:00:00');
        if (isNaN(t.getTime())) return null;
        const now = new Date(); now.setHours(0, 0, 0, 0);
        return Math.round((t.getTime() - now.getTime()) / 86400000);
    }
    function fmtDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso + 'T00:00:00');
        if (isNaN(d.getTime())) return '—';
        return d.toLocaleDateString('el-GR');
    }
    function urgency(r) {
        if (r.status === 'done' || r.status === 'dropped') return 'closed';
        const dl = daysLeft(r.due);
        if (dl === null) return 'none';
        if (dl < 0) return 'overdue';
        if (dl === 0) return 'today';
        if (dl <= 3) return 'critical';
        if (dl <= 7) return 'soon';
        return 'ok';
    }
    function urgencyLabel(u, dl) {
        if (u === 'closed') return 'Κλειστή';
        if (u === 'none') return 'Χωρίς προθεσμία';
        if (u === 'overdue') return 'Έληξε ' + Math.abs(dl) + ' ημ. πριν';
        if (u === 'today') return 'Λήγει σήμερα';
        if (dl === 1) return 'Λήγει αύριο';
        return dl + ' ημέρες';
    }
    function save() {
        try { localStorage.setItem(KEY, JSON.stringify(rows)); }
        catch (e) { if (typeof showToast === 'function') showToast('Δεν αποθηκεύτηκε — ο χώρος της συσκευής είναι πλήρης.'); }
    }

    // ------------------------------------------------------------
    // CRUD
    // ------------------------------------------------------------
    function blankDraft() {
        return {
            uid: '', type: 'epidosi', status: 'open',
            ref: '', service: '', person: '', plate: '',
            opened: todayISO(), due: addDaysISO(todayISO(), TYPES.epidosi.days),
            note: ''
        };
    }

    function commitDraft() {
        const d = draft;
        if (!d) return;
        if (!d.ref.trim() && !d.person.trim() && !d.plate.trim()) {
            if (typeof showToast === 'function') showToast('Συμπλήρωσε τουλάχιστον αριθμό αναφοράς ή στοιχείο προσώπου/οχήματος.');
            return;
        }
        if (d.uid) {
            const i = rows.findIndex(function (r) { return r.uid === d.uid; });
            if (i >= 0) {
                undoStack.push({ kind: 'edit', before: JSON.parse(JSON.stringify(rows[i])), index: i });
                rows[i] = Object.assign({}, rows[i], d, { updated: Date.now() });
            }
        } else {
            const rec = Object.assign({}, d, { uid: uid(), created: Date.now(), updated: Date.now() });
            rows.unshift(rec);
            undoStack.push({ kind: 'add', uid: rec.uid });
        }
        if (undoStack.length > 20) undoStack.shift();
        save();
        draft = null;
        st.editId = null;
        render();
        if (typeof showToast === 'function') showToast('Αποθηκεύτηκε η υπόθεση.');
    }

    function setStatus(id, status) {
        const r = rows.find(function (x) { return x.uid === id; });
        if (!r) return;
        undoStack.push({ kind: 'edit', before: JSON.parse(JSON.stringify(r)), index: rows.indexOf(r) });
        r.status = status;
        r.updated = Date.now();
        if (status === 'done') r.closedAt = Date.now();
        else delete r.closedAt;
        save(); render();
        if (typeof showToast === 'function') showToast(STATUS[status].label + '.');
    }

    function postpone(id, n) {
        const r = rows.find(function (x) { return x.uid === id; });
        if (!r) return;
        undoStack.push({ kind: 'edit', before: JSON.parse(JSON.stringify(r)), index: rows.indexOf(r) });
        r.due = addDaysISO(r.due || todayISO(), n);
        r.updated = Date.now();
        save(); render();
        if (typeof showToast === 'function') showToast('Νέα προθεσμία: ' + fmtDate(r.due));
    }

    function removeRow(id) {
        const i = rows.findIndex(function (r) { return r.uid === id; });
        if (i < 0) return;
        undoStack.push({ kind: 'del', row: rows[i], index: i });
        rows.splice(i, 1);
        save();
        if (st.editId === id) { st.editId = null; draft = null; }
        render();
        if (typeof showToast === 'function') showToast('Διαγράφηκε. «Αναίρεση» για επαναφορά.');
    }

    function undo() {
        const a = undoStack.pop();
        if (!a) { if (typeof showToast === 'function') showToast('Δεν υπάρχει ενέργεια για αναίρεση.'); return; }
        if (a.kind === 'del') rows.splice(Math.min(a.index, rows.length), 0, a.row);
        else if (a.kind === 'add') rows = rows.filter(function (r) { return r.uid !== a.uid; });
        else if (a.kind === 'edit') rows[a.index] = a.before;
        save(); render();
        if (typeof showToast === 'function') showToast('Αναιρέθηκε.');
    }

    function wipe() {
        if (!rows.length) return;
        if (!window.confirm('Διαγραφή ΟΛΩΝ των ' + rows.length + ' υποθέσεων;\n\nΔεν αναιρείται. Κάνε πρώτα εξαγωγή αντιγράφου.')) return;
        rows = []; undoStack = []; draft = null; st.editId = null;
        save(); render();
        if (typeof showToast === 'function') showToast('Ο πίνακας άδειασε.');
    }

    // ------------------------------------------------------------
    // ΑΠΟ ΗΜΕΡΟΛΟΓΙΟ
    // ------------------------------------------------------------
    function ledgerCandidates() {
        try {
            const raw = JSON.parse(localStorage.getItem('kok_ledger_v1') || '[]');
            if (!Array.isArray(raw)) return [];
            return raw.filter(function (r) {
                return r && (r.licenseDays > 0 || r.documentDays > 0 || r.life);
            }).slice(0, 25);
        } catch (e) { return []; }
    }

    function importFromLedger() {
        const cands = ledgerCandidates();
        if (!cands.length) {
            if (typeof showToast === 'function') showToast('Δεν βρέθηκαν καταχωρημένες βεβαιώσεις με αφαίρεση στο ημερολόγιο.');
            return;
        }
        let added = 0;
        cands.forEach(function (r) {
            const base = new Date(r.ts);
            const iso = base.getFullYear() + '-' + String(base.getMonth() + 1).padStart(2, '0') + '-' + String(base.getDate()).padStart(2, '0');
            const ref = r.serial || ('ΗΜ-' + iso);
            if (r.licenseDays > 0 || r.life) {
                const exists = rows.some(function (x) { return x.ref === ref && x.type === 'adeia'; });
                if (!exists) {
                    rows.unshift({
                        uid: uid(), type: 'adeia', status: 'open', ref: ref,
                        service: '', person: '', plate: '',
                        opened: iso,
                        due: r.life ? '' : addDaysISO(iso, r.licenseDays),
                        note: r.life ? 'Δια βίου αφαίρεση — χωρίς ημερομηνία λήξης.'
                            : 'Από ημερολόγιο: ' + r.items.map(function (i) { return i.name; }).join(', '),
                        created: Date.now(), updated: Date.now()
                    });
                    added++;
                }
            }
            if (r.documentDays > 0) {
                const exists2 = rows.some(function (x) { return x.ref === ref && x.type === 'stoixeia'; });
                if (!exists2) {
                    rows.unshift({
                        uid: uid(), type: 'stoixeia', status: 'open', ref: ref,
                        service: '', person: '', plate: '',
                        opened: iso, due: addDaysISO(iso, r.documentDays),
                        note: 'Από ημερολόγιο: ' + r.items.map(function (i) { return i.name; }).join(', '),
                        created: Date.now(), updated: Date.now()
                    });
                    added++;
                }
            }
        });
        rows.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
        save(); render();
        if (typeof showToast === 'function') showToast(added ? 'Δημιουργήθηκαν ' + added + ' υποθέσεις από το ημερολόγιο.' : 'Οι υποθέσεις αυτές υπάρχουν ήδη.');
    }

    // ------------------------------------------------------------
    // ΦΙΛΤΡΑ
    // ------------------------------------------------------------
    function filtered() {
        const q = norm(st.q.trim());
        let out = rows.filter(function (r) {
            if (st.type !== 'all' && r.type !== st.type) return false;
            if (st.status === 'active' && (r.status === 'done' || r.status === 'dropped')) return false;
            if (st.status !== 'all' && st.status !== 'active' && r.status !== st.status) return false;
            if (st.urgent) {
                const u = urgency(r);
                if (u !== 'overdue' && u !== 'today' && u !== 'critical') return false;
            }
            if (!q) return true;
            return norm([r.ref, r.service, r.person, r.plate, r.note, TYPES[r.type] ? TYPES[r.type].label : ''].join(' ')).indexOf(q) >= 0;
        });
        const rank = { overdue: 0, today: 1, critical: 2, soon: 3, ok: 4, none: 5, closed: 6 };
        out.sort(function (a, b) {
            if (st.sort === 'due') {
                const ra = rank[urgency(a)], rb = rank[urgency(b)];
                if (ra !== rb) return ra - rb;
                const da = a.due || '9999-12-31', db = b.due || '9999-12-31';
                return da < db ? -1 : da > db ? 1 : 0;
            }
            if (st.sort === 'new') return (b.created || 0) - (a.created || 0);
            if (st.sort === 'old') return (a.created || 0) - (b.created || 0);
            if (st.sort === 'type') return (TYPES[a.type] ? TYPES[a.type].label : '').localeCompare(TYPES[b.type] ? TYPES[b.type].label : '', 'el');
            return (a.ref || '').localeCompare(b.ref || '', 'el');
        });
        return out;
    }

    function stats() {
        const active = rows.filter(function (r) { return r.status === 'open' || r.status === 'doing'; });
        const t = { total: rows.length, active: active.length, overdue: 0, today: 0, week: 0, done: 0 };
        rows.forEach(function (r) {
            if (r.status === 'done') { t.done++; return; }
            if (r.status === 'dropped') return;
            const u = urgency(r);
            if (u === 'overdue') t.overdue++;
            else if (u === 'today') t.today++;
            else if (u === 'critical' || u === 'soon') t.week++;
        });
        return t;
    }

    // ------------------------------------------------------------
    // ΕΞΑΓΩΓΗ / ΕΙΣΑΓΩΓΗ
    // ------------------------------------------------------------
    function download(name, text, mime) {
        try {
            const b = new Blob([text], { type: mime + ';charset=utf-8' });
            const u = URL.createObjectURL(b);
            const a = document.createElement('a');
            a.href = u; a.download = name;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
            return true;
        } catch (e) { return false; }
    }
    function cell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }

    function exportCsv() {
        const list = filtered();
        if (!list.length) { if (typeof showToast === 'function') showToast('Δεν υπάρχουν υποθέσεις για εξαγωγή.'); return; }
        const head = ['Τύπος', 'Αριθμός αναφοράς', 'Υπηρεσία', 'Πρόσωπο', 'Πινακίδα', 'Έναρξη', 'Προθεσμία', 'Ημέρες', 'Κατάσταση', 'Σημείωση'];
        const lines = [head.map(cell).join(';')];
        list.forEach(function (r) {
            const dl = daysLeft(r.due);
            lines.push([
                TYPES[r.type] ? TYPES[r.type].label : r.type, r.ref, r.service, r.person, r.plate,
                fmtDate(r.opened), fmtDate(r.due), dl === null ? '' : dl,
                STATUS[r.status] ? STATUS[r.status].label : r.status, r.note
            ].map(cell).join(';'));
        });
        const ok = download('ekremotites.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv');
        if (typeof showToast === 'function') showToast(ok ? 'Κατέβηκε το CSV (' + list.length + ' υποθέσεις).' : 'Η λήψη μπλοκαρίστηκε.');
    }

    function exportJson() {
        if (!rows.length) { if (typeof showToast === 'function') showToast('Δεν υπάρχουν υποθέσεις.'); return; }
        const ok = download('ekremotites.json', JSON.stringify({ schema: 1, exported: new Date().toISOString(), rows: rows }, null, 2), 'application/json');
        if (typeof showToast === 'function') showToast(ok ? 'Κατέβηκε αντίγραφο JSON.' : 'Η λήψη μπλοκαρίστηκε.');
    }

    function importJson(file) {
        const fr = new FileReader();
        fr.onload = function () {
            let p;
            try { p = JSON.parse(String(fr.result)); } catch (e) {
                if (typeof showToast === 'function') showToast('Μη έγκυρο JSON.'); return;
            }
            const inc = Array.isArray(p) ? p : (p && Array.isArray(p.rows) ? p.rows : null);
            if (!inc) { if (typeof showToast === 'function') showToast('Δεν βρέθηκαν υποθέσεις στο αρχείο.'); return; }
            const seen = {};
            rows.forEach(function (r) { seen[r.uid] = true; });
            let n = 0;
            inc.forEach(function (r) {
                if (!r || !r.uid || !TYPES[r.type] || seen[r.uid]) return;
                rows.push(r); seen[r.uid] = true; n++;
            });
            save(); render();
            if (typeof showToast === 'function') showToast('Προστέθηκαν ' + n + ' υποθέσεις.');
        };
        fr.onerror = function () { if (typeof showToast === 'function') showToast('Δεν διαβάστηκε το αρχείο.'); };
        fr.readAsText(file, 'utf-8');
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('dkStyles')) return;
        const s = document.createElement('style');
        s.id = 'dkStyles';
        s.textContent = [
            '#dkOverlay{position:fixed;inset:0;z-index:10007;background:rgba(4,21,46,.76);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#dkOverlay.on{display:flex}',
            '#dkOverlay *{box-sizing:border-box}',
            '.dk-card{width:100%;max-width:700px;height:96vh;display:flex;flex-direction:column;background:#ECF0F6;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -18px 60px rgba(4,21,46,.58)}',
            '.dk-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 54%,#3A2050);color:#fff}',
            '.dk-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.dk-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.dk-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.dk-search{padding:10px 12px;background:#0B1F3A}',
            '.dk-search input{width:100%;height:44px;padding:0 13px;border-radius:12px;border:1.5px solid rgba(217,179,108,.4);background:rgba(255,255,255,.09);color:#fff;font:inherit;font-size:14px}',
            '.dk-search input::placeholder{color:#93A9C6}',
            '.dk-search input:focus{outline:0;border-color:#D9B36C;background:rgba(255,255,255,.15)}',
            '.dk-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.dk-tools::-webkit-scrollbar{height:7px}',
            '.dk-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.dk-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.dk-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.dk-tool{flex:0 0 auto;height:36px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.dk-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.dk-tool.go{background:linear-gradient(135deg,#16A34A,#0F7A37);border-color:#0F7A37;color:#fff}',
            '.dk-tool.hot{background:#DC2626;border-color:#DC2626;color:#fff}',
            '.dk-tool select{background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;max-width:132px}',
            '.dk-tool select option{color:#0F172A}',
            '.dk-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(80px,1fr));gap:7px;padding:11px 12px;background:#DFE6EF;border-bottom:1px solid #C7D3E2}',
            '.dk-stat{background:#fff;border:1px solid #D0DAE7;border-radius:11px;padding:9px 10px;border-top:3px solid #D0DAE7}',
            '.dk-stat b{display:block;font-size:19px;font-weight:900;line-height:1.1;color:#0B1F3A;font-variant-numeric:tabular-nums}',
            '.dk-stat span{display:block;font-size:8.5px;font-weight:800;letter-spacing:.6px;color:#5B6B80;text-transform:uppercase;margin-top:2px}',
            '.dk-stat.overdue{border-top-color:#DC2626}.dk-stat.overdue b{color:#DC2626}',
            '.dk-stat.today{border-top-color:#EA580C}.dk-stat.today b{color:#EA580C}',
            '.dk-stat.week{border-top-color:#D97706}.dk-stat.week b{color:#D97706}',
            '.dk-stat.done{border-top-color:#16A34A}.dk-stat.done b{color:#16A34A}',
            '.dk-stat.active{border-top-color:#2563EB}',
            '.dk-body{flex:1;overflow-y:auto;padding:12px 14px 20px;scrollbar-width:thin;scrollbar-color:#D9B36C #D9E1EB}',
            '.dk-body::-webkit-scrollbar{width:11px}',
            '.dk-body::-webkit-scrollbar-track{background:#D9E1EB;border-radius:8px}',
            '.dk-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #D9E1EB;background-clip:padding-box}',
            '.dk-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.dk-group{margin:14px 0 8px;font-size:10px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;padding-bottom:5px;border-bottom:2px solid #D9B36C;color:#5B6B80;display:flex;align-items:center;gap:7px}',
            '.dk-group:first-child{margin-top:0}',
            '.dk-group.overdue{border-bottom-color:#DC2626;color:#991B1B}',
            '.dk-group.today{border-bottom-color:#EA580C;color:#9A3412}',
            '.dk-group.critical{border-bottom-color:#D97706;color:#92400E}',
            '.dk-group em{font-style:normal;background:#fff;border:1px solid #D0DAE7;border-radius:999px;padding:1px 8px;font-size:9.5px}',
            '.dk-row{background:#fff;border:1px solid #D0DAE7;border-left:5px solid #D0DAE7;border-radius:13px;padding:11px 12px;margin-bottom:8px;box-shadow:0 2px 10px rgba(11,31,58,.05)}',
            '.dk-row.overdue{border-left-color:#DC2626;background:linear-gradient(100deg,#FFF5F5,#fff 58%)}',
            '.dk-row.today{border-left-color:#EA580C;background:linear-gradient(100deg,#FFF8F3,#fff 58%)}',
            '.dk-row.critical{border-left-color:#D97706}',
            '.dk-row.soon{border-left-color:#EAB308}',
            '.dk-row.ok{border-left-color:#16A34A}',
            '.dk-row.none{border-left-color:#94A3B8}',
            '.dk-row.closed{border-left-color:#CBD5E1;opacity:.72}',
            '.dk-top{display:flex;align-items:flex-start;gap:10px}',
            '.dk-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:#EEF3F9}',
            '.dk-ic svg{width:17px;height:17px;stroke:#0B1F3A;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
            '.dk-row.overdue .dk-ic{background:#FEE2E2}.dk-row.overdue .dk-ic svg{stroke:#991B1B}',
            '.dk-row.today .dk-ic{background:#FFEDD5}.dk-row.today .dk-ic svg{stroke:#9A3412}',
            '.dk-main{flex:1;min-width:0}',
            '.dk-main b{display:block;font-size:calc(13.5px * var(--dk-scale,1));font-weight:800;color:#0B1F3A;line-height:1.3}',
            '.dk-main span{display:block;font-size:11.5px;color:#5B6B80;margin-top:2px;line-height:1.45}',
            '.dk-due{flex:0 0 auto;text-align:right}',
            '.dk-due b{display:block;font-size:20px;font-weight:900;line-height:1;color:#0B1F3A;font-variant-numeric:tabular-nums}',
            '.dk-due span{display:block;font-size:9px;font-weight:800;letter-spacing:.5px;color:#5B6B80;text-transform:uppercase;margin-top:3px;white-space:nowrap}',
            '.dk-row.overdue .dk-due b,.dk-row.overdue .dk-due span{color:#DC2626}',
            '.dk-row.today .dk-due b,.dk-row.today .dk-due span{color:#EA580C}',
            '.dk-row.critical .dk-due b{color:#D97706}',
            '.dk-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}',
            '.dk-tag{font-size:9.5px;font-weight:800;letter-spacing:.4px;padding:3px 8px;border-radius:6px;background:#EEF3F9;color:#42536B}',
            '.dk-tag.blue{background:#DBEAFE;color:#1E40AF}',
            '.dk-tag.violet{background:#EDE9FE;color:#5B21B6}',
            '.dk-tag.red{background:#FEE2E2;color:#991B1B}',
            '.dk-tag.amber{background:#FEF3C7;color:#92400E}',
            '.dk-tag.crimson{background:#FCE7F3;color:#9D174D}',
            '.dk-tag.slate{background:#E2E8F0;color:#334155}',
            '.dk-tag.green{background:#DCFCE7;color:#166534}',
            '.dk-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}',
            '.dk-act{height:33px;padding:0 11px;border-radius:9px;border:1.5px solid #D0DAE7;background:#F2F6FA;color:#0B1F3A;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer}',
            '.dk-act:hover{border-color:#D9B36C;background:#FFF7E6}',
            '.dk-act.p{background:linear-gradient(135deg,#16A34A,#0F7A37);border-color:#0F7A37;color:#fff}',
            '.dk-act.g{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.dk-act.dz{color:#991B1B;border-color:#FCA5A5;background:#FEF2F2}',
            '.dk-note{margin-top:8px;font-size:11.5px;line-height:1.5;color:#42536B;background:#F7F9FC;border-left:3px solid #D9B36C;padding:7px 9px;border-radius:0 8px 8px 0}',
            '.dk-empty{text-align:center;color:#5B6B80;font-size:13px;padding:28px 14px;background:#fff;border:2px dashed #D0DAE7;border-radius:14px;line-height:1.6}',
            '.dk-gate{background:#fff;border:2px dashed #C5D0E0;border-radius:16px;padding:22px 18px;text-align:center}',
            '.dk-gate h3{margin:0 0 8px;font-size:16px;font-weight:800;color:#0B1F3A}',
            '.dk-gate p{margin:0 0 10px;font-size:12.5px;line-height:1.6;color:#42536B}',
            '.dk-gate .warn{background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:11px;font-size:12px;line-height:1.55;color:#7F1D1D;text-align:left;margin-bottom:14px}',
            '.dk-gate button{min-height:48px;padding:0 22px;border:0;border-radius:12px;background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A;font:inherit;font-size:14px;font-weight:800;cursor:pointer}',
            '.dk-hint{font-size:11px;color:#5B6B80;line-height:1.5;margin:12px 2px 0}',
            '.dk-form{position:absolute;inset:0;background:#ECF0F6;display:none;flex-direction:column;z-index:3}',
            '.dk-form.on{display:flex}',
            '.dk-fhead{display:flex;align-items:center;gap:10px;padding:13px 16px;background:#0B1F3A;color:#fff;border-bottom:2px solid #D9B36C}',
            '.dk-fhead b{font-size:15px;font-weight:800;flex:1}',
            '.dk-fhead button{width:34px;height:34px;border-radius:9px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;cursor:pointer;font-size:14px}',
            '.dk-fbody{flex:1;overflow-y:auto;padding:14px;scrollbar-width:thin;scrollbar-color:#D9B36C #D9E1EB}',
            '.dk-fbody::-webkit-scrollbar{width:10px}',
            '.dk-fbody::-webkit-scrollbar-track{background:#D9E1EB;border-radius:8px}',
            '.dk-fbody::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:8px}',
            '.dk-f{margin-bottom:12px}',
            '.dk-f label{display:block;font-size:9.5px;font-weight:800;letter-spacing:.8px;color:#5B6B80;text-transform:uppercase;margin-bottom:5px}',
            '.dk-f input,.dk-f select,.dk-f textarea{width:100%;padding:11px 12px;border-radius:11px;border:1.5px solid #D0DAE7;background:#fff;color:#0F172A;font:inherit;font-size:14px}',
            '.dk-f textarea{min-height:80px;resize:vertical;line-height:1.5}',
            '.dk-f input:focus,.dk-f select:focus,.dk-f textarea:focus{outline:0;border-color:#D9B36C;box-shadow:0 0 0 3px rgba(217,179,108,.2)}',
            '.dk-f2{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
            '.dk-quick{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}',
            '.dk-quick button{height:31px;padding:0 10px;border-radius:8px;border:1.5px solid #D0DAE7;background:#F2F6FA;color:#42536B;font:inherit;font-size:11px;font-weight:700;cursor:pointer}',
            '.dk-quick button:hover{border-color:#D9B36C;background:#FFF7E6}',
            '.dk-ffoot{display:flex;gap:9px;padding:12px;background:#fff;border-top:1px solid #D0DAE7}',
            '.dk-ffoot button{flex:1;min-height:50px;border:0;border-radius:13px;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}',
            '.dk-save{background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A}',
            '.dk-cancel{background:#EEF3F9;color:#0B1F3A;border:1.5px solid #D0DAE7!important}'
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
        ov.id = 'dkOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Πίνακας εκκρεμοτήτων');
        ov.innerHTML =
            '<div class="dk-card">' +
            '<div class="dk-head"><div><h2>Εκκρεμότητες &amp; προθεσμίες</h2><small>ΤΟΠΙΚΟ · ΚΑΜΙΑ ΔΙΑΒΙΒΑΣΗ</small></div>' +
            '<button type="button" class="dk-x" data-dk-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="dk-search"><input data-dk-q placeholder="Αναζήτηση: αριθμός ΠΒΠ, υπηρεσία, πινακίδα…" autocomplete="off"></div>' +
            '<div class="dk-tools">' +
            '<button type="button" class="dk-tool go" data-dk-new>Νέα υπόθεση</button>' +
            '<label class="dk-tool">Τύπος <select data-dk-type><option value="all">Όλοι</option>' +
            Object.keys(TYPES).map(function (k) { return '<option value="' + k + '">' + esc(TYPES[k].label) + '</option>'; }).join('') +
            '</select></label>' +
            '<label class="dk-tool">Κατάσταση <select data-dk-status>' +
            '<option value="active">Ανοιχτές</option><option value="all">Όλες</option>' +
            '<option value="open">Εκκρεμούν</option><option value="doing">Σε εξέλιξη</option>' +
            '<option value="done">Ολοκληρωμένες</option><option value="dropped">Ματαιωμένες</option></select></label>' +
            '<label class="dk-tool">Ταξινόμηση <select data-dk-sort>' +
            '<option value="due">Προθεσμία</option><option value="new">Νεότερες</option>' +
            '<option value="old">Παλαιότερες</option><option value="type">Τύπος</option>' +
            '<option value="ref">Αριθμός</option></select></label>' +
            '<button type="button" class="dk-tool" data-dk-urgent></button>' +
            '<button type="button" class="dk-tool" data-dk-group></button>' +
            '<button type="button" class="dk-tool" data-dk-smaller>A−</button>' +
            '<button type="button" class="dk-tool" data-dk-bigger>A+</button>' +
            '<button type="button" class="dk-tool" data-dk-ledger>Από ημερολόγιο</button>' +
            '<button type="button" class="dk-tool" data-dk-csv>Εξαγωγή CSV</button>' +
            '<button type="button" class="dk-tool" data-dk-json>Αντίγραφο JSON</button>' +
            '<button type="button" class="dk-tool" data-dk-import>Εισαγωγή</button>' +
            '<button type="button" class="dk-tool" data-dk-undo>Αναίρεση</button>' +
            '<button type="button" class="dk-tool" data-dk-reset>Καθαρισμός φίλτρων</button>' +
            '<button type="button" class="dk-tool hot" data-dk-wipe>Διαγραφή όλων</button>' +
            '</div>' +
            '<div class="dk-stats" data-dk-stats></div>' +
            '<div class="dk-body" data-dk-body></div>' +
            '<div class="dk-form" data-dk-form>' +
            '<div class="dk-fhead"><b data-dk-ftitle>Νέα υπόθεση</b>' +
            '<button type="button" data-dk-fclose aria-label="Κλείσιμο φόρμας">✕</button></div>' +
            '<div class="dk-fbody" data-dk-fbody></div>' +
            '<div class="dk-ffoot">' +
            '<button type="button" class="dk-cancel" data-dk-fclose>Άκυρο</button>' +
            '<button type="button" class="dk-save" data-dk-fsave>Αποθήκευση</button>' +
            '</div></div>' +
            '<input type="file" accept=".json,application/json" data-dk-file style="display:none">' +
            '</div>';
        document.body.appendChild(ov);

        els = {
            ov: ov,
            q: ov.querySelector('[data-dk-q]'),
            type: ov.querySelector('[data-dk-type]'),
            status: ov.querySelector('[data-dk-status]'),
            sort: ov.querySelector('[data-dk-sort]'),
            urgent: ov.querySelector('[data-dk-urgent]'),
            group: ov.querySelector('[data-dk-group]'),
            stats: ov.querySelector('[data-dk-stats]'),
            body: ov.querySelector('[data-dk-body]'),
            form: ov.querySelector('[data-dk-form]'),
            ftitle: ov.querySelector('[data-dk-ftitle]'),
            fbody: ov.querySelector('[data-dk-fbody]'),
            file: ov.querySelector('[data-dk-file]')
        };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-dk-close]')) { closeDocket(); return; }
            if (hit('[data-dk-enable]')) { enableDocket(); return; }
            if (hit('[data-dk-new]')) { openForm(null); return; }
            if (hit('[data-dk-urgent]')) { st.urgent = !st.urgent; render(); return; }
            if (hit('[data-dk-group]')) { st.group = !st.group; render(); return; }
            if (hit('[data-dk-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-dk-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-dk-ledger]')) { importFromLedger(); return; }
            if (hit('[data-dk-csv]')) { exportCsv(); return; }
            if (hit('[data-dk-json]')) { exportJson(); return; }
            if (hit('[data-dk-import]')) { els.file.click(); return; }
            if (hit('[data-dk-undo]')) { undo(); return; }
            if (hit('[data-dk-wipe]')) { wipe(); return; }
            if (hit('[data-dk-reset]')) {
                st.q = ''; st.type = 'all'; st.status = 'active'; st.urgent = false; st.sort = 'due';
                els.q.value = ''; render(); return;
            }
            if (hit('[data-dk-fclose]')) { closeForm(); return; }
            if (hit('[data-dk-fsave]')) { collectForm(); commitDraft(); return; }
            const ed = hit('[data-dk-edit]');
            if (ed) { openForm(ed.getAttribute('data-dk-edit')); return; }
            const dn = hit('[data-dk-done]');
            if (dn) { setStatus(dn.getAttribute('data-dk-done'), 'done'); return; }
            const rp = hit('[data-dk-reopen]');
            if (rp) { setStatus(rp.getAttribute('data-dk-reopen'), 'open'); return; }
            const dr = hit('[data-dk-drop]');
            if (dr) { setStatus(dr.getAttribute('data-dk-drop'), 'dropped'); return; }
            const pp = hit('[data-dk-post]');
            if (pp) {
                const parts = pp.getAttribute('data-dk-post').split('|');
                postpone(parts[0], parseInt(parts[1], 10)); return;
            }
            const del = hit('[data-dk-del]');
            if (del) { removeRow(del.getAttribute('data-dk-del')); return; }
            const qd = hit('[data-dk-qdue]');
            if (qd) { quickDue(parseInt(qd.getAttribute('data-dk-qdue'), 10)); return; }
            const sv = hit('[data-dk-svc]');
            if (sv) { pickService(); return; }
        });

        els.q.addEventListener('input', function () { st.q = this.value; renderBody(); });
        els.type.addEventListener('change', function () { st.type = this.value; render(); });
        els.status.addEventListener('change', function () { st.status = this.value; render(); });
        els.sort.addEventListener('change', function () { st.sort = this.value; render(); });
        els.file.addEventListener('change', function () {
            if (this.files && this.files[0]) importJson(this.files[0]);
            this.value = '';
        });

        els.fbody.addEventListener('change', function (e) {
            if (e.target.matches('[data-dk-f-type]') && draft) {
                draft.type = e.target.value;
                const cfg = TYPES[draft.type];
                if (cfg && cfg.days > 0 && draft.opened) {
                    draft.due = addDaysISO(draft.opened, cfg.days);
                    const dueEl = els.fbody.querySelector('[data-dk-f-due]');
                    if (dueEl) dueEl.value = draft.due;
                }
            }
        });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key !== 'Escape') return;
            if (els.form.classList.contains('on')) closeForm();
            else closeDocket();
        });
    }

    function enableDocket() {
        if (!window.confirm('Ενεργοποίηση πίνακα εκκρεμοτήτων;\n\nΟι υποθέσεις αποθηκεύονται ΜΟΝΟ σε αυτή τη συσκευή. Μπορεί να περιέχουν ονόματα παραβατών και πινακίδες — δηλαδή προσωπικά δεδομένα τρίτων.\n\nΣυμπλήρωσε μόνο όσα είναι απαραίτητα για τη δική σου παρακολούθηση και διέγραψέ τα μόλις ολοκληρωθούν.')) return;
        enabled = true;
        try { localStorage.setItem(OPTIN, '1'); } catch (e) {}
        render();
        if (typeof showToast === 'function') showToast('Ο πίνακας ενεργοποιήθηκε.');
    }

    // ------------------------------------------------------------
    // ΦΟΡΜΑ
    // ------------------------------------------------------------
    function openForm(id) {
        if (!enabled) { if (typeof showToast === 'function') showToast('Ενεργοποίησε πρώτα τον πίνακα.'); return; }
        if (id) {
            const r = rows.find(function (x) { return x.uid === id; });
            if (!r) return;
            draft = JSON.parse(JSON.stringify(r));
            st.editId = id;
            els.ftitle.textContent = 'Επεξεργασία υπόθεσης';
        } else {
            draft = blankDraft();
            st.editId = null;
            els.ftitle.textContent = 'Νέα υπόθεση';
        }
        renderForm();
        els.form.classList.add('on');
    }

    function closeForm() {
        els.form.classList.remove('on');
        draft = null;
        st.editId = null;
    }

    function renderForm() {
        const d = draft;
        els.fbody.innerHTML =
            '<div class="dk-f"><label>Τύπος εκκρεμότητας</label>' +
            '<select data-dk-f-type>' + Object.keys(TYPES).map(function (k) {
                return '<option value="' + k + '"' + (d.type === k ? ' selected' : '') + '>' + esc(TYPES[k].label) + '</option>';
            }).join('') + '</select></div>' +
            '<div class="dk-f"><label>Αριθμός αναφοράς / ΠΒΠ / δελτίου</label>' +
            '<input data-dk-f-ref value="' + esc(d.ref) + '" placeholder="π.χ. 12345/2026"></div>' +
            '<div class="dk-f"><label>Υπηρεσία προέλευσης / αναφοράς</label>' +
            '<input data-dk-f-service value="' + esc(d.service) + '" placeholder="π.χ. Τμήμα Τροχαίας Καλαμαριάς">' +
            '<div class="dk-quick"><button type="button" data-dk-svc>Επιλογή από ευρετήριο υπηρεσιών</button></div></div>' +
            '<div class="dk-f2">' +
            '<div class="dk-f"><label>Πρόσωπο (προαιρετικό)</label>' +
            '<input data-dk-f-person value="' + esc(d.person) + '" placeholder="Ονοματεπώνυμο"></div>' +
            '<div class="dk-f"><label>Πινακίδα (προαιρετικό)</label>' +
            '<input data-dk-f-plate value="' + esc(d.plate) + '" placeholder="ΝΚΑ1234" style="text-transform:uppercase"></div>' +
            '</div>' +
            '<div class="dk-f2">' +
            '<div class="dk-f"><label>Ημερομηνία έναρξης</label>' +
            '<input type="date" data-dk-f-opened value="' + esc(d.opened) + '"></div>' +
            '<div class="dk-f"><label>Προθεσμία / λήξη</label>' +
            '<input type="date" data-dk-f-due value="' + esc(d.due) + '"></div>' +
            '</div>' +
            '<div class="dk-quick" style="margin-top:-4px;margin-bottom:12px">' +
            '<button type="button" data-dk-qdue="7">+7 ημ.</button>' +
            '<button type="button" data-dk-qdue="15">+15 ημ.</button>' +
            '<button type="button" data-dk-qdue="30">+30 ημ.</button>' +
            '<button type="button" data-dk-qdue="60">+60 ημ.</button>' +
            '<button type="button" data-dk-qdue="90">+90 ημ.</button>' +
            '<button type="button" data-dk-qdue="0">Καθαρισμός</button>' +
            '</div>' +
            '<div class="dk-f"><label>Κατάσταση</label>' +
            '<select data-dk-f-status>' + Object.keys(STATUS).map(function (k) {
                return '<option value="' + k + '"' + (d.status === k ? ' selected' : '') + '>' + esc(STATUS[k].label) + '</option>';
            }).join('') + '</select></div>' +
            '<div class="dk-f"><label>Σημείωση / ενέργειες</label>' +
            '<textarea data-dk-f-note placeholder="Τι εκκρεμεί, πού βρίσκεται ο φάκελος, επόμενη ενέργεια…">' + esc(d.note) + '</textarea></div>' +
            '<p class="dk-hint">Συμπλήρωσε μόνο τα στοιχεία που χρειάζεσαι για την παρακολούθηση. Όλα μένουν σε αυτή τη συσκευή και διαγράφονται οποιαδήποτε στιγμή.</p>';
    }

    function collectForm() {
        if (!draft) return;
        const g = function (sel) { const el = els.fbody.querySelector(sel); return el ? el.value : ''; };
        draft.type = g('[data-dk-f-type]') || 'allo';
        draft.ref = g('[data-dk-f-ref]').trim();
        draft.service = g('[data-dk-f-service]').trim();
        draft.person = g('[data-dk-f-person]').trim();
        draft.plate = g('[data-dk-f-plate]').trim().toUpperCase();
        draft.opened = g('[data-dk-f-opened]');
        draft.due = g('[data-dk-f-due]');
        draft.status = g('[data-dk-f-status]') || 'open';
        draft.note = g('[data-dk-f-note]').trim();
    }

    function quickDue(n) {
        collectForm();
        draft.due = n === 0 ? '' : addDaysISO(draft.opened || todayISO(), n);
        renderForm();
    }

    function pickService() {
        collectForm();
        if (typeof window.openServices !== 'function') {
            if (typeof showToast === 'function') showToast('Το ευρετήριο υπηρεσιών δεν είναι διαθέσιμο.');
            return;
        }
        const handler = function () {
            try {
                const raw = localStorage.getItem('kok_service_favs');
                if (raw) {
                    const favs = JSON.parse(raw);
                    const first = Object.keys(favs || {})[0];
                    if (first && typeof showToast === 'function') {
                        showToast('Σημείωσε την υπηρεσία στο πεδίο — το ευρετήριο άνοιξε σε νέο παράθυρο.');
                    }
                }
            } catch (e) {}
            window.removeEventListener('focus', handler);
        };
        window.addEventListener('focus', handler);
        closeForm();
        window.openServices();
        if (typeof showToast === 'function') showToast('Βρες την υπηρεσία, αντέγραψε το όνομα και ξανάνοιξε τη φόρμα.');
    }

    // ------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------
    function rowHtml(r) {
        const cfg = TYPES[r.type] || TYPES.allo;
        const u = urgency(r);
        const dl = daysLeft(r.due);
        const closed = (r.status === 'done' || r.status === 'dropped');
        const bigNum = closed ? '✓' : (dl === null ? '—' : (dl < 0 ? Math.abs(dl) : dl));
        const bigLbl = closed ? (STATUS[r.status] ? STATUS[r.status].label : '') : (dl === null ? 'χωρίς όριο' : (dl < 0 ? 'ημ. εκπρόθεσμο' : (dl === 0 ? 'σήμερα' : 'ημέρες')));

        return '<div class="dk-row ' + u + '">' +
            '<div class="dk-top">' +
            '<span class="dk-ic"><svg viewBox="0 0 24 24"><path d="' + cfg.icon + '"/></svg></span>' +
            '<div class="dk-main"><b>' + esc(r.ref || cfg.label) + '</b>' +
            '<span>' + esc(cfg.label) + (r.service ? ' · ' + esc(r.service) : '') +
            (r.person || r.plate ? '<br>' + esc([r.person, r.plate].filter(Boolean).join(' · ')) : '') + '</span></div>' +
            '<div class="dk-due"><b>' + bigNum + '</b><span>' + esc(bigLbl) + '</span></div>' +
            '</div>' +
            '<div class="dk-tags">' +
            '<span class="dk-tag ' + cfg.tone + '">' + esc(cfg.short) + '</span>' +
            '<span class="dk-tag ' + (STATUS[r.status] ? STATUS[r.status].tone : 'slate') + '">' + esc(STATUS[r.status] ? STATUS[r.status].label : r.status) + '</span>' +
            (r.due ? '<span class="dk-tag">Λήξη ' + esc(fmtDate(r.due)) + '</span>' : '') +
            (r.opened ? '<span class="dk-tag">Έναρξη ' + esc(fmtDate(r.opened)) + '</span>' : '') +
            '</div>' +
            (r.note ? '<div class="dk-note">' + esc(r.note) + '</div>' : '') +
            '<div class="dk-acts">' +
            (closed
                ? '<button type="button" class="dk-act g" data-dk-reopen="' + r.uid + '">Επαναφορά</button>'
                : '<button type="button" class="dk-act p" data-dk-done="' + r.uid + '">Ολοκλήρωση</button>' +
                  '<button type="button" class="dk-act" data-dk-post="' + r.uid + '|7">+7 ημ.</button>' +
                  '<button type="button" class="dk-act" data-dk-drop="' + r.uid + '">Ματαίωση</button>') +
            '<button type="button" class="dk-act" data-dk-edit="' + r.uid + '">Επεξεργασία</button>' +
            '<button type="button" class="dk-act dz" data-dk-del="' + r.uid + '">Διαγραφή</button>' +
            '</div></div>';
    }

    function gateHtml() {
        return '<div class="dk-gate">' +
            '<h3>Ο πίνακας είναι ανενεργός</h3>' +
            '<p>Παρακολούθησε επιδόσεις ΠΒΠ, προσκλήσεις, αφαιρέσεις αδειών και δικογραφίες με προθεσμίες και υπενθύμιση λήξης.</p>' +
            '<div class="warn"><strong>Προσοχή — προσωπικά δεδομένα τρίτων:</strong> οι υποθέσεις μπορεί να περιέχουν ονόματα παραβατών και πινακίδες. Αποθηκεύονται μόνο σε αυτή τη συσκευή και δεν αποστέλλονται πουθενά. Συμπλήρωσε μόνο όσα είναι αναγκαία, διέγραψε μόλις ολοκληρωθούν, και μην αφήνεις τη συσκευή ξεκλείδωτη σε τρίτους.</div>' +
            '<button type="button" data-dk-enable>Ενεργοποίηση πίνακα</button>' +
            '</div>';
    }

    const GROUP_LABEL = {
        overdue: 'Εκπρόθεσμες', today: 'Λήγουν σήμερα', critical: 'Επόμενες 3 ημέρες',
        soon: 'Επόμενη εβδομάδα', ok: 'Αργότερα', none: 'Χωρίς προθεσμία', closed: 'Κλειστές'
    };

    function renderBody() {
        if (!enabled) { els.body.innerHTML = gateHtml(); return; }
        const list = filtered();
        if (!list.length) {
            els.body.innerHTML = '<div class="dk-empty">' +
                (rows.length ? 'Καμία υπόθεση με αυτά τα φίλτρα.<br>Πάτα «Καθαρισμός φίλτρων» για να δεις όλες.'
                    : 'Δεν έχει καταχωρηθεί εκκρεμότητα.<br>Πάτα «Νέα υπόθεση» ή «Από ημερολόγιο» για αυτόματη δημιουργία από τις αφαιρέσεις.') +
                '</div>';
            return;
        }
        let html = '';
        if (st.group) {
            let last = null;
            const counts = {};
            list.forEach(function (r) { const u = urgency(r); counts[u] = (counts[u] || 0) + 1; });
            list.forEach(function (r) {
                const u = urgency(r);
                if (u !== last) {
                    last = u;
                    html += '<div class="dk-group ' + u + '">' + esc(GROUP_LABEL[u] || u) +
                        ' <em>' + counts[u] + '</em></div>';
                }
                html += rowHtml(r);
            });
        } else {
            html = list.map(rowHtml).join('');
        }
        html += '<p class="dk-hint">Οι προθεσμίες υπολογίζονται από την ημερομηνία που καταχωρείς — δεν αντικαθιστούν τον έλεγχο του φακέλου ή της επίσημης αλληλογραφίας. Οι εκπρόθεσμες εμφανίζονται πρώτες. Τα δεδομένα μένουν μόνο σε αυτή τη συσκευή· κάνε τακτικά «Αντίγραφο JSON».</p>';
        els.body.innerHTML = html;
        els.body.scrollTop = 0;
    }

    function render() {
        build();
        els.ov.style.setProperty('--dk-scale', st.scale);
        els.urgent.textContent = st.urgent ? 'Μόνο επείγοντα' : 'Όλες οι προθεσμίες';
        els.urgent.classList.toggle('hot', st.urgent);
        els.group.textContent = st.group ? 'Ομαδοποίηση: ON' : 'Ομαδοποίηση: OFF';
        els.group.classList.toggle('on', st.group);
        els.type.value = st.type;
        els.status.value = st.status;
        els.sort.value = st.sort;

        if (enabled) {
            const s = stats();
            els.stats.innerHTML =
                '<div class="dk-stat active"><b>' + s.active + '</b><span>Ανοιχτές</span></div>' +
                '<div class="dk-stat overdue"><b>' + s.overdue + '</b><span>Εκπρόθεσμες</span></div>' +
                '<div class="dk-stat today"><b>' + s.today + '</b><span>Σήμερα</span></div>' +
                '<div class="dk-stat week"><b>' + s.week + '</b><span>7 ημέρες</span></div>' +
                '<div class="dk-stat done"><b>' + s.done + '</b><span>Ολοκλ.</span></div>' +
                '<div class="dk-stat"><b>' + s.total + '</b><span>Σύνολο</span></div>';
        } else {
            els.stats.innerHTML = '<div class="dk-stat"><b>OFF</b><span>Ανενεργό</span></div>';
        }
        renderBody();
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openDocket() {
        build();
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
    }

    function closeDocket() {
        if (!els || !els.ov.classList.contains('on')) return;
        if (els.form.classList.contains('on')) closeForm();
        els.ov.classList.remove('on');
        syncLock();
    }

    // ------------------------------------------------------------
    // BADGE ΣΤΟ ΜΕΝΟΥ
    // ------------------------------------------------------------
    function paintMenuBadge() {
        const btn = document.getElementById('dkMenuBtn');
        if (!btn) return;
        const label = btn.querySelector('[data-dk-menu-label]');
        if (!label) return;
        if (!enabled) { label.textContent = 'Εκκρεμότητες & προθεσμίες'; return; }
        const s = stats();
        const hot = s.overdue + s.today;
        label.textContent = hot > 0
            ? 'Εκκρεμότητες — ' + hot + (s.overdue ? ' (' + s.overdue + ' εκπρόθεσμες)' : ' σήμερα')
            : 'Εκκρεμότητες — ' + s.active + ' ανοιχτές';
    }

    function mountRow() {
        if (document.getElementById('dkMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'dkMenuBtn';
        btn.setAttribute('onclick', 'openDocket()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/></svg>' +
            '<span data-dk-menu-label>Εκκρεμότητες &amp; προθεσμίες</span>';
        const list = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < list.length; i++) {
            if (/Ημερολόγιο|Υπηρεσίες|Έλεγχος βεβαίωσης|Υπολογιστής/.test(list[i].textContent || '')) {
                sheet.insertBefore(btn, list[i]); placed = true; break;
            }
        }
        if (!placed) sheet.appendChild(btn);
        paintMenuBadge();
    }

    function init() {
        styles();
        mountRow();
        setInterval(function () { if (enabled) paintMenuBadge(); }, 60000);
        document.addEventListener('click', function () { setTimeout(paintMenuBadge, 120); });
        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            if (q === 'docket' || h === 'docket') {
                u.searchParams.delete('quick'); u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(openDocket, 500);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 360);

    window.openDocket = openDocket;
    window.closeDocket = closeDocket;
})();