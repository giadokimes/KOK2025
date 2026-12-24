// ============================================================
// recidivism.js — Υπολογιστής υποτροπής (άρθρο 110 ν.5209/2025)
// Αυτόνομο: δημιουργεί το δικό του panel, δεν πειράζει άλλα αρχεία.
// Συνεργάζεται με app.js (selectedIds, expandedCards, render,
// updateSelectionUI, focusViolation, syncModalLock).
// ============================================================

(function () {
    'use strict';

    // ------------------------------------------------------------
    // ΧΑΡΤΗΣ ΥΠΟΤΡΟΠΩΝ
    // track 'a' = 110§3α/4α (βασική κλίμακα)
    // track 'b' = 110§3β/4β (σοβαρές / με ατύχημα)
    // exception: racing | alcohol | abandon
    // targets: id εγγραφής στο data.js ανά φορά διάπραξης
    // ------------------------------------------------------------
// ΕΝΗΜΕΡΩΣΗ ν.5370/2026 (ΦΕΚ Α' 220/22.12.2026), ανάγνωση 24.12.2026:
// Διορθώθηκαν οι παραπομπές των ομάδων «ίδιας παράβασης» κατά το νέο 110§3:
// 16§9 (όχι 16§8), Ρ-2 αντί Ρ-1, +44§1 (κινητό), +37§2β/δγ/37§3 (παιδιά),
// +30§5ε και 38§2δ (ομάδα βδ), +7§3 και 38§2ιη (ΑμεΑ).
// Τα ποσά και οι διάρκειες ελέγχθηκαν και είναι ήδη σωστά κατά το νέο 110.
// ΕΚΚΡΕΜΕΙ ΔΟΜΙΚΑ (απαιτεί απόφαση, δεν αλλάχθηκε αυτόματα):
// α) 110§3αα: αλκοόλ 46§7α,β,γ λογίζονται ΩΣ Η ΙΔΙΑ παράβαση — τα alc_low
//    και alc_high πρέπει να ενοποιηθούν ως ομάδα, με εξαίρεση >1,10 (2.000/7έτη,
//    4.000/10έτη) και παραπομπή σε 110§3α/4α, ΟΧΙ §3β.
// β) 46§8 (ουσίες): παραμένει 110§3β/4β με εξαίρεση 7/10 έτη.
// γ) 50§2 (άρνηση ακινητοποίησης): ΔΕΝ περιλαμβάνεται πλέον στο 110§3 —
//    η ομάδα stopcmd και το id 158 δεν έχουν ρητή βάση υποτροπής.
// δ) 24§9δ (>200 χλμ): λογίζεται ίδια και με την ομάδα αδ και με την αη.
// ε) 110§1: παράνομη στάθμευση που συνεχίζεται πέραν 3 ωρών = νέα παράβαση
//    και υποτροπή, χωρίς όμως κλιμάκωση στο 110§3 για απλή Ε1-Β στάθμευση.

// ν.5370/2026 ά.34 → 110§3α αα: οι περ. α), β) και γ) του 46§7 λογίζονται
// ΩΣ Η ΙΔΙΑ παράβαση (προστέθηκε η περ. γ). Η ομάδα alc_low καλύπτει πλέον
// όλες τις βαθμίδες. Η εξαίρεση 2.000€/7έτη και 4.000€/10έτη κρίνεται από
// την ΤΡΕΧΟΥΣΑ μέτρηση («όταν ο υπότροπος καταλαμβάνεται»).
// Η alc_high παραμένει ως έχει και αφορά τοξικές ουσίες (46§8).
// ΕΚΚΡΕΜΕΙ: δεν υπάρχει κάρτα βάσης για 46§8 (ουσίες) στο data.js.

// ν.5370/2026 ά.37§2 → 114§3: για την εφαρμογή του άρθρου 110 λαμβάνονται
// υπόψη ΜΟΝΟ παραβάσεις που διαπράττονται από την ισχύ του ν.5209/2025
// (13.9.2025). Παλαιότερες παραβάσεις δεν προσμετρώνται.
// Αφαιρέθηκε η ομάδα stopcmd (50§2 — άρνηση ακινητοποίησης): δεν
// περιλαμβάνεται πλέον στο 110§3. Το id 158 παραμένει στο data.js.
// 110§3αε: διαγράφηκε «και από τους συνεπιβάτες» — ζώνη/κράνος μόνο οδηγοί.
// ΕΚΚΡΕΜΕΙ ΔΟΜΙΚΑ: το 24§9δ (>200) λογίζεται ίδια παράβαση και με την
// ομάδα αδ (κόντρες) και με την αη (υπέρβαση ≥50) — γέφυρα δύο ομάδων.

// ΚΛΕΙΣΙΜΟ ΚΕΝΩΝ — ΦΕΚ Α' 220/22.12.2026, ανάγνωση 24.12.2026:
// 1) 110§3αβ / §3ββ: «λογίζονται ως η ίδια παράβαση» = ΜΟΝΟ Ρ-29 και
//    επιτόπια στροφή. Το Ρ-2 (STOP) προστίθεται χωριστά — ίδιες κυρώσεις,
//    ξεχωριστή ομάδα μέτρησης.
// 2) 24§9δ (>200): ίδια παράβαση και με αδ (κόντρες) και με αη (≥50).
//    Η εξαίρεση κρίνεται από την ΤΡΕΧΟΥσα: >200 -> 4.000€/2έτη και
//    8.000€/4έτη· ≥50 -> 1.000€/180ημ και 2.000€/1έτος.
// 3) 110§3αι: «παρ. 4 του άρθρου 38» ενώ 38§11δ/106§1β λένε παρ. 2.
//    Παρόραμα του νόμου — κρατείται η παρ. 2, σημειώνεται ρητά.
// ΝΟΜΟΘΕΤΙΚΑ ΚΕΝΑ που δεν συμπληρώνονται: 37§2δα/δβ (το 37§4α εξαιρεί
// όλη την περ. δ, το §4β καλύπτει μόνο τη δγ)· μονόδρομος 2 λωρίδες χωρίς
// διαγραμμίσεις (24§1)· 87§1/93§2/97§1 χωρίς πρόστιμο οδηγού.
// ΣΕΣΟ: βαθμοί ποινής ΠΑΡΑΜΕΝΟΥΝ ΩΣ ΕΧΟΥΝ.

// ΚΛΕΙΣΙΜΟ ΚΕΝΩΝ — ΦΕΚ Α' 220/22.12.2026, ανάγνωση 24.12.2026:
// 1) 110§3αβ / §3ββ: η φράση «λογίζονται ως η ίδια παράβαση» καλύπτει
//    ΜΟΝΟ τη Ρ-29 και την επιτόπια στροφή. Η Ρ-2 (STOP) προστίθεται
//    χωριστά, χωρίς τη φράση. Γι' αυτό stop (base 42) και r29 (base 44)
//    είναι ξεχωριστές ομάδες. Η κλιμάκωση είναι ίδια (110§3α/4α, §3β),
//    γι' αυτό μοιράζονται τα ίδια ids-στόχους 122/123/124.
//    Η Ρ-1 (id 43) ΔΕΝ περιλαμβάνεται στο 110§3 — καμία κλιμάκωση.
// 2) 24§9δ (>200): λογίζεται ίδια παράβαση και με την αδ (κόντρες) και
//    με την αη (>=50). Προστέθηκαν διασταυρούμενες επιλογές και στις δύο
//    ομάδες. Η εξαίρεση ii)/αβ) κρίνεται από την ΤΡΕΧΟΥσα παράβαση:
//    >200 -> 4.000€/2έτη και 8.000€/4έτη· >=50 -> 1.000€/180ημ και 2.000€/1έτος.
// 3) 110§3αι παραπέμπει στις «περ. ιζ) και ιη) της παρ. 4 του άρθρου 38»,
//    ενώ το 38§11δ και το 106§1β στην παρ. 2. Παρόραμα του νόμου.
//    Κρατείται η παρ. 2 και σημειώνεται ρητά στην παραπομπή.
// ΠΑΡΑΜΕΝΟΥΝ ΝΟΜΟΘΕΤΙΚΑ ΚΕΝΑ — δεν συμπληρώνονται από μνήμη:
// * 37§2δα/δβ: το νέο 37§4α εξαιρεί ολόκληρη την περ. δ, ενώ το §4β
//   καλύπτει μόνο την υποπερ. δγ. Δεν προκύπτει ρητή κατάταξη.
// * 24§1: μονόδρομος με 2 λωρίδες ΧΩΡΙΣ κατά μήκος διαγραμμίσεις δεν
//   εμπίπτει ρητά σε κανέναν από τους δύο καταλόγους 30/50.
// * 87§1, 93§2, 97§1: δεν προβλέπουν διοικητικό πρόστιμο οδηγού.
// ΣΕΣΟ: οι βαθμοί ποινής ΠΑΡΑΜΕΝΟΥΝ ΩΣ ΕΧΟΥΝ. Καμία αλλαγή.

    const MAP = [
        {
            key: 'red', label: 'Ερυθρός σηματοδότης', base: 51, article: '9§3',
            variants: [
                { label: 'Χωρίς ατύχημα', track: 'a', exception: null, targets: { 2: 119, 3: 120, 4: 120 } },
                { label: 'Με ατύχημα', track: 'b', exception: null, targets: { 2: 121 } }
            ]
        },
        {
            key: 'stop', label: 'STOP (Ρ-2) — χωριστή ομάδα', base: 42, article: '7§11α, 7§11β',
            variants: [
                { label: 'Χωρίς ατύχημα', track: 'a', exception: null, targets: { 2: 122, 3: 123, 4: 123 } },
                { label: 'Με ατύχημα', track: 'b', exception: null, targets: { 2: 124 } }
            ]
        },
        {
            key: 'r29', label: 'Ρ-29 / επιτόπια στροφή — ίδια παράβαση', base: 44, article: '7§3, 7§11α-β, 33§2α',
            variants: [
                { label: 'Χωρίς ατύχημα', track: 'a', exception: null, targets: { 2: 122, 3: 123, 4: 123 } },
                { label: 'Με ατύχημα', track: 'b', exception: null, targets: { 2: 124 } }
            ]
        },
        {
            key: 'mobile', label: 'Χρήση κινητού / ακουστικών', base: 227, article: '17§2, 44§1',
            variants: [
                { label: 'Χωρίς ατύχημα', track: 'a', exception: null, targets: { 2: 228, 3: 229, 4: 229 } },
                { label: 'Με ατύχημα ή κίνδυνο', track: 'b', exception: null, targets: { 2: 159 } }
            ]
        },
        {
            key: 'lea', label: 'Κίνηση στη ΛΕΑ', base: 58, article: '33§9',
            variants: [{ label: 'Βασική', track: 'a', exception: null, targets: { 2: 125, 3: 126, 4: 126 } }]
        },
        {
            key: 'speed50', label: 'Υπέρβαση ≥50 χλμ/ω · και >200 χλμ/ω', base: 66, article: '24§9γ, 24§9δ',
            variants: [
                { label: 'Τρέχουσα: υπέρβαση ≥50 χλμ/ω', track: 'a', exception: null, targets: { 2: 141, 3: 142, 4: 142 } },
                { label: 'Τρέχουσα: >200 χλμ/ω (εξαίρεση αδ)', track: 'a', exception: 'racing', targets: { 2: 243, 3: 242, 4: 242 } }
            ]
        },
        {
            key: 'racing', label: 'Κόντρες / συναγωνισμός / >200 χλμ/ω · και ≥50', base: 67, article: '16§9, 23§5, 24§9γ-δ',
            variants: [
                { label: 'Τρέχουσα: κόντρα / συναγωνισμός / >200 χλμ/ω', track: 'a', exception: 'racing', targets: { 2: 243, 3: 242, 4: 242 } },
                { label: 'Τρέχουσα: υπέρβαση ≥50 χλμ/ω', track: 'a', exception: null, targets: { 2: 141, 3: 142, 4: 142 } }
            ]
        },
        {
            key: 'alc_low', label: 'Αλκοόλ — όλες οι βαθμίδες (ίδια παράβαση)', base: 111, article: '46§7α,β,γ',
            variants: [
                { label: 'Τρέχουσα μέτρηση έως 1,10 g/l', track: 'a', exception: null, targets: { 2: 144, 3: 145, 4: 145 } },
                { label: 'Τρέχουσα μέτρηση άνω 1,10 g/l', track: 'a', exception: 'alcohol', targets: { 2: 146, 3: 240, 4: 240 } }
            ]
        },
        {
            key: 'alc_high', label: 'Αλκοόλ άνω 1,10 g/l ή τοξικές ουσίες', base: 113, article: '46§7γ, 46§8',
            variants: [{ label: 'Ειδική εξαίρεση', track: 'b', exception: 'alcohol', targets: { 2: 146, 3: 240, 4: 240 } }]
        },
        {
            key: 'abandon', label: 'Εγκατάλειψη ατυχήματος', base: 62, article: '47§2',
            variants: [{ label: 'Ειδική εξαίρεση', track: 'b', exception: 'abandon', targets: { 2: 155, 3: 241, 4: 241 } }]
        },
        {
            key: 'nolic', label: 'Οδήγηση χωρίς ισχύουσα άδεια', base: 95, article: '98§4',
            variants: [{ label: 'Βασική', track: 'b', exception: null, targets: { 2: 160, 3: 161, 4: 161 } }]
        },
        {
            key: 'rail', label: 'Προτεραιότητα / σιδηροδρομική διάβαση (ομάδα βδ)', base: 57, article: '30§5ε, 31§1β,γ,δ, 38§2δ',
            variants: [{ label: 'Ομάδα βδ — με ή χωρίς ατύχημα', track: 'b', exception: null, targets: { 2: 152 } }]
        },
                {
            key: 'belt', label: 'Μη χρήση ζώνης / κράνους', base: 104, article: '16§5, 16§6',
            variants: [{ label: 'Βασική', track: 'a', exception: null, targets: { 2: 162, 3: 163, 4: 163 } }]
        },
        {
            key: 'child', label: 'Παιδικά καθίσματα / συγκράτηση ανηλίκου', base: 104, article: '16§5, 37§2β, 37§2δγ, 37§3',
            variants: [{ label: 'Βασική', track: 'a', exception: null, targets: { 2: 164, 3: 165, 4: 165 } }]
        },
        {
            key: 'amea', label: 'Στάθμευση σε χώρο / ράμπα ΑμεΑ', base: 3, article: '38§2ιστ,ιζ,ιη, 7§3 — το 110§3αι γράφει «παρ. 4», παρόραμα',
            variants: [{ label: 'Βασική', track: 'a', exception: null, targets: { 2: 166, 3: 167, 4: 167 } }]
        }
    ];

    const TIMES = [
        { n: 2, label: '2η διάπραξη', sub: '1η υποτροπή' },
        { n: 3, label: '3η διάπραξη', sub: '2η υποτροπή' },
        { n: 4, label: '4η και άνω', sub: 'ίδιες με 3η (110§5)' }
    ];

    let st = { key: null, variant: 0, times: 2, q: '', scale: 1, onlyMissing: false };
    let els = null;

    // ------------------------------------------------------------
    // ΥΠΟΛΟΓΙΣΜΟΣ
    // ------------------------------------------------------------
    function compute(v, times) {
        const t = Math.max(2, Math.min(4, times));
        const third = t >= 3;
        const art = t === 2 ? '110§3' : (t === 3 ? '110§4' : '110§5 → 110§4');

        if (v.track === 'a') {
            if (v.exception === 'racing') {
                return third
                    ? { fine: 8000, days: 1460, dur: '4 έτη', article: art + 'α (εξαίρεση περ. αδ)', severe: true }
                    : { fine: 4000, days: 730, dur: '2 έτη', article: art + 'α (εξαίρεση περ. αδ)', severe: true };
            }
            if (v.exception === 'alcohol') {
                return third
                    ? { fine: 4000, days: 3650, dur: '10 έτη', article: art + 'α (εξαίρεση υποπερ. αα)', severe: true }
                    : { fine: 2000, days: 2555, dur: '7 έτη', article: art + 'α (εξαίρεση υποπερ. αα)', severe: true };
            }
            return third
                ? { fine: 2000, days: 365, dur: '1 έτος', article: art + 'α', severe: false }
                : { fine: 1000, days: 180, dur: '180 ημέρες', article: art + 'α', severe: false };
        }

        if (v.exception === 'alcohol') {
            return third
                ? { fine: 4000, days: 3650, dur: '10 έτη', article: art + 'β (εξαίρεση ουσιών)', severe: true }
                : { fine: 2000, days: 2555, dur: '7 έτη', article: art + 'β (εξαίρεση ουσιών)', severe: true };
        }
        if (v.exception === 'abandon') {
            return third
                ? { fine: 4000, life: true, dur: 'Δια βίου', article: art + 'β (εξαίρεση εγκατάλειψης)', severe: true }
                : { fine: 2000, days: 2555, dur: '7 έτη', article: art + 'β (εξαίρεση εγκατάλειψης)', severe: true };
        }
        return third
            ? { fine: 4000, days: 2920, dur: '8 έτη', article: art + 'β', severe: true }
            : { fine: 2000, days: 1460, dur: '4 έτη', article: art + 'β', severe: true };
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function norm(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    function money(n) { return n.toLocaleString('el-GR') + '€'; }
    function entry() { return MAP.find(function (m) { return m.key === st.key; }) || null; }
    function variant() {
        const e = entry();
        if (!e) return null;
        return e.variants[Math.min(st.variant, e.variants.length - 1)] || null;
    }
    function recordFor(v, times) {
        if (!v || typeof data === 'undefined' || !Array.isArray(data)) return null;
        const id = v.targets[times] || v.targets[3] || v.targets[2];
        if (!id) return null;
        return data.find(function (r) { return r.id === id; }) || null;
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('rcStyles')) return;
        const s = document.createElement('style');
        s.id = 'rcStyles';
        s.textContent = [
            '#rcOverlay{position:fixed;inset:0;z-index:10002;background:rgba(4,21,46,.66);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#rcOverlay.on{display:flex}',
            '#rcOverlay *{box-sizing:border-box}',
            '.rc-card{width:100%;max-width:520px;max-height:92vh;display:flex;flex-direction:column;background:#F2F5F9;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;box-shadow:0 -14px 50px rgba(4,21,46,.45);overflow:hidden}',
            '.rc-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(115deg,#0B1F3A,#173257 60%,#3A1F44);color:#fff}',
            '.rc-head h2{font-size:16px;font-weight:800;line-height:1.2;margin:0}',
            '.rc-head small{display:block;font-size:11px;font-weight:500;color:#D9B36C;margin-top:3px;letter-spacing:.4px}',
            '.rc-x{margin-left:auto;width:36px;height:36px;flex:0 0 auto;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.rc-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#0B1F3A;border-bottom:1px solid rgba(217,179,108,.3);scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.rc-tools::-webkit-scrollbar{height:7px}',
            '.rc-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.rc-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.rc-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.rc-tool{flex:0 0 auto;height:36px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.rc-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.rc-body{flex:1;overflow-y:auto;padding:14px;scrollbar-width:thin;scrollbar-color:#D9B36C #E4EAF2}',
            '.rc-body::-webkit-scrollbar{width:10px}',
            '.rc-body::-webkit-scrollbar-track{background:#E4EAF2;border-radius:8px}',
            '.rc-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #E4EAF2;background-clip:padding-box}',
            '.rc-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.rc-lab{font-size:10px;font-weight:800;letter-spacing:1.1px;color:#5B6B80;text-transform:uppercase;margin:0 0 7px}',
            '.rc-search{width:100%;height:42px;padding:0 12px;border-radius:12px;border:1.5px solid #DCE4EE;background:#fff;color:#0F172A;font:inherit;font-size:14px}',
            '.rc-search:focus{outline:0;border-color:#D9B36C;box-shadow:0 0 0 3px rgba(217,179,108,.22)}',
            '.rc-list{margin:9px 0 4px;display:flex;flex-direction:column;gap:6px;max-height:210px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#D9B36C #E4EAF2}',
            '.rc-list::-webkit-scrollbar{width:9px}',
            '.rc-list::-webkit-scrollbar-track{background:#E4EAF2;border-radius:7px}',
            '.rc-list::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:7px}',
            '.rc-pick{display:flex;align-items:center;gap:9px;width:100%;text-align:left;background:#fff;border:1.5px solid #DCE4EE;border-left:4px solid #DCE4EE;border-radius:11px;padding:10px 12px;font:inherit;font-size:calc(13px * var(--rc-scale,1));font-weight:600;color:#0F172A;cursor:pointer;min-height:48px;line-height:1.3}',
            '.rc-pick:hover{border-color:#D9B36C}',
            '.rc-pick.on{border-color:#D9B36C;border-left-color:#D9B36C;background:linear-gradient(100deg,#FFF7E6,#fff)}',
            '.rc-pick.b{border-left-color:#DC2626}',
            '.rc-pick.b.on{border-left-color:#DC2626}',
            '.rc-pick span{flex:1}',
            '.rc-pick em{font-style:normal;font-size:10px;font-weight:800;color:#5B6B80;background:#EEF3F9;border-radius:6px;padding:3px 7px;white-space:nowrap}',
            '.rc-seg{display:flex;gap:5px;background:#E4EAF2;border-radius:12px;padding:4px;margin-bottom:6px}',
            '.rc-seg button{flex:1;min-height:52px;border:0;border-radius:9px;background:transparent;color:#5B6B80;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;line-height:1.2;padding:6px 4px}',
            '.rc-seg button small{display:block;font-size:9.5px;font-weight:600;opacity:.8;margin-top:2px}',
            '.rc-seg button.on{background:#0B1F3A;color:#fff;box-shadow:0 2px 8px rgba(11,31,58,.25)}',
            '.rc-seg button.on small{color:#D9B36C;opacity:1}',
            '.rc-vseg{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}',
            '.rc-vseg button{flex:1 1 auto;min-height:40px;padding:0 12px;border-radius:10px;border:1.5px solid #DCE4EE;background:#fff;color:#5B6B80;font:inherit;font-size:12px;font-weight:700;cursor:pointer}',
            '.rc-vseg button.on{background:#DC2626;border-color:#DC2626;color:#fff}',
            '.rc-out{margin-top:12px;background:#fff;border:1px solid #DCE4EE;border-top:4px solid #D9B36C;border-radius:16px;padding:16px;box-shadow:0 4px 18px rgba(11,31,58,.08)}',
            '.rc-out.severe{border-top-color:#DC2626;background:linear-gradient(170deg,#FFF6F6,#fff 40%)}',
            '.rc-badge{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.9px;padding:4px 9px;border-radius:7px;background:#0B1F3A;color:#D9B36C}',
            '.rc-out.severe .rc-badge{background:#DC2626;color:#fff}',
            '.rc-fine{font-size:38px;font-weight:900;line-height:1;color:#DC2626;margin:10px 0 2px;font-variant-numeric:tabular-nums}',
            '.rc-dur{font-size:20px;font-weight:800;color:#0B1F3A;margin-bottom:10px}',
            '.rc-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}',
            '.rc-cell{background:#F2F5F9;border:1px solid #DCE4EE;border-radius:10px;padding:9px 10px}',
            '.rc-cell b{display:block;font-size:12.5px;font-weight:800;color:#0B1F3A;line-height:1.3}',
            '.rc-cell span{display:block;font-size:9.5px;font-weight:700;letter-spacing:.7px;color:#5B6B80;text-transform:uppercase;margin-bottom:3px}',
            '.rc-note{font-size:calc(12px * var(--rc-scale,1));line-height:1.55;color:#334155;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px;margin-top:10px}',
            '.rc-note b{color:#92400E}',
            '.rc-rec{font-size:11.5px;color:#5B6B80;line-height:1.5;margin-top:10px;border-left:3px solid #D9B36C;padding-left:9px}',
            '.rc-empty{text-align:center;color:#5B6B80;font-size:13px;padding:26px 12px;background:#fff;border:2px dashed #DCE4EE;border-radius:14px}',
            '.rc-foot{display:flex;gap:9px;padding:12px;background:#fff;border-top:1px solid #DCE4EE}',
            '.rc-foot button{flex:1;min-height:50px;border:0;border-radius:13px;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}',
            '.rc-add{background:linear-gradient(135deg,#D9B36C,#A8762F);color:#0B1F3A}',
            '.rc-view{background:#EEF3F9;color:#0B1F3A;border:1.5px solid #DCE4EE!important}',
            '.rc-foot button:disabled{opacity:.4;cursor:not-allowed}',
            '.rc-foot button:active{transform:scale(.98)}',
            '.rc-hint{font-size:11px;color:#5B6B80;line-height:1.5;margin:10px 2px 0}'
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
        ov.id = 'rcOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Υπολογιστής υποτροπής');
        ov.innerHTML =
            '<div class="rc-card">' +
            '<div class="rc-head"><div><h2>Υπολογιστής υποτροπής</h2><small>ΑΡΘΡΟ 110 · Ν.5209/2025</small></div>' +
            '<button type="button" class="rc-x" data-rc-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="rc-tools">' +
            '<button type="button" class="rc-tool" data-rc-missing></button>' +
            '<button type="button" class="rc-tool" data-rc-smaller>A−</button>' +
            '<button type="button" class="rc-tool" data-rc-bigger>A+</button>' +
            '<button type="button" class="rc-tool" data-rc-prev>‹ Προηγούμενη</button>' +
            '<button type="button" class="rc-tool" data-rc-next>Επόμενη ›</button>' +
            '<button type="button" class="rc-tool" data-rc-reset>Επαναφορά</button>' +
            '</div>' +
            '<div class="rc-body" data-rc-body></div>' +
            '<div class="rc-foot">' +
            '<button type="button" class="rc-view" data-rc-view>Προβολή κάρτας</button>' +
            '<button type="button" class="rc-add" data-rc-add>Επιλογή για PDF</button>' +
            '</div></div>';
        document.body.appendChild(ov);

        els = { ov: ov, body: ov.querySelector('[data-rc-body]'), add: ov.querySelector('[data-rc-add]'), view: ov.querySelector('[data-rc-view]'), missing: ov.querySelector('[data-rc-missing]') };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-rc-close]')) { closeRecidivism(); return; }
            const pick = hit('[data-rc-key]');
            if (pick) { st.key = pick.getAttribute('data-rc-key'); st.variant = 0; render(); return; }
            const tm = hit('[data-rc-times]');
            if (tm) { st.times = parseInt(tm.getAttribute('data-rc-times'), 10); render(); return; }
            const vr = hit('[data-rc-variant]');
            if (vr) { st.variant = parseInt(vr.getAttribute('data-rc-variant'), 10); render(); return; }
            if (hit('[data-rc-missing]')) { st.onlyMissing = !st.onlyMissing; render(); return; }
            if (hit('[data-rc-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-rc-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-rc-reset]')) { st = { key: null, variant: 0, times: 2, q: '', scale: st.scale, onlyMissing: false }; render(); return; }
            if (hit('[data-rc-prev]')) { step(-1); return; }
            if (hit('[data-rc-next]')) { step(1); return; }
            if (hit('[data-rc-add]')) { addToPdf(); return; }
            if (hit('[data-rc-view]')) { viewCard(); return; }
        });

        ov.addEventListener('input', function (e) {
            if (e.target.matches('[data-rc-q]')) { st.q = e.target.value; renderList(); }
        });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key === 'Escape') { closeRecidivism(); return; }
            if (e.key === 'ArrowRight') step(1);
            else if (e.key === 'ArrowLeft') step(-1);
        });
    }

    function filtered() {
        const q = norm(st.q.trim());
        return MAP.filter(function (m) {
            if (st.onlyMissing) {
                const has = m.variants.some(function (v) { return !!recordFor(v, st.times); });
                if (!has) return false;
            }
            if (!q) return true;
            return norm(m.label + ' ' + m.article).indexOf(q) >= 0;
        });
    }

    function step(dir) {
        const list = filtered();
        if (!list.length) return;
        let i = list.findIndex(function (m) { return m.key === st.key; });
        i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
        st.key = list[i].key;
        st.variant = 0;
        render();
    }

    function listHtml() {
        const list = filtered();
        if (!list.length) return '<div class="rc-empty">Δεν βρέθηκε παράβαση με αυτό το κριτήριο.</div>';
        return '<div class="rc-list">' + list.map(function (m) {
            const b = m.variants.some(function (v) { return v.track === 'b'; });
            const on = m.key === st.key;
            const rec = recordFor(m.variants[0], st.times);
            return '<button type="button" class="rc-pick' + (b ? ' b' : '') + (on ? ' on' : '') + '" data-rc-key="' + m.key + '">' +
                '<span>' + esc(m.label) + '</span>' +
                '<em>' + (rec ? 'id ' + rec.id : 'εκτός καταλόγου') + '</em></button>';
        }).join('') + '</div>';
    }

    function renderList() {
        const holder = els.body.querySelector('[data-rc-listwrap]');
        if (holder) holder.innerHTML = listHtml();
    }

    function render() {
        build();
        els.ov.style.setProperty('--rc-scale', st.scale);
        els.missing.textContent = st.onlyMissing ? 'Μόνο με εγγραφή' : 'Όλες οι παραβάσεις';
        els.missing.classList.toggle('on', st.onlyMissing);

        const e = entry();
        const v = variant();
        const res = v ? compute(v, st.times) : null;
        const rec = v ? recordFor(v, st.times) : null;

        let out = '';
        if (!e || !v || !res) {
            out = '<div class="rc-empty">Διάλεξε παράβαση για να δεις την κύρωση υποτροπής.</div>';
        } else {
            const exNote = v.exception === 'alcohol'
                ? '<div class="rc-note"><b>Ειδική εξαίρεση:</b> για αλκοόλ άνω του ορίου της 46§7γ και για τοξικές ουσίες η αφαίρεση είναι 7 έτη στη 2η και 10 έτη στην 3η διάπραξη — ανεξάρτητα από το αν προκλήθηκε ατύχημα.</div>'
                : v.exception === 'abandon'
                    ? '<div class="rc-note"><b>Ειδική εξαίρεση:</b> για εγκατάλειψη ατυχήματος η αφαίρεση είναι 7 έτη στη 2η διάπραξη και δια βίου στην 3η.</div>'
                    : v.exception === 'racing'
                        ? '<div class="rc-note"><b>Ειδική εξαίρεση:</b> για επίδειξη ικανότητας, αυτοσχέδιους αγώνες, συναγωνισμό ταχύτητας και οδήγηση άνω των 200 χλμ/ω τα πρόστιμα και οι αφαιρέσεις είναι αυξημένα (4.000€ / 2 έτη και 8.000€ / 4 έτη).</div>'
                        : v.track === 'b'
                            ? '<div class="rc-note"><b>Σοβαρή κατηγορία:</b> η παράβαση ανήκει στη λίστα της 110§3β — οι αφαιρέσεις είναι πολλαπλάσιες της βασικής κλίμακας.</div>'
                            : '';

            out =
                '<div class="rc-out' + (res.severe ? ' severe' : '') + '">' +
                '<span class="rc-badge">' + esc(TIMES.find(function (t) { return t.n === st.times; }).label.toUpperCase()) + '</span>' +
                '<div class="rc-fine">' + money(res.fine) + '</div>' +
                '<div class="rc-dur">Αφαίρεση άδειας: ' + esc(res.dur) + '</div>' +
                '<div class="rc-grid">' +
                '<div class="rc-cell"><span>Διάταξη</span><b>' + esc(res.article) + '</b></div>' +
                '<div class="rc-cell"><span>Βασική παράβαση</span><b>' + esc(e.article) + '</b></div>' +
                '<div class="rc-cell"><span>Εκδοχή</span><b>' + esc(v.label) + '</b></div>' +
                '<div class="rc-cell"><span>Εγγραφή καταλόγου</span><b>' + (rec ? 'id ' + rec.id : 'δεν υπάρχει') + '</b></div>' +
                '</div>' +
                exNote +
                (rec
                    ? '<div class="rc-rec"><strong>' + esc(rec.name) + '</strong><br>' + esc(rec.suspend || '') + '</div>'
                    : '<div class="rc-rec">Δεν υπάρχει έτοιμη εγγραφή για αυτή τη φορά στην εφαρμογή. Η κύρωση υπολογίζεται από το άρθρο 110 — καταγράφεται χειρόγραφα στη βεβαίωση.</div>') +
                '</div>';
        }

        els.body.innerHTML =
            '<p class="rc-lab">1 · Παράβαση</p>' +
            '<input class="rc-search" data-rc-q placeholder="Αναζήτηση: ερυθρός, κινητό, αλκοόλ…" value="' + esc(st.q) + '" autocomplete="off">' +
            '<div data-rc-listwrap>' + listHtml() + '</div>' +
            (e && e.variants.length > 1
                ? '<p class="rc-lab" style="margin-top:14px">2 · Εκδοχή</p><div class="rc-vseg">' +
                  e.variants.map(function (vv, i) {
                      return '<button type="button" class="' + (i === st.variant ? 'on' : '') + '" data-rc-variant="' + i + '">' + esc(vv.label) + '</button>';
                  }).join('') + '</div>'
                : '') +
            '<p class="rc-lab" style="margin-top:14px">' + (e && e.variants.length > 1 ? '3' : '2') + ' · Φορά διάπραξης εντός 5ετίας</p>' +
            '<div class="rc-seg">' + TIMES.map(function (t) {
                return '<button type="button" class="' + (t.n === st.times ? 'on' : '') + '" data-rc-times="' + t.n + '">' +
                    esc(t.label) + '<small>' + esc(t.sub) + '</small></button>';
            }).join('') + '</div>' +
            out +
            '<p class="rc-hint">Η υποτροπή κρίνεται εντός πέντε ετών. Αν ορίζεται μεγαλύτερο διάστημα αφαίρεσης, ως διάστημα παρακολούθησης ισχύει αυτό (110§5). Μετά την πάροδο χωρίς νέα παράβαση, κάθε νέα θεωρείται πρώτη. <strong>Υπολογίζονται μόνο παραβάσεις που διαπράχθηκαν από 13.9.2025</strong> — από την έναρξη ισχύος του ν.5209/2025 (114§3, όπως αντικαταστάθηκε με το ά.37§2 του ν.5370/2026). Η υποτροπή ισχύει ανεξάρτητα από τοπική ή χρονική εγγύτητα και ανεξάρτητα από το αν έχουν επιδοθεί οι εκθέσεις βεβαίωσης (110§1). Παράνομη στάθμευση που συνεχίζεται πέραν των τριών ωρών: νέα παράβαση και υποτροπή (110§1) — χωρίς κλιμάκωση στο 110§3 για απλή στάθμευση Ε1-Β. Στην ομάδα ζώνης/κράνους μετρούν πλέον μόνο οι ΟΔΗΓΟΙ, όχι οι συνεπιβάτες (110§3αε).</p>';

        els.add.disabled = !rec;
        els.view.disabled = !rec;
        els.add.textContent = rec ? 'Επιλογή για PDF (id ' + rec.id + ')' : 'Χωρίς εγγραφή στον κατάλογο';
    }

    function addToPdf() {
        const v = variant();
        const rec = v ? recordFor(v, st.times) : null;
        if (!rec) return;
        try {
            if (typeof selectedIds !== 'undefined' && selectedIds && typeof selectedIds.add === 'function') {
                selectedIds.add(rec.id);
            }
            if (typeof expandedCards !== 'undefined') expandedCards[rec.id] = true;
            if (typeof updateSelectionUI === 'function') updateSelectionUI();
            if (typeof render === 'function') render();
        } catch (err) { console.warn('recidivism add:', err); }
        closeRecidivism();
        if (typeof showToast === 'function') showToast('Προστέθηκε στη βεβαίωση: ' + rec.name);
        setTimeout(function () {
            if (typeof focusViolation === 'function') focusViolation(rec.id);
        }, 220);
    }

    function viewCard() {
        const v = variant();
        const rec = v ? recordFor(v, st.times) : null;
        if (!rec) return;
        try { if (typeof expandedCards !== 'undefined') expandedCards[rec.id] = true; } catch (err) {}
        closeRecidivism();
        setTimeout(function () {
            if (typeof focusViolation === 'function') focusViolation(rec.id);
        }, 200);
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openRecidivism(preselect) {
        build();
        if (preselect && MAP.some(function (m) { return m.key === preselect; })) {
            st.key = preselect;
            st.variant = 0;
        }
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
    }

    function closeRecidivism() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
    }

    // ------------------------------------------------------------
    // Κουμπί στο μενού «Περισσότερα»
    // ------------------------------------------------------------
    function mountRow() {
        if (document.getElementById('rcMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'rcMenuBtn';
        btn.setAttribute('onclick', 'openRecidivism()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>' +
            '<span>Υπολογιστής υποτροπής</span>';
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows.length; i++) {
            if (/Ειδοποιήσεις|Οδηγός χρήσης|Εγκατάσταση/.test(rows[i].textContent || '')) {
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
            if (q === 'recidivism' || u.hash === '#recidivism') {
                u.searchParams.delete('quick');
                u.hash = '';
                history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : ''));
                setTimeout(function () { openRecidivism(); }, 500);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 250);

    window.openRecidivism = openRecidivism;
    window.closeRecidivism = closeRecidivism;
})();