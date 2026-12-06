// ============================================================
// app.js – ΚΥΡΙΕΣ ΣΥΝΑΡΤΗΣΕΙΣ (v27.2)
// Collapsed cards, pagination, sort by severity, bottom nav
// + Greek stemmer, fuzzy, scenarios, per-token synonyms
// + Επιλογή οχήματος και εφαρμογή ημίσεος (38§11)
// + Διαχειριστής επιπέδων modal, ανθεκτική ανάλυση κυρώσεων
// ============================================================

const categoryIcons = {
    'στάθμευση': 'parkingCircle',
    'κίνηση': 'car',
    'σήμανση': 'signpost',
    'ταχύτητα': 'gauge',
    'ασφάλεια': 'shield',
    'έγγραφα': 'fileText',
    'φορτηγά': 'truck',
    'δίκυκλα': 'motorcycle',
    'ΕΠΗΟ': 'scooter',
    'επαγγελματικά': 'briefcase',
    'αλκοόλ': 'wineBottle',
    'υποτροπή': 'rotateLeft'
};

// ============================================================
// GREEK STEMMER (v2)
// ============================================================
const GREEK_SUFFIXES = [
    'ηδες', 'αδες',
    'ους', 'εων', 'ιων', 'εις',
    'ος', 'ου', 'ης', 'ων', 'ες', 'ας', 'οι', 'υς',
    'η', 'α', 'ο', 'ι', 'υ'
];

function stemGreek(word) {
    if (!word || word.length < 5) return word;
    for (const suf of GREEK_SUFFIXES) {
        if (word.length >= suf.length + 3 && word.endsWith(suf)) {
            return word.slice(0, -suf.length);
        }
    }
    return word;
}

// ============================================================
// LEVENSHTEIN (fuzzy)
// ============================================================
function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 99;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
        }
    }
    return dp[m][n];
}

// ============================================================
// SCENARIO CACHE
// ============================================================
let _scenarioCacheKey = null;
let _scenarioCacheValue = null;

function getScenarioMatchesCached(normalizedQuery) {
    if (_scenarioCacheKey === normalizedQuery) return _scenarioCacheValue;
    _scenarioCacheKey = normalizedQuery;
    _scenarioCacheValue = (typeof getScenarioMatches === 'function')
        ? getScenarioMatches(normalizedQuery)
        : new Set();
    return _scenarioCacheValue;
}

// ============================================================
// STOPWORDS
// ============================================================
const STOPWORDS = new Set([
    'ο', 'η', 'το', 'οι', 'τα', 'του', 'της', 'των', 'τον', 'την', 'τους', 'τις',
    'ενας', 'μια', 'ενα', 'μία', 'ένας', 'ένα',
    'σε', 'με', 'για', 'απο', 'από', 'προς', 'κατα', 'κατά', 'μετα', 'μετά',
    'πριν', 'μεχρι', 'μέχρι', 'επι', 'επί', 'δια', 'διά', 'παρα', 'παρά',
    'περι', 'περί', 'υπο', 'υπό', 'ανα', 'ανά', 'αντι', 'αντί', 'εκτος', 'εκτός',
    'εντος', 'εντός', 'στο', 'στη', 'στην', 'στον', 'στους', 'στις', 'στα',
    'και', 'ή', 'αλλα', 'αλλά', 'ομως', 'όμως', 'ενω', 'ενώ',
    'καθως', 'καθώς', 'ωστε', 'ώστε', 'γιατι', 'γιατί', 'επειδη', 'επειδή',
    'αφου', 'αφού', 'οταν', 'όταν', 'οπου', 'όπου', 'οπως', 'όπως',
    'οτι', 'ότι', 'πως', 'να', 'θα', 'αν', 'μη', 'μην', 'δεν',
    'που', 'αυτο', 'αυτό', 'αυτη', 'αυτή', 'αυτος', 'αυτός', 'αυτα', 'αυτά',
    'αυτες', 'αυτές', 'αυτοι', 'αυτοί', 'οποιος', 'όποιος', 'οποια', 'όποια',
    'οποιο', 'όποιο', 'καθε', 'κάθε', 'καποιος', 'κάποιος', 'καποια', 'κάποια',
    'καποιο', 'κάποιο', 'αλλος', 'άλλος', 'αλλη', 'άλλη', 'αλλο', 'άλλο',
    'πολυ', 'πολύ', 'λιγο', 'λίγο', 'πανω', 'πάνω', 'κατω', 'κάτω',
    'μεσα', 'μέσα', 'εξω', 'έξω', 'μπροστα', 'μπροστά', 'πισω', 'πίσω',
    'διπλα', 'δίπλα', 'κοντα', 'κοντά', 'μακρια', 'μακριά', 'τωρα', 'τώρα',
    'τοτε', 'τότε', 'παντα', 'πάντα', 'ποτε', 'ποτέ', 'ηδη', 'ήδη',
    'ακομα', 'ακόμα', 'μονο', 'μόνο', 'μαζι', 'μαζί', 'χωρις', 'χωρίς',
    'ειναι', 'είναι', 'εχει', 'έχει', 'κανει', 'κάνει', 'γινεται', 'γίνεται',
    'μπορει', 'μπορεί', 'πρεπει', 'πρέπει', 'θελει', 'θέλει',
    'κλπ', 'κ.λπ.', 'κα', 'κ.ά.', 'πχ', 'π.χ.', 'δηλαδη', 'δηλαδή'
]);

// ============================================================
// STATE
// ============================================================
const PAGE_SIZE = 30;
let visibleCount = PAGE_SIZE;
let currentSort = 'severity-asc';
let currentFilter = 'all';
let showFavorites = false;
let activeKeyword = null;

const VEHICLE_KEY = 'kok_vehicle';
const VEHICLES = [
    { id: 'car',   label: 'ΙΧ',       full: 'Επιβατικό Ι.Χ.' },
    { id: 'moto',  label: 'Μοτο',     full: 'Μοτοσικλέτα / Μοτοποδήλατο' },
    { id: 'truck', label: 'Φορτηγό',  full: 'Φορτηγό' },
    { id: 'epho',  label: 'ΕΠΗΟ',     full: 'Ελαφρό Προσωπικό Ηλεκτρικό Όχημα' }
];

let currentVehicle = (function () {
    try {
        const saved = localStorage.getItem(VEHICLE_KEY);
        return VEHICLES.some(v => v.id === saved) ? saved : 'car';
    } catch (e) { return 'car'; }
})();

let favorites = (() => {
    try {
        return JSON.parse(localStorage.getItem('kok_favorites')) || {};
    } catch (e) {
        console.warn('Corrupt favorites, resetting');
        return {};
    }
})();

let expandedCards = {};
let openDescriptions = {};
const selectedIds = new Set();

// ============================================================
// HELPERS
// ============================================================
function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
}

function safeCall(fnName) {
    try {
        if (typeof window[fnName] === 'function') window[fnName]();
    } catch (e) { /* προαιρετικό hook */ }
}

function money(n) {
    if (typeof n !== 'number') return String(n);
    return (Math.round(n * 100) / 100).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + '€';
}

// ============================================================
// ΟΧΗΜΑ — ήμισυ προστίμου μόνο για μοτοποδήλατα/μοτοσικλέτες
// και μόνο στις παραβάσεις όπου το προβλέπει ο νόμος (38§11).
// Το ήμισυ αφορά το ΠΡΟΣΤΙΜΟ, όχι τις αφαιρέσεις.
// ============================================================
function isHalfApplied(v) {
    return currentVehicle === 'moto' && v && v.half === true && typeof v.fine === 'number';
}

function effectiveFine(v) {
    if (!v || typeof v.fine !== 'number') return v ? v.fine : 0;
    return isHalfApplied(v) ? v.fine / 2 : v.fine;
}

function anyHalfApplied(list) {
    return list.some(isHalfApplied);
}

function vehicleStyles() {
    if (document.getElementById('kokVehicleStyles')) return;
    const st = document.createElement('style');
    st.id = 'kokVehicleStyles';
    st.textContent = [
        '.kok-vehicle{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 12px 0;padding:9px 12px;background:linear-gradient(120deg,#0B1F3A,#173257);border:1px solid rgba(217,179,108,.38);border-radius:14px;box-shadow:0 3px 14px rgba(11,31,58,.16)}',
        '.kok-vehicle-label{font-size:10.5px;font-weight:800;letter-spacing:1.1px;color:#D9B36C;text-transform:uppercase}',
        '.kok-vehicle-seg{display:flex;gap:4px;background:rgba(255,255,255,.08);border-radius:11px;padding:3px;flex:1 1 210px;min-width:0;overflow-x:auto;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
        '.kok-vehicle-seg::-webkit-scrollbar{height:6px}',
        '.kok-vehicle-seg::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
        '.kok-vehicle-seg::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
        '.kok-vehicle-seg::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
        '.kok-vehicle-seg button{flex:1 0 auto;min-height:38px;padding:0 13px;border:0;border-radius:9px;background:transparent;color:#C3D3E8;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;transition:background .16s,color .16s,transform .12s}',
        '.kok-vehicle-seg button:hover{background:rgba(255,255,255,.1);color:#fff}',
        '.kok-vehicle-seg button:active{transform:scale(.96)}',
        '.kok-vehicle-seg button.on{background:linear-gradient(135deg,#D9B36C,#C0904A);color:#0B1F3A;box-shadow:0 2px 8px rgba(217,179,108,.35)}',
        '.kok-vehicle-note{font-size:11px;font-weight:700;color:#0B1F3A;background:#D9B36C;padding:5px 9px;border-radius:8px;white-space:nowrap}',
        '.kok-vehicle-note[hidden]{display:none}',
        '.kok-fine-was{margin-left:6px;font-size:13px;font-weight:600;color:#7C8AA0;text-decoration:line-through}',
        '.badge-half.kok-half-on{background:#16A34A!important;color:#fff!important;border-color:#16A34A!important}',
        '.kok-pdf-half{font-size:11px;font-weight:600;color:#8A6D2F;margin-left:6px}',
        'body.dark .kok-vehicle{background:linear-gradient(120deg,#081426,#12294A)}',
        '@media(max-width:520px){.kok-vehicle{margin:10px 10px 0;padding:8px 10px}.kok-vehicle-note{flex:1 1 100%;text-align:center}}'
    ].join('\n');
    document.head.appendChild(st);
}

function paintVehicleBar() {
    const bar = document.getElementById('kokVehicleBar');
    if (!bar) return;
    bar.querySelectorAll('[data-vehicle]').forEach(function (b) {
        const on = b.getAttribute('data-vehicle') === currentVehicle;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const note = document.getElementById('kokVehicleNote');
    if (note) {
        if (currentVehicle === 'moto') {
            note.hidden = false;
            note.textContent = 'Ήμισυ στα πρόστιμα στάθμευσης (38§11)';
        } else {
            note.hidden = true;
            note.textContent = '';
        }
    }
}

function mountVehicleBar() {
    if (document.getElementById('kokVehicleBar')) { paintVehicleBar(); return; }
    vehicleStyles();

    const bar = document.createElement('div');
    bar.className = 'kok-vehicle';
    bar.id = 'kokVehicleBar';
    bar.innerHTML =
        '<span class="kok-vehicle-label">Όχημα</span>' +
        '<div class="kok-vehicle-seg" role="group" aria-label="Τύπος οχήματος">' +
        VEHICLES.map(function (v) {
            return '<button type="button" data-vehicle="' + v.id + '" title="' + escapeHtml(v.full) + '">' + escapeHtml(v.label) + '</button>';
        }).join('') +
        '</div>' +
        '<span class="kok-vehicle-note" id="kokVehicleNote" hidden></span>';

    const anchor = document.querySelector('.filters-wrapper') || document.querySelector('.sort-wrapper');
    if (anchor && anchor.parentNode) {
        anchor.parentNode.insertBefore(bar, anchor);
    } else {
        const hdr = document.querySelector('.header');
        if (hdr && hdr.parentNode) hdr.parentNode.insertBefore(bar, hdr.nextSibling);
        else document.body.insertBefore(bar, document.body.firstChild);
    }

    bar.addEventListener('click', function (e) {
        const btn = e.target.closest ? e.target.closest('[data-vehicle]') : null;
        if (!btn) return;
        setVehicle(btn.getAttribute('data-vehicle'));
    });

    paintVehicleBar();
}

function setVehicle(id) {
    if (!VEHICLES.some(v => v.id === id) || id === currentVehicle) return;
    currentVehicle = id;
    try { localStorage.setItem(VEHICLE_KEY, id); } catch (e) {}
    paintVehicleBar();
    render();
    updateSelectionUI();

    if (typeof showToast === 'function') {
        if (id === 'moto') showToast('Μοτοσικλέτα: εφαρμόζεται ήμισυ στα πρόστιμα στάθμευσης (38§11).');
        else if (id === 'epho') showToast('ΕΠΗΟ: ισχύουν οι ειδικοί κανόνες του άρθρου 44 — χωρίς ήμισυ.');
        else showToast('Όχημα: ' + (VEHICLES.find(v => v.id === id) || {}).full);
    }
}

// ============================================================
// ΔΙΑΧΕΙΡΙΣΤΗΣ ΕΠΙΠΕΔΩΝ MODAL
// ============================================================
const MODAL_LAYERS = [
    { id: 'callSheetOverlay',  kind: 'exists', close: function () { closeCallSheet(); } },
    { id: 'otaPickerOverlay',  kind: 'exists', close: function () { if (typeof window.closeOtaPicker === 'function') window.closeOtaPicker(); } },
    { id: 'faOverlay',         kind: 'class',  cls: 'on',   close: function () { if (typeof window.closeFirstAidLightbox === 'function') window.closeFirstAidLightbox(); } },
    { id: 'signModal',         kind: 'flex',   close: function () { if (typeof window.closeSignModal === 'function') window.closeSignModal(); } },
    { id: 'updateModal',       kind: 'flex',   close: function () { closeUpdateModal(); } },
    { id: 'vehicleCheckModal', kind: 'flex',   close: function () { if (typeof window.closeVehicleCheck === 'function') window.closeVehicleCheck(); } },
    { id: 'guideModal',        kind: 'flex',   close: function () { if (typeof window.closeGuideModal === 'function') window.closeGuideModal(); } },
    { id: 'moreSheet',         kind: 'class',  cls: 'open', close: function () { if (typeof window.closeMoreSheet === 'function') window.closeMoreSheet(); } },
    { id: 'alphaSheet',        kind: 'class',  cls: 'open', close: function () { if (typeof window.closeAlphaSheet === 'function') window.closeAlphaSheet(); } }
];

function layerIsOpen(layer) {
    const el = document.getElementById(layer.id);
    if (!el) return false;
    if (layer.kind === 'exists') return true;
    if (layer.kind === 'class') return el.classList.contains(layer.cls);
    if (layer.kind === 'flex') {
        const d = el.style.display;
        return d === 'flex' || d === 'block';
    }
    return false;
}

function anyLayerOpen() {
    return MODAL_LAYERS.some(layerIsOpen);
}

function syncModalLock() {
    if (anyLayerOpen()) {
        document.body.classList.add('modal-open');
    } else {
        document.body.classList.remove('modal-open');
        document.body.style.overflow = '';
    }
}

function closeTopLayer() {
    for (const layer of MODAL_LAYERS) {
        if (layerIsOpen(layer)) {
            try { layer.close(); } catch (e) { /* αγνοείται */ }
            syncModalLock();
            return true;
        }
    }
    return false;
}

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (closeTopLayer()) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
    }
}, true);

document.addEventListener('keydown', function () { setTimeout(syncModalLock, 0); });
document.addEventListener('click', function () { setTimeout(syncModalLock, 0); });
document.addEventListener('touchend', function () { setTimeout(syncModalLock, 0); }, { passive: true });

function bindBackdrops() {
    ['signModal', 'updateModal', 'vehicleCheckModal', 'guideModal'].forEach(function (id) {
        const el = document.getElementById(id);
        if (!el || el.dataset.kokBackdrop === '1') return;
        el.dataset.kokBackdrop = '1';
        el.addEventListener('click', function (e) {
            if (e.target !== el) return;
            const layer = MODAL_LAYERS.find(function (l) { return l.id === id; });
            if (layer && layerIsOpen(layer)) {
                try { layer.close(); } catch (err) { /* αγνοείται */ }
                syncModalLock();
            }
        });
    });
}

// ============================================================
// SAFE WRAPPERS για signs.js
// plain=true αφαιρεί τα onclick (στα PDF δεν υπάρχει openSignModal)
// ============================================================
function safeReplaceSignCodes(text, id, plain) {
    try {
        if (typeof replaceSignCodes === 'function' &&
            typeof signImageMap !== 'undefined' &&
            signImageMap && typeof signImageMap === 'object') {
            const html = replaceSignCodes(text, id);
            return plain ? String(html).replace(/\s+onclick="[^"]*"/gi, '') : html;
        }
    } catch (e) { console.warn('signReplace:', e); }
    return escapeHtml(text);
}

function safeRenderSignIcons(text, id) {
    try {
        if (typeof renderSignIconsRow === 'function' &&
            typeof signImageMap !== 'undefined' &&
            signImageMap && typeof signImageMap === 'object') {
            return renderSignIconsRow(text, id);
        }
    } catch (e) { console.warn('signIcons:', e); }
    return '';
}

function safeStripSignCodes(text) {
    try {
        if (typeof stripSignCodesForDisplay === 'function') {
            return stripSignCodesForDisplay(text);
        }
    } catch (e) { console.warn('signStrip:', e); }
    return text;
}

// ============================================================
// ΑΝΑΖΗΤΗΣΗ — Normalize + Stopwords
// ============================================================
function normalizeText(text) {
    if (!text) return '';
    return text.toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function removeStopwords(text) {
    return text.split(/\s+/).filter(w => w.length > 0 && !STOPWORDS.has(w)).join(' ');
}

// ============================================================
// CORPUS INDEX — υπολογίζεται ΜΙΑ φορά
// ============================================================
let _corpusCache = null;
let _corpusKey = '';

function getCorpus() {
    const key = (typeof DATA_VERSION !== 'undefined' ? DATA_VERSION : '') + ':' + data.length;
    if (_corpusCache && _corpusKey === key) return _corpusCache;
    const map = new Map();
    for (const v of data) {
        const raw = [
            v.name,
            v.article,
            v.category,
            v.details || '',
            v.fullDescription || ''
        ].join(' ');
        const noStop = removeStopwords(normalizeText(raw));
        const words = noStop.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
        const stems = words.map(stemGreek);
        map.set(v.id, {
            noStop,
            words,
            wordSet: new Set(words),
            stemSet: new Set(stems)
        });
    }
    _corpusCache = map;
    _corpusKey = key;
    return map;
}

// ============================================================
// QUERY MATCHER
// ============================================================
function buildQueryMatcher(query) {
    const q = removeStopwords(normalizeText(query).trim());
    if (!q) return () => true;

    const qTokens = q.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const expandedTokens = qTokens.map(tok => {
        const syns = (typeof expandQuery === 'function')
            ? expandQuery(tok).map(normalizeText)
            : [tok];
        return Array.from(new Set([tok, ...syns]));
    });
    const tokenStems = expandedTokens.map(list =>
        list.map(t => ({ word: t, stem: stemGreek(t) }))
    );

    const corpus = getCorpus();

    return function matches(violation) {
        const entry = corpus.get(violation.id);
        if (!entry) return false;
        const { words, wordSet, stemSet, noStop } = entry;

        return tokenStems.every(tokenSynonyms => {
            return tokenSynonyms.some(({ word: eq, stem: eqStem }) => {
                if (!eq) return false;
                if (wordSet.has(eq)) return true;
                if (eqStem.length >= 3 && stemSet.has(eqStem)) return true;
                const minPrefix = /^\d/.test(eq) ? 2 : 3;
                if (eq.length >= minPrefix && words.some(w => w.startsWith(eq))) return true;
                if (eq.length >= 5 && noStop.includes(eq)) return true;
                if (eq.length >= 5) {
                    for (let i = 0; i < words.length; i++) {
                        const w = words[i];
                        if (w.length >= 5 && Math.abs(w.length - eq.length) <= 1 && levenshtein(w, eq) <= 1) return true;
                    }
                }
                return false;
            });
        });
    };
}

// ============================================================
// ΑΝΑΛΥΣΗ ΚΥΡΩΣΕΩΝ
// ============================================================
function parseSanctions(text) {
    const out = {
        licenseDays: 0,
        documentDays: 0,
        immobilizationDays: 0,
        lifeLicense: false,
        notes: []
    };
    if (!text || text === '-') return out;

    const raw = String(text);
    if (/δια\s*βίου/i.test(raw)) out.lifeLicense = true;

    raw.split('+').forEach(function (part) {
        const seg = part.trim();
        if (!seg) return;

        if (/απαγόρευση\s+εισόδου/i.test(seg)) { out.notes.push(seg); return; }

        const isDoc = /στοιχ/i.test(seg);
        const isImmob = /ακινητοπ/i.test(seg);
        const m = seg.match(/(\d+)(?:\s*[-–]\s*(\d+))?\s*([\p{L}.]+)/u);

        if (!m) {
            if (seg !== '-') out.notes.push(seg);
            return;
        }

        const n = parseInt(m[2] || m[1], 10);
        const unit = m[3].toLowerCase();
        let days = 0;

        if (unit.startsWith('ημερ') || unit.startsWith('ημ')) days = n;
        else if (unit.startsWith('μήν') || unit.startsWith('μην')) days = n * 30;
        else if (unit.startsWith('έτ') || unit.startsWith('ετ') || unit.startsWith('χρόν') || unit.startsWith('χρον')) days = n * 365;
        else if (unit.startsWith('ώρ') || unit.startsWith('ωρ')) { out.notes.push(seg); return; }
        else { out.notes.push(seg); return; }

        if (isImmob) out.immobilizationDays += days;
        else if (isDoc) out.documentDays += days;
        else out.licenseDays += days;
    });

    return out;
}

function hasSigma(v) {
    const src = (v.details || '') + ' ' + (v.suspend || '');
    return /(^|[^Α-Ωα-ω])Σ([^Α-Ωα-ω]|$)/.test(src);
}

// ============================================================
// SORT — scenario boost ως ΠΡΩΤΟ κλειδί
// ============================================================
function getSeverityScore(v) {
    return typeof v.severity === 'number' ? v.severity : 99;
}

function sortData(items, boostIds = null) {
    const hasBoost = !!(boostIds && boostIds.size > 0);
    const boostOf = v => (hasBoost && boostIds.has(v.id)) ? 0 : 1;

    return [...items].sort(function (a, b) {
        if (hasBoost) {
            const d = boostOf(a) - boostOf(b);
            if (d !== 0) return d;
        }
        switch (currentSort) {
            case 'severity-asc': {
                const d = getSeverityScore(a) - getSeverityScore(b);
                return d !== 0 ? d : a.id - b.id;
            }
            case 'severity-desc': {
                const d = getSeverityScore(b) - getSeverityScore(a);
                return d !== 0 ? d : a.id - b.id;
            }
            case 'alphabetical': {
                const d = a.name.localeCompare(b.name, 'el');
                return d !== 0 ? d : a.id - b.id;
            }
            default:
                return a.id - b.id;
        }
    });
}

function setSort(sortType) {
    currentSort = sortType;
    visibleCount = PAGE_SIZE;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============================================================
// KEYWORDS
// ============================================================
function setKeyword(keyword) {
    activeKeyword = (activeKeyword === keyword) ? null : keyword;
    visibleCount = PAGE_SIZE;
    updateActiveKeywordIndicator();
    render();
}

function clearKeyword() {
    activeKeyword = null;
    updateActiveKeywordIndicator();
    visibleCount = PAGE_SIZE;
    render();
}

function updateActiveKeywordIndicator() {
    const indicator = document.getElementById('activeKeywordIndicator');
    if (!indicator) return;
    if (activeKeyword) {
        indicator.style.display = 'flex';
        const label = indicator.querySelector('.active-keyword-label');
        if (label) label.textContent = activeKeyword;
    } else {
        indicator.style.display = 'none';
    }
}

// ============================================================
// RENDER — Main
// ============================================================
function render() {
    if (typeof data === 'undefined' || !Array.isArray(data) || data.length === 0) {
        const container = document.getElementById('listContainer');
        if (container) {
            container.innerHTML = '<div class="empty"><span class="icon">' +
                (typeof icon === 'function' ? icon('rotateLeft', 'icon-svg') : '') +
                '</span>Φόρτωση δεδομένων...</div>';
        }
        return;
    }

    mountVehicleBar();

    const queryEl = document.getElementById('searchInput');
    const query = queryEl ? queryEl.value : '';
    const container = document.getElementById('listContainer');
    const countEl = document.getElementById('countText');
    const favIndicator = document.getElementById('favIndicator');
    const favCount = document.getElementById('favCount');

    const matches = buildQueryMatcher(query);
    const normalizedQ = removeStopwords(normalizeText(query).trim());
    const scenarioIds = normalizedQ.length >= 3
        ? getScenarioMatchesCached(normalizedQ)
        : new Set();

    let filtered = data.filter(v => {
        if (showFavorites && !favorites[v.id]) return false;
        if (currentFilter !== 'all' && v.category !== currentFilter) return false;
        if (activeKeyword && typeof keywordIndex !== 'undefined') {
            const ids = keywordIndex[activeKeyword] || [];
            if (!ids.includes(v.id)) return false;
        }
        if (scenarioIds.has(v.id)) return true;
        return matches(v);
    });

    filtered = sortData(filtered, scenarioIds);

    if (countEl) countEl.textContent = filtered.length + ' από ' + data.length + ' παραβάσεις';

    if (favIndicator) {
        if (showFavorites) {
            favIndicator.style.display = 'inline';
            if (favCount) favCount.textContent = getFavorites().length;
        } else {
            favIndicator.style.display = 'none';
        }
    }

    if (filtered.length === 0) {
        container.innerHTML = '<div class="empty"><span class="icon">' +
            (typeof icon === 'function' ? icon('search', 'icon-svg') : '') +
            '</span>Δεν βρέθηκαν παραβάσεις<br><span style="font-size:13px;">Δοκίμασε άλλη λέξη-κλειδί</span></div>';
        safeCall('updateBodyPadding');
        return;
    }

    const visible = filtered.slice(0, visibleCount);
    const hasMore = filtered.length > visibleCount;

    let html = visible.map(v => renderCard(v)).join('');

    if (hasMore) {
        html += `
        <div class="load-more-wrap">
            <button class="load-more-btn" onclick="loadMore()">
                ${icon('chevronDown', 'icon-svg')}
                Φόρτωσε περισσότερες (${filtered.length - visibleCount} ακόμα)
            </button>
        </div>
        `;
    }

    container.innerHTML = html;
    safeCall('updateBodyPadding');
}

function loadMore() {
    visibleCount += PAGE_SIZE;
    render();
}

// ============================================================
// RENDER — Single Card
// ============================================================
function renderCard(v) {
    const halfApplied = isHalfApplied(v);
    const halfBadge = v.half
        ? (halfApplied
            ? '<span class="badge-half kok-half-on">½ εφαρμόστηκε</span>'
            : '<span class="badge-half">½ για μοτοσικλέτα</span>')
        : '';
    const criminalBadge = v.criminal ? '<span class="badge-criminal">ΠΛΗΜΜΕΛΗΜΑ</span>' : '';
    const isExpanded = expandedCards[v.id] || false;
    const isDescOpen = openDescriptions[v.id] || false;
    const iconName = categoryIcons[v.category] || 'alertTriangle';
    const iconSvg = icon(iconName, 'icon-svg');

    const sanc = parseSanctions(v.suspend);
    const totalDays = sanc.licenseDays + sanc.documentDays;

    let priceColor = 'var(--red)';
    if (v.criminal || sanc.lifeLicense) {
        priceColor = 'var(--red)';
    } else if (totalDays > 0) {
        if (totalDays >= 180) priceColor = 'var(--red)';
        else if (totalDays >= 70) priceColor = 'var(--red-light)';
        else if (totalDays >= 40) priceColor = 'var(--orange)';
        else priceColor = 'var(--orange-dark)';
    } else if (v.suspend && v.suspend !== '-') {
        priceColor = 'var(--orange)';
    }

    let fineDisplay;
    if (typeof v.fine === 'number') {
        fineDisplay = halfApplied
            ? money(effectiveFine(v)) + '<span class="kok-fine-was">' + money(v.fine) + '</span>'
            : money(v.fine);
    } else {
        fineDisplay = escapeHtml(v.fine);
    }

    const severityLabel = getSeverityLabel(v);

    let expandedContent = '';
    if (isExpanded) {
        const signsRow = safeRenderSignIcons(v.name, v.id);
        const offloader = v.offloader_fine ? `
            <div class="card-offloader">
                ${icon('truck', 'icon-svg offloader-icon')}
                <span>Υπεύθυνος φόρτωσης: <strong>+${escapeHtml(v.offloader_fine)}€</strong></span>
            </div>
        ` : '';

        const suspendText = sanc.lifeLicense
            ? 'Δια βίου'
            : (v.suspend && v.suspend !== '-' ? v.suspend : '—');

        const immobRow = sanc.immobilizationDays > 0 ? `
                <div class="detail-item">
                    <span class="label">Ακινητοποίηση</span>
                    <span class="value">${sanc.immobilizationDays} ημέρες</span>
                </div>
        ` : '';

        const halfRow = halfApplied ? `
                <div class="detail-item">
                    <span class="label">Ήμισυ (38§11)</span>
                    <span class="value">${money(v.fine)} → ${money(effectiveFine(v))}</span>
                </div>
        ` : '';

        expandedContent = `
        <div class="card-expanded-content">
            ${signsRow}
            <div class="card-divider"></div>
            <div class="card-details-grid">
                <div class="detail-item">
                    <span class="label">Αφαιρέσεις</span>
                    <span class="value">${escapeHtml(suspendText)}</span>
                </div>
                <div class="detail-item">
                    <span class="label">ΣΕΣΟ</span>
                    <span class="value purple">${v.points > 0 ? v.points + ' βαθμοί' : '—'}</span>
                </div>
                <div class="detail-item">
                    <span class="label">Άρθρο</span>
                    <span class="value">${escapeHtml(v.article)}</span>
                </div>
                <div class="detail-item">
                    <span class="label">Κατηγορία</span>
                    <span class="value severity-badge">${escapeHtml(severityLabel)}</span>
                </div>
                ${immobRow}
                ${halfRow}
            </div>
            ${offloader}
            ${v.fullDescription ? `
                <div class="card-desc-toggle">
                    <button class="details-btn nested" onclick="toggleDescription(${v.id}); event.stopPropagation();">
                        ${isDescOpen ? 'Απόκρυψη περιγραφής' : 'Περιγραφή'}
                        ${isDescOpen ? icon('chevronUp', 'icon-svg') : icon('chevronDown', 'icon-svg')}
                    </button>
                </div>
                <div class="card-full-description ${isDescOpen ? 'open' : ''}">
                    ${escapeHtml(v.fullDescription)}
                </div>
            ` : ''}
        </div>
        `;
    }

    return `
    <div class="violation-card ${isExpanded ? 'expanded' : 'collapsed'} ${selectedIds.has(v.id) ? 'selected' : ''}">
        <div class="card-top">
            <input type="checkbox" class="select-check" data-id="${v.id}" onchange="toggleSelection(${v.id})" ${selectedIds.has(v.id) ? 'checked' : ''}>
            <div class="card-icon" data-category="${escapeHtml(v.category)}">${iconSvg}</div>
            <div class="card-main">
                <div class="card-title">${escapeHtml(safeStripSignCodes(v.name))} ${criminalBadge}</div>
                ${selectedIds.has(v.id) ? '<div class="card-selected-label">Επιλεγμένο για PDF</div>' : ''}
            </div>
            <div class="card-price-wrap">
                <div class="card-price" style="color:${priceColor};">${fineDisplay}</div>
                ${halfBadge}
            </div>
            <button class="favorite-btn ${favorites[v.id] ? 'active' : ''}" onclick="toggleFavorite(${v.id}); event.stopPropagation();" aria-label="Αγαπημένο">
                ${favorites[v.id] ? icon('starFilled', 'icon-svg') : icon('starOutline', 'icon-svg')}
            </button>
        </div>
        <div class="card-expand-toggle">
            <button class="toggle-details-btn" onclick="toggleCardExpand(${v.id})">
                ${isExpanded ? 'Λιγότερα' : 'Λεπτομέρειες'}
                ${isExpanded ? icon('chevronUp', 'icon-svg') : icon('chevronDown', 'icon-svg')}
            </button>
        </div>
        ${expandedContent}
    </div>
    `;
}

// ============================================================
// ΚΑΤΗΓΟΡΙΑ — από το πραγματικό (αρχικό) πρόστιμο και κυρώσεις
// ============================================================
function getSeverityLabel(v) {
    if (!v) return '—';
    if (v.category === 'υποτροπή') return 'Υποτροπή';

    const art = String(v.article || '');
    if (/^(ν\.|ΠΔ|ΚΥΑ|Π\.Δ\.)/i.test(art.trim())) return 'Ειδική';

    if (typeof v.fine !== 'number') {
        return v.criminal ? 'Ποινική' : 'Ειδική';
    }

    const baseMap = { 30: 'Ε1', 150: 'Ε2', 350: 'Ε3' };
    const base = baseMap[v.fine];

    if (!base) {
        const d = String(v.details || '');
        if (/Ε4/.test(d)) return 'Ε4';
        if (v.fine >= 700 && !/ν\.\s*\d/.test(art)) return 'Ε4';
        return 'Ειδική';
    }

    const sanc = parseSanctions(v.suspend);
    const standard = { 'Ε1': 10, 'Ε2': 20, 'Ε3': 30 }[base];
    let sigma = hasSigma(v);
    if (!sigma && sanc.licenseDays - standard === 40) sigma = true;

    const baseDays = sanc.licenseDays - (sigma ? 40 : 0);
    const hasMeasure = baseDays > 0 || sanc.documentDays > 0;
    return base + '-' + (hasMeasure ? 'Β' : 'Α') + (sigma ? ' + Σ' : '');
}

// ============================================================
// CARD EXPAND / COLLAPSE
// ============================================================
function toggleCardExpand(id) {
    expandedCards[id] = !expandedCards[id];
    render();
}

function toggleDescription(id) {
    openDescriptions[id] = !openDescriptions[id];
    render();
}

// ============================================================
// FILTERS & FAVORITES
// ============================================================
function setFilter(filter) {
    currentFilter = (filter === currentFilter) ? 'all' : filter;
    document.querySelectorAll('.filters button').forEach(b => {
        b.classList.toggle('active', b.dataset.filter === currentFilter);
    });
    visibleCount = PAGE_SIZE;
    render();
}

function toggleFavorite(id) {
    favorites[id] = !favorites[id];
    localStorage.setItem('kok_favorites', JSON.stringify(favorites));
    render();
    showToast(favorites[id] ? 'Προστέθηκε στα αγαπημένα' : 'Αφαιρέθηκε από τα αγαπημένα');
}

function toggleFavorites() {
    showFavorites = !showFavorites;
    visibleCount = PAGE_SIZE;
    safeCall('updateBottomNavActive');
    render();
}

function getFavorites() {
    return data.filter(v => favorites[v.id]);
}

// ============================================================
// PDF LOGO — data URI από το cached αρχείο (δουλεύει offline)
// ============================================================
const _pdfLogoImg = new Image();
_pdfLogoImg.src = 'logo-48-v2.png';
let _pdfLogoCache = null;

function getPdfLogo() {
    if (_pdfLogoCache) return _pdfLogoCache;
    try {
        if (_pdfLogoImg.complete && _pdfLogoImg.naturalWidth > 0) {
            const c = document.createElement('canvas');
            c.width = _pdfLogoImg.naturalWidth;
            c.height = _pdfLogoImg.naturalHeight;
            c.getContext('2d').drawImage(_pdfLogoImg, 0, 0);
            _pdfLogoCache = c.toDataURL('image/png');
            return _pdfLogoCache;
        }
    } catch (e) { /* fallback */ }
    try { return new URL('logo-48-v2.png', location.href).href; }
    catch (e) { return 'logo-48-v2.png'; }
}

function vehicleFullLabel() {
    const v = VEHICLES.find(x => x.id === currentVehicle);
    return v ? v.full : 'Επιβατικό Ι.Χ.';
}

function fineCellHtml(v) {
    if (typeof v.fine !== 'number') return escapeHtml(v.fine);
    if (isHalfApplied(v)) {
        return money(effectiveFine(v)) + ' <span class="kok-pdf-half">(½ από ' + money(v.fine) + ')</span>';
    }
    return money(v.fine);
}

// ============================================================
// EXPORT — FAVORITES PDF
// ============================================================
function exportFavorites() {
    const favs = getFavorites();
    if (favs.length === 0) {
        showToast('Δεν έχετε επιλέξει αγαπημένες παραβάσεις.');
        return;
    }

    let win = null;
    try { win = window.open('', '_blank', 'width=900,height=700'); } catch (e) { win = null; }
    const useBlobFallback = !win;
    const appVer = (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '27');
    const halfUsed = anyHalfApplied(favs);

    const html = `
<!DOCTYPE html>
<html lang="el">
<head><meta charset="UTF-8"><title>Αγαπημένες Παραβάσεις ΚΟΚ</title>
<style>
body { font-family: 'Inter', Arial, sans-serif; padding: 30px; max-width: 900px; margin: auto; color: #0f172a; }
h1 { color: #1e3a5f; border-bottom: 3px solid #1e3a5f; padding-bottom: 10px; }
.sub { color: #555; margin-bottom: 20px; }
.card { border: 1px solid #ddd; border-radius: 8px; padding: 14px; margin-bottom: 12px; page-break-inside: avoid; }
.card .name { font-weight: bold; font-size: 16px; }
.card .article { color: #555; font-size: 14px; }
.card .det { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 4px; }
.card .det .fine { color: #c00; font-weight: bold; }
.card .det .suspend { color: #00c; font-weight: 500; }
.card .det .points { color: #7c3aed; }
.card .det .offloader { color: #f97316; font-weight: 600; }
.card .p-ota { font-size: 13px; color: #555; margin-top: 4px; }
.kok-pdf-half { font-size: 11px; font-weight: 600; color: #8A6D2F; margin-left: 4px; }
.sign-img { display: inline-block; width: 20px; height: 20px; vertical-align: middle; margin: 0 2px; border: 1px solid #ccc; border-radius: 3px; background: #fff; object-fit: contain; }
.card .desc { margin-top: 6px; background: #f5f5f5; padding: 8px 10px; border-radius: 6px; font-size: 14px; }
.footer { margin-top: 30px; font-size: 12px; color: #888; border-top: 1px solid #ddd; padding-top: 10px; }
@media print { .no-print { display: none; } body { padding: 20px; } }
</style>
</head>
<body>
<h1>Αγαπημένες Παραβάσεις Κ.Ο.Κ.</h1>
<p class="sub">Εξαγωγή από την εφαρμογή «ΚΟΚ – Τσέπης v${appVer}» — ${new Date().toLocaleDateString('el-GR')} — Όχημα: ${escapeHtml(vehicleFullLabel())}${halfUsed ? ' (εφαρμόστηκε ήμισυ, 38§11)' : ''}</p>
${favs.map(v => {
        const ota = (typeof selectedOta !== 'undefined') ? selectedOta : null;
        const sanc = parseSanctions(v.suspend);
        const suspendText = sanc.lifeLicense ? 'Δια βίου αφαίρεση άδειας' : v.suspend;
        return `
<div class="card">
    <div class="name">${safeReplaceSignCodes(v.name, v.id, true)}</div>
    <div class="article">Άρθρο: ${escapeHtml(v.article)}</div>
    <div class="det">
        <span class="fine">Πρόστιμο: ${fineCellHtml(v)}</span>
        ${v.offloader_fine ? `<span class="offloader">Υπεύθ. φόρτωσης: +${escapeHtml(v.offloader_fine)}€</span>` : ''}
        ${suspendText && suspendText !== '-' ? `<span class="suspend">Κύρωση: ${escapeHtml(suspendText)}</span>` : ''}
        ${sanc.immobilizationDays > 0 ? `<span class="suspend">Ακινητοποίηση: ${sanc.immobilizationDays} ημέρες</span>` : ''}
        ${v.points > 0 ? `<span class="points">Βαθμοί ΣΕΣΟ: ${v.points}</span>` : ''}
    </div>
    ${ota ? `<div class="p-ota">Κωδικός ΟΤΑ: ${escapeHtml(ota.name)} (${escapeHtml(ota.code)})</div>` : ''}
    ${v.fullDescription ? `<div class="desc">${escapeHtml(v.fullDescription)}</div>` : ''}
</div>
`}).join('')}
<div class="footer">Πατήστε Ctrl+P ή επιλέξτε «Εκτύπωση» για να αποθηκεύσετε ως PDF.</div>
<div class="no-print" style="text-align:center;margin-top:20px;">
<button onclick="window.print()" style="padding:10px 30px;background:#1e3a5f;color:#fff;border:none;border-radius:8px;font-size:16px;cursor:pointer;">Εκτύπωση / Αποθήκευση ως PDF</button>
</div>
</body>
</html>
`;

    if (useBlobFallback) {
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'agapimenes-paravaseis-kok.html';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        showToast('Το popup μπλοκαρίστηκε — κατέβηκε αρχείο HTML. Άνοιξέ το και πάτα Εκτύπωση.');
        return;
    }

    win.document.write(html);
    win.document.close();
    setTimeout(() => { win.focus(); win.print(); }, 500);
}

// ============================================================
// SELECTION
// ============================================================
function toggleSelection(id) {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    updateSelectionUI();
    render();
}

function updateSelectionUI() {
    const footer = document.getElementById('selectionFooter');
    const countEl = document.getElementById('selectedCount');
    const namesEl = document.getElementById('selectedNames');
    if (!footer) return;

    const count = selectedIds.size;
    if (count === 0) {
        footer.classList.remove('show');
        safeCall('updateBodyPadding');
        return;
    }

    footer.classList.add('show');
    if (countEl) countEl.textContent = count;

    const selected = data.filter(v => selectedIds.has(v.id));
    const names = selected.map(v => v.name).slice(0, 2);
    let namesText = names.join(', ');
    if (selected.length > 2) namesText += ` +${selected.length - 2} ακόμα`;
    if (namesEl) namesEl.textContent = namesText;
    safeCall('updateBodyPadding');
}

function clearSelection() {
    selectedIds.clear();
    updateSelectionUI();
    render();
}

// ============================================================
// ΥΠΟΛΟΓΙΣΜΟΙ
// ============================================================
// 107§9: βαρύτερη παράβαση + ήμισυ των λοιπών.
// Στα φορτηγά τα πρόστιμα αφορούν διαφορετικά πρόσωπα και αθροίζονται.
// Τα μη αριθμητικά (ποινικές κυρώσεις) δεν συμμετέχουν στο άθροισμα.
function calculateTotalFine(selected) {
    const numeric = selected.filter(v => typeof v.fine === 'number');
    const hasTruck = selected.some(v => v.category === 'φορτηγά');

    if (hasTruck) {
        return numeric.reduce((sum, v) => sum + effectiveFine(v), 0);
    }
    if (numeric.length === 0) return 0;

    const values = numeric.map(effectiveFine);
    const maxFine = Math.max(...values);
    let total = 0;
    let maxUsed = false;
    for (const f of values) {
        if (!maxUsed && f === maxFine) { total += f; maxUsed = true; }
        else total += f / 2;
    }
    return total;
}

// 106§10: το συνολικό διοικητικό μέτρο είναι το άθροισμα των επιμέρους.
function calculateSuspension(selected) {
    let daysLicense = 0;
    let daysDocuments = 0;
    let lifeLicense = false;
    for (const v of selected) {
        const s = parseSanctions(v.suspend);
        daysLicense += s.licenseDays;
        daysDocuments += s.documentDays;
        if (s.lifeLicense) lifeLicense = true;
    }
    return { daysLicense, daysDocuments, lifeLicense };
}

function calculateTotalPoints(selected) {
    return selected.reduce((sum, v) => sum + (v.points || 0), 0);
}

function calculateOffloaderFine(selected) {
    let total = 0;
    for (const v of selected) {
        if (!v.offloader_fine) continue;
        const str = String(v.offloader_fine);
        const match = str.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (match) total += parseInt(match[2], 10);
        else {
            const num = parseInt(str, 10);
            if (!isNaN(num)) total += num;
        }
    }
    return total;
}

// ============================================================
// EXPORT — SELECTED PDF (Κλήση)
// ============================================================
function exportSelectedToPDF() {
    const selected = data.filter(v => selectedIds.has(v.id));
    if (selected.length === 0) {
        showToast('Δεν έχετε επιλέξει καμία παράβαση.');
        return;
    }

    const totalFine = calculateTotalFine(selected);
    const { daysLicense, daysDocuments, lifeLicense } = calculateSuspension(selected);
    const totalPoints = calculateTotalPoints(selected);
    const offloaderTotal = calculateOffloaderFine(selected);
    const halfUsed = anyHalfApplied(selected);

    const licenseText = lifeLicense ? 'Δια βίου' : daysLicense + ' ημέρες';

    const otaText = (typeof selectedOta !== 'undefined' && selectedOta)
        ? `${selectedOta.name} (${selectedOta.code})` : '';

    let addressText = '';
    try { addressText = localStorage.getItem('kok_last_address') || ''; } catch (e) {}

    const dataVer = (typeof DATA_VERSION !== 'undefined' ? DATA_VERSION : '—');
    const dataUpd = (typeof DATA_UPDATED !== 'undefined' ? DATA_UPDATED : '');
    const appVer = (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '27');
    const logoSrc = getPdfLogo();

    let win = null;
    try { win = window.open('', '_blank', 'width=900,height=700'); } catch (e) { win = null; }
    const useBlobFallback = !win;

    const html = `
<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="UTF-8">
<title>Βεβαίωση Κλήσης - ΚΟΚ</title>
<style>
* { box-sizing: border-box; }
body {
    font-family: Arial, 'Helvetica Neue', sans-serif;
    padding: 30px;
    max-width: 900px;
    margin: auto;
    color: #0f172a;
    font-size: 13px;
    line-height: 1.5;
}
.pdf-header {
    display: flex;
    align-items: center;
    gap: 14px;
    border-bottom: 3px solid #1e3a5f;
    padding-bottom: 14px;
    margin-bottom: 0;
}
.gold-rule {
    height: 2px;
    background: linear-gradient(90deg, #D9B36C, transparent);
    margin-bottom: 20px;
}
.pdf-logo { width: 54px; height: 54px; border-radius: 8px; flex-shrink: 0; object-fit: cover; }
.pdf-title { font-size: 22px; font-weight: 700; color: #1e3a5f; margin: 0 0 4px 0; }
.pdf-subtitle { font-size: 13px; color: #555; margin: 0; }
.meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 24px;
    padding: 14px 18px;
    background: #f5f7fb;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 13px;
}
.meta-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 3px 0; }
.meta-label { color: #666; font-weight: 500; }
.meta-value {
    font-weight: 700; color: #0f172a; text-align: right;
    border-bottom: 1px solid #999; min-width: 100px; padding: 0 4px;
}
.meta-value.filled { border-bottom: none; padding: 0; }
.summary-box {
    background: #f0f4fa; border: 2px solid #1e3a5f; border-radius: 10px;
    padding: 16px 20px; margin-bottom: 22px;
}
.summary-title {
    font-size: 14px; font-weight: 700; color: #1e3a5f; text-transform: uppercase;
    letter-spacing: 1px; margin: 0 0 12px 0; padding-bottom: 8px; border-bottom: 1px solid #cdd7e5;
}
.summary-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
.summary-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 14px; padding: 4px 0; }
.summary-row .label { color: #333; font-weight: 500; }
.summary-row .value { font-weight: 700; color: #0f172a; font-size: 15px; }
.summary-row.total { border-top: 1px solid #cdd7e5; margin-top: 4px; padding-top: 10px; }
.summary-row.total .label { font-weight: 700; color: #1e3a5f; }
.summary-row.total .value.fine { color: #c00; font-size: 20px; }
.summary-row.offloader .value { color: #f97316; }
.kok-pdf-half { font-size: 11px; font-weight: 600; color: #8A6D2F; margin-left: 6px; }
.violations-title {
    font-size: 14px; font-weight: 700; color: #1e3a5f; text-transform: uppercase;
    letter-spacing: 1px; margin: 0 0 12px 0; padding-bottom: 6px; border-bottom: 2px solid #1e3a5f;
}
.violation {
    border: 1px solid #ddd; border-left: 4px solid #1e3a5f; border-radius: 8px;
    padding: 12px 14px; margin-bottom: 10px; page-break-inside: avoid;
}
.violation-num {
    display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 50%; background: #1e3a5f; color: #fff;
    font-size: 12px; font-weight: 700; margin-right: 8px; vertical-align: middle;
}
.violation-name { font-weight: 700; font-size: 14px; color: #0f172a; display: inline; vertical-align: middle; }
.violation-article { color: #555; font-size: 12px; margin: 4px 0 6px 30px; }
.violation-desc { font-size: 12px; color: #333; margin: 4px 0 6px 30px; line-height: 1.5; }
.violation-fine { color: #c00; font-weight: 700; font-size: 13px; margin-left: 30px; }
.violation-extra { color: #555; font-size: 12px; margin-left: 30px; margin-top: 4px; }
.sign-img {
    display: inline-block; width: 20px; height: 20px; vertical-align: middle; margin: 0 2px;
    border: 1px solid #ccc; border-radius: 3px; background: #fff; object-fit: contain;
}
.pdf-footer {
    margin-top: 30px; padding-top: 12px; border-top: 1px solid #ddd;
    font-size: 11px; color: #888; line-height: 1.5; text-align: justify;
}
.pdf-footer strong { color: #666; }
@media print {
    body { padding: 15px; font-size: 12px; }
    .no-print { display: none !important; }
    .violation { page-break-inside: avoid; }
    .summary-box { page-break-inside: avoid; }
}
.print-btn-wrap { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px dashed #ccc; }
.print-btn {
    padding: 12px 32px; background: #1e3a5f; color: #fff; border: none; border-radius: 8px;
    font-size: 15px; font-weight: 600; cursor: pointer; font-family: inherit;
}
.print-btn:hover { background: #2a4a7a; }
</style>
</head>
<body>

<div class="pdf-header">
    <img class="pdf-logo" src="${logoSrc}" alt="ΚΟΚ Τσέπης">
    <div>
        <h1 class="pdf-title">ΚΟΚ ΤΣΕΠΗΣ — Βεβαίωση Κλήσης</h1>
        <p class="pdf-subtitle">Σημείωμα καταγραφής βεβαιωμένων παραβάσεων Κ.Ο.Κ.</p>
    </div>
</div>
<div class="gold-rule"></div>

<div class="meta-grid">
    <div class="meta-row">
        <span class="meta-label">Αριθμός Δελτίου</span>
        <span class="meta-value"></span>
    </div>
    <div class="meta-row">
        <span class="meta-label">Ημερομηνία</span>
        <span class="meta-value filled">${new Date().toLocaleDateString('el-GR')}</span>
    </div>
    <div class="meta-row">
        <span class="meta-label">Ώρα</span>
        <span class="meta-value filled">${new Date().toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
    <div class="meta-row">
        <span class="meta-label">Σημείο ελέγχου</span>
        <span class="meta-value filled">${escapeHtml(addressText || '—')}</span>
    </div>
    ${otaText ? `
    <div class="meta-row">
        <span class="meta-label">Δήμος (ΟΤΑ)</span>
        <span class="meta-value filled">${escapeHtml(otaText)}</span>
    </div>
    ` : ''}
    <div class="meta-row">
        <span class="meta-label">Όχημα</span>
        <span class="meta-value filled">${escapeHtml(vehicleFullLabel())}</span>
    </div>
    <div class="meta-row">
        <span class="meta-label">Πλήθος παραβάσεων</span>
        <span class="meta-value filled">${selected.length}</span>
    </div>
</div>

<div class="summary-box">
    <div class="summary-title">Σύνοψη</div>
    <div class="summary-grid">
        <div class="summary-row total">
            <span class="label">Σύνολο Προστίμου${halfUsed ? '<span class="kok-pdf-half">(με ήμισυ 38§11)</span>' : ''}</span>
            <span class="value fine">${totalFine.toFixed(2)}€</span>
        </div>
        ${offloaderTotal > 0 ? `
        <div class="summary-row offloader">
            <span class="label">Πρόστιμο Υπεύθυνου Φόρτωσης</span>
            <span class="value">+${offloaderTotal}€</span>
        </div>
        ` : ''}
        <div class="summary-row">
            <span class="label">Αφαίρεση Άδειας Οδήγησης</span>
            <span class="value">${licenseText}</span>
        </div>
        <div class="summary-row">
            <span class="label">Αφαίρεση Στοιχείων Κυκλοφορίας</span>
            <span class="value">${daysDocuments} ημέρες</span>
        </div>
        <div class="summary-row">
            <span class="label">Σύνολο Βαθμών ΣΕΣΟ</span>
            <span class="value">${totalPoints} βαθμοί</span>
        </div>
    </div>
</div>

<h2 class="violations-title">Βεβαιωμένες Παραβάσεις</h2>
${selected.map((v, idx) => {
    const s = parseSanctions(v.suspend);
    const suspendText = s.lifeLicense ? 'Δια βίου αφαίρεση άδειας οδήγησης' : v.suspend;
    return `
<div class="violation">
    <div>
        <span class="violation-num">${idx + 1}</span>
        <span class="violation-name">${safeReplaceSignCodes(v.name, v.id, true)}</span>
    </div>
    <div class="violation-article">Άρθρο: ${escapeHtml(v.article)}</div>
    ${v.fullDescription ? `<div class="violation-desc">${escapeHtml(v.fullDescription)}</div>` : ''}
    <div class="violation-fine">Πρόστιμο: ${fineCellHtml(v)}</div>
    ${v.offloader_fine ? `<div class="violation-extra">Υπεύθυνος φόρτωσης: +${escapeHtml(v.offloader_fine)}€</div>` : ''}
    ${suspendText && suspendText !== '-' ? `<div class="violation-extra">Κύρωση: ${escapeHtml(suspendText)}</div>` : ''}
    ${s.immobilizationDays > 0 ? `<div class="violation-extra">Ακινητοποίηση: ${s.immobilizationDays} ημέρες</div>` : ''}
    ${v.points > 0 ? `<div class="violation-extra">Βαθμοί ΣΕΣΟ: ${v.points}</div>` : ''}
</div>
`}).join('')}

<div class="pdf-footer">
    <strong>Σημείωση:</strong> Το παρόν αποτελεί βοηθητικό σημείωμα καταγραφής και δεν υποκαθιστά το επίσημο έντυπο βεβαίωσης παράβασης. Τα στοιχεία πρέπει να επαληθεύονται με τις ισχύουσες διατάξεις του Κ.Ο.Κ.${halfUsed ? ' Εφαρμόστηκε ήμισυ προστίμου για μοτοποδήλατο/μοτοσικλέта κατά το άρθρο 38§11.' : ''}
    <br>
    Δημιουργήθηκε με <strong>ΚΟΚ Τσέπης v${appVer}</strong> — Δεδομένα: <strong>${escapeHtml(dataVer)}</strong>${dataUpd ? ' (' + escapeHtml(dataUpd) + ')' : ''} — Πατήστε Ctrl+P ή «Εκτύπωση» για αποθήκευση ως PDF.
</div>

<div class="print-btn-wrap no-print">
    <button class="print-btn" onclick="window.print()">Εκτύπωση / Αποθήκευση ως PDF</button>
</div>

</body>
</html>
`;

    if (useBlobFallback) {
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'bebaiosi-klisis-kok.html';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        showToast('Το popup μπλοκαρίστηκε — κατέβηκε αρχείο HTML. Άνοιξέ το και πάτα Εκτύπωση.');
        return;
    }

    win.document.write(html);
    win.document.close();
    setTimeout(() => { win.focus(); }, 300);
}

// ============================================================
// SEARCH
// ============================================================
let searchTimeout = null;

function onSearch() {
    const input = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearBtn');
    if (input.value.length > 0) clearBtn.classList.add('visible');
    else clearBtn.classList.remove('visible');

    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        visibleCount = PAGE_SIZE;
        render();
    }, 300);
}

function clearSearch() {
    document.getElementById('searchInput').value = '';
    document.getElementById('clearBtn').classList.remove('visible');
    visibleCount = PAGE_SIZE;
    render();
    document.getElementById('searchInput').focus();
}

function formatFine(fine) {
    if (typeof fine === 'number') return money(fine);
    return fine;
}

// ============================================================
// ΚΛΗΣΗ ΕΚΤΑΚΤΗΣ ΑΝΑΓΚΗΣ — δύο ρητά κουμπιά, χωρίς confirm
// ============================================================
function makeCallStyles() {
    if (document.getElementById('callSheetStyles')) return;
    const st = document.createElement('style');
    st.id = 'callSheetStyles';
    st.textContent = [
        '#callSheetOverlay{position:fixed;inset:0;z-index:10001;background:rgba(4,21,46,.62);display:flex;align-items:flex-end;justify-content:center}',
        '#callSheetOverlay .cs-card{width:100%;max-width:460px;background:#fff;border-top:3px solid #D9B36C;border-radius:18px 18px 0 0;padding:18px 16px 22px;box-shadow:0 -10px 40px rgba(4,21,46,.35);font-family:inherit}',
        '#callSheetOverlay .cs-title{font-size:16px;font-weight:800;color:#0B1F3A;margin-bottom:4px}',
        '#callSheetOverlay .cs-sub{font-size:12.5px;color:#5b6b80;margin-bottom:14px}',
        '#callSheetOverlay .cs-row{display:flex;gap:12px}',
        '#callSheetOverlay .cs-btn{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:96px;border-radius:16px;background:#DC2626;color:#fff;text-decoration:none;font-weight:800}',
        '#callSheetOverlay .cs-btn b{font-size:32px;line-height:1}',
        '#callSheetOverlay .cs-btn small{font-size:11.5px;font-weight:600;opacity:.92}',
        '#callSheetOverlay .cs-btn.alt{background:#0B1F3A}',
        '#callSheetOverlay .cs-btn:active{transform:scale(.97)}',
        '#callSheetOverlay .cs-cancel{width:100%;margin-top:14px;min-height:48px;border:0;border-radius:12px;background:#eef2f7;color:#0B1F3A;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit}',
        'body.dark #callSheetOverlay .cs-card{background:#13294B}',
        'body.dark #callSheetOverlay .cs-title{color:#eaf0f8}',
        'body.dark #callSheetOverlay .cs-sub{color:#9fb2cc}',
        'body.dark #callSheetOverlay .cs-cancel{background:#24406b;color:#eaf0f8}'
    ].join('\n');
    document.head.appendChild(st);
}

function closeCallSheet() {
    const el = document.getElementById('callSheetOverlay');
    if (!el) return;
    if (el.parentNode) el.parentNode.removeChild(el);
    syncModalLock();
}

function makeCall() {
    closeCallSheet();
    makeCallStyles();
    const ov = document.createElement('div');
    ov.id = 'callSheetOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
        '<div class="cs-card">' +
        '<div class="cs-title">Κλήση έκτακτης ανάγκης</div>' +
        '<div class="cs-sub">Διάλεξε αριθμό. Η κλήση ξεκινά αμέσως.</div>' +
        '<div class="cs-row">' +
        '<a class="cs-btn" href="tel:166"><b>166</b><small>ΕΚΑΒ</small></a>' +
        '<a class="cs-btn alt" href="tel:112"><b>112</b><small>Ευρωπαϊκός αριθμός</small></a>' +
        '</div>' +
        '<button type="button" class="cs-cancel">Άκυρο — καμία κλήση</button>' +
        '</div>';
    document.body.appendChild(ov);
    syncModalLock();

    ov.addEventListener('click', function (e) {
        if (e.target === ov) { closeCallSheet(); return; }
        if (e.target.closest && e.target.closest('.cs-cancel')) { closeCallSheet(); return; }
        if (e.target.closest && e.target.closest('.cs-btn')) setTimeout(closeCallSheet, 150);
    });
}

window.addEventListener('pageshow', function () {
    if (document.getElementById('callSheetOverlay')) closeCallSheet();
});
document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && document.getElementById('callSheetOverlay')) closeCallSheet();
});

// ============================================================
// DATA VERSION CHECK
// ============================================================
const VERSION_URL = 'data-version.json';
const LAST_SEEN_KEY = 'kok_lastSeenVersion';

async function checkVersionUpdate() {
    try {
        const response = await fetch(VERSION_URL, { cache: 'no-cache' });
        if (!response.ok) return;
        const remote = await response.json();
        const lastSeen = localStorage.getItem(LAST_SEEN_KEY);
        if (!lastSeen) {
            localStorage.setItem(LAST_SEEN_KEY, remote.version);
            return;
        }
        if (lastSeen !== remote.version) {
            showUpdateModal(lastSeen, remote);
            localStorage.setItem(LAST_SEEN_KEY, remote.version);
        }
    } catch (err) {
        console.warn('Αδυναμία ελέγχου έκδοσης:', err);
    }
}

function showUpdateModal(prevVersion, remote) {
    const prevEl = document.getElementById('prevVersion');
    const newEl = document.getElementById('newVersion');
    const dateEl = document.getElementById('newDate');
    const list = document.getElementById('changelogList');
    const modal = document.getElementById('updateModal');
    if (!modal || !list) return;

    if (prevEl) prevEl.textContent = prevVersion || '—';
    if (newEl) newEl.textContent = remote.version || '—';
    if (dateEl) dateEl.textContent = remote.updated || '—';

    list.innerHTML = '';
    (remote.changelog || []).forEach(item => {
        const li = document.createElement('li');
        li.textContent = item;
        list.appendChild(li);
    });

    modal.style.display = 'flex';
    bindBackdrops();
    syncModalLock();
}

function closeUpdateModal() {
    const modal = document.getElementById('updateModal');
    if (!modal) return;
    if (modal.style.display !== 'flex' && modal.style.display !== 'block') return;
    modal.style.display = 'none';
    syncModalLock();
}

// ============================================================
// AUTO-SUGGEST HOOK (χρησιμοποιείται από ui.js)
// ============================================================
function getSuggestions(query) {
    if (!query || query.length < 2) return { scenarios: [], keywords: [], violations: [], totalCount: 0 };
    const q = normalizeText(query).trim();

    const scenarios = (typeof findMatchingScenarios === 'function')
        ? findMatchingScenarios(q).slice(0, 3)
        : [];
    const kws = (typeof findMatchingKeywords === 'function')
        ? findMatchingKeywords(q).slice(0, 5)
        : [];

    const matcher = buildQueryMatcher(query);
    const allMatches = data.filter(v => matcher(v));
    const viols = allMatches.slice(0, 5).map(v => ({
        id: v.id,
        name: v.name,
        fine: typeof v.fine === 'number' ? effectiveFine(v) : v.fine
    }));

    return { scenarios, keywords: kws, violations: viols, totalCount: allMatches.length };
}

// ============================================================
// ΕΚΚΙΝΗΣΗ
// ============================================================
(function initApp() {
    const run = function () {
        mountVehicleBar();
        bindBackdrops();
        syncModalLock();
        setTimeout(function () { checkVersionUpdate(); }, 1200);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
    else run();
})();

window.makeCall = makeCall;
window.closeCallSheet = closeCallSheet;
window.checkVersionUpdate = checkVersionUpdate;
window.closeUpdateModal = closeUpdateModal;
window.syncModalLock = syncModalLock;
window.closeTopLayer = closeTopLayer;
window.setVehicle = setVehicle;
window.effectiveFine = effectiveFine;
window.parseSanctions = parseSanctions;