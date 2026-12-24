// ============================================================
// signs.js – ΠΙΝΑΚΙΔΕΣ (v27.2)
// Η λογική ανίχνευσης (findSignImage / replaceSignCodes /
// extractSignRefs / renderSignIconsRow / stripSignCodesForDisplay)
// παραμένει ΑΠΑΡΑΛΛΑΚΤΗ. Αλλαγές μόνο στις περιγραφές και στο
// ασφαλές άνοιγμα/κλείσιμο του modal.
// ============================================================
var signImageMap = {};

const signDescriptions = {
    'Π-65': 'Γενικά όρια ταχύτητας (ν.5370/2026 ά.20§11)',
    'Π-96': 'Θέσεις κατά μήκος της Ειδικής Λωρίδας Λεωφορείων όπου επιτρέπεται η στάση ταξί για επιβίβαση ή αποβίβαση',
    'Π-97': 'Αρχή Ειδικής Λωρίδας Λεωφορείων παράλληλης ροής — επαναλαμβάνεται μετά από σημεία διακοπής',
    'Π-98': 'Αρχή τμήματος μικτής χρήσης της Ειδικής Λωρίδας Λεωφορείων για δεξιά στροφή εξόδου',
    'Π-99': 'Λωρίδα αντίθετης ροής μέσων μαζικής μεταφοράς — αρχή κάθε οικοδομικού τετραγώνου',
    'Π-100': 'Λωρίδα αντίθετης ροής μέσων μαζικής μεταφοράς — απαγόρευση εισόδου',
    'Π-101': 'Λωρίδα αντίθετης ροής μέσων μαζικής μεταφοράς — απαγόρευση εισόδου',
    'Π-102': 'Λωρίδα αντίθετης ροής μέσων μαζικής μεταφοράς — απαγόρευση εισόδου',
    'Π-103': 'Πάροδος οδού με Ειδική Λωρίδα Λεωφορείων — διασταύρωση με αυτή',

    'Ρ-1': 'Υποχρεωτική παραχώρηση προτεραιότητας',
    'Ρ-2': 'Υποχρεωτική διακοπή πορείας (STOP)',
    'Ρ-3': 'Οδός προτεραιότητας',
    'Ρ-4': 'Πέρας οδού προτεραιότητας',
    'Ρ-5': 'Απαγόρευση εισόδου (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-6': 'Απαγόρευση εισόδου (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-7': 'Απαγόρευση εισόδου (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-8': 'Απαγόρευση εισόδου (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-9': 'Απαγόρευση εισόδου (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-10': 'Απαγόρευση εισόδου (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-11': 'Απαγόρευση εισόδου σε ποδήλατα',
    'Ρ-12': 'Απαγόρευση εισόδου σε μικρές μοτοσικλέτες',
    'Ρ-13': 'Απαγόρευση εισόδου σε επαγγελματικά οχήματα (φορτηγά)',
    'Ρ-14': 'Απαγόρευση εισόδου σε οχήματα με ρυμουλκούμενο',
    'Ρ-15': 'Απαγόρευση εισόδου σε πεζούς',
    'Ρ-16': 'Απαγόρευση εισόδου σε ζωήλατα οχήματα',
    'Ρ-17': 'Απαγόρευση εισόδου σε χειράμαξες (καρότσια)',
    'Ρ-18': 'Απαγόρευση εισόδου σε γεωργικά μηχανήματα',
    'Ρ-19': 'Απαγόρευση εισόδου σε όλα τα μηχανοκίνητα οχήματα',
    'Ρ-20': 'Απαγόρευση εισόδου σε όλα τα οχήματα (και ζωήλατα)',
    'Ρ-21': 'Μέγιστο επιτρεπόμενο πλάτος — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-22': 'Μέγιστο επιτρεπόμενο ύψος — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-23': 'Μέγιστο επιτρεπόμενο μικτό βάρος — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-24': 'Μέγιστο επιτρεπόμενο βάρος ανά άξονα — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-25': 'Μέγιστο επιτρεπόμενο μήκος — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-26': 'Ελάχιστη υποχρεωτική απόσταση μεταξύ οχημάτων — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-27': 'Απαγόρευση αριστερής στροφής',
    'Ρ-28': 'Απαγόρευση δεξιάς στροφής',
    'Ρ-29': 'Απαγόρευση αναστροφής (στροφή 180°)',
    'Ρ-30': 'Απαγόρευση προσπέρασης',
    'Ρ-31': 'Απαγόρευση προσπέρασης για επαγγελματικά οχήματα',
    'Ρ-32': 'Ανώτατο όριο ταχύτητας — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-33': 'Απαγόρευση χρήσης ηχητικών οργάνων',
    'Ρ-34': 'Υποχρεωτική στάση σε τελωνειακό έλεγχο',
    'Ρ-35': 'Υποχρεωτική στάση σε σταθμό διοδίων',
    'Ρ-36': 'Πέρας όλων των απαγορεύσεων',
    'Ρ-37': 'Πέρας ανώτατου ορίου ταχύτητας',
    'Ρ-38': 'Πέρας απαγόρευσης προσπέρασης',
    'Ρ-39': 'Απαγόρευση στάθμευσης',
    'Ρ-40': 'Απαγόρευση στάσης και στάθμευσης',
    'Ρ-41': 'Απαγόρευση στάθμευσης τις μονές ημερομηνίες',
    'Ρ-42': 'Απαγόρευση στάθμευσης τις ζυγές ημερομηνίες',
    'Ρ-43': 'Είσοδος σε ζώνη ελεγχόμενης στάθμευσης',
    'Ρ-44': 'Πέρας ζώνης ελεγχόμενης στάθμευσης',
    'Ρ-45': 'Απαγόρευση εισόδου σε οχήματα με εκρηκτικά/εύφλεκτα',
    'Ρ-46': 'Απαγόρευση εισόδου σε οχήματα με ρυπογόνα υλικά',
    'Ρ-47': 'Υποχρεωτική κατεύθυνση αριστερά',
    'Ρ-48': 'Υποχρεωτική κατεύθυνση δεξιά',
    'Ρ-49': 'Υποχρεωτική κατεύθυνση ευθεία',
    'Ρ-50': 'Υποχρεωτική κατεύθυνση δεξιά ή αριστερά στον επόμενο κόμβο',
    'Ρ-50α': 'Υποχρεωτική κατεύθυνση αριστερά στον επόμενο κόμβο',
    'Ρ-50δ': 'Υποχρεωτική κατεύθυνση δεξιά στον επόμενο κόμβο',
    'Ρ-51α': 'Επιτρέπεται ευθεία ή αριστερά στον επόμενο κόμβο',
    'Ρ-51δ': 'Επιτρέπεται ευθεία ή δεξιά στον επόμενο κόμβο',
    'Ρ-52': 'Παράκαμψη εμποδίου από οποιαδήποτε πλευρά',
    'Ρ-52α': 'Παράκαμψη εμποδίου από αριστερά',
    'Ρ-52δ': 'Παράκαμψη εμποδίου από δεξιά',
    'Ρ-53': 'Υποχρεωτική κυκλική κίνηση (κόμβος)',
    'Ρ-54': 'Ποδηλατόδρομος',
    'Ρ-55': 'Πεζόδρομος',
    'Ρ-56': 'Ιππευτική διαδρομή',
    'Ρ-57': 'Ελάχιστο όριο ταχύτητας — η τιμή αναγράφεται στην πινακίδα',
    'Ρ-58': 'Πέρας ελάχιστου ορίου ταχύτητας',
    'Ρ-59': 'Υποχρεωτική χρήση αλυσίδων χιονιού',
    'Ρ-60': 'Είσοδος σε ζώνη ελέγχου ταχύτητας',
    'Ρ-61': 'Πέρας ζώνης ελέγχου ταχύτητας',
    'Ρ-62': 'Πέρας απαγόρευσης προσπέρασης για επαγγελματικά οχήματα',
    'Ρ-63': 'Απαγόρευση εισόδου σε οχήματα με ρυμουλκούμενο (όλα)',
    'Ρ-64': 'Απαγορεύεται η είσοδος σε οχήματα που μεταφέρουν επικίνδυνα υλικά (ν.5370/2026 ά.20§3)',
    'Ρ-65': 'Κοινόχρηστη διαδρομή ποδηλάτων-πεζών (ποδήλατα αριστερά)',
    'Ρ-66': 'Κοινόχρηστη διαδρομή ποδηλάτων-πεζών',
    'Ρ-66α': 'Παραλλαγή κοινόχρηστης διαδρομής ποδηλάτων-πεζών (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-67': 'Λωρίδα λεωφορείων/τρόλεϊ',
    'Ρ-67α': 'Παραλλαγή λωρίδας λεωφορείων/τρόλεϊ (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-68': 'Πέρας λωρίδας λεωφορείων/τρόλεϊ',
    'Ρ-69': 'Χώρος στάθμευσης για κατόχους κάρτας',
    'Ρ-70': 'Χώρος στάθμευσης ΤΑΞΙ',
    'Ρ-71': 'Χώρος στάθμευσης ΑμεΑ (οδηγών)',
    'Ρ-72': 'Χώρος στάθμευσης για συγκεκριμένο όχημα ΑμεΑ',
    'Ρ-73α': 'Οχήματα με ρυπογόνα υλικά: στροφή αριστερά',
    'Ρ-73δ': 'Οχήματα με ρυπογόνα υλικά: στροφή δεξιά',
    'Ρ-74α': 'Χώρος στάθμευσης για φόρτιση ηλεκτρικών (αριστερός) (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-74δ': 'Χώρος στάθμευσης για φόρτιση ηλεκτρικών (δεξιός) (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-75': 'Ειδικοί χώροι στάθμευσης (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-76': 'Έναρξη απαγόρευσης στάσης και στάθμευσης (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)',
    'Ρ-77': 'Λήξη απαγόρευσης στάσης και στάθμευσης (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)'
};

// Πινακίδες των οποίων η αριθμητική τιμή ΔΕΝ είναι σταθερή:
// αναγράφεται στην ίδια την πινακίδα και πρέπει να διαβάζεται επιτόπου.
const SIGN_VARIABLE_VALUE = new Set([
    'Ρ-21', 'Ρ-22', 'Ρ-23', 'Ρ-24', 'Ρ-25', 'Ρ-26', 'Ρ-32', 'Ρ-57'
]);

// ============================================================
// Αναζήτηση πινακίδας στο signImageMap, δοκιμάζοντας ΟΛΟΥΣ
// τους πιθανούς συνδυασμούς Unicode για το πρώτο γράμμα:
//   - ελληνικό Ρ  (U+03A1)
//   - λατινικό P  (U+0050)
//   - λατινικό R  (U+0052)
// Έτσι δεν μας νοιάζει αν το data.js ή το signs-data.json έχουν
// διαφορετικό "P" οπτικά ίδιο αλλά διαφορετικό byte.
// ============================================================
function findSignImage(prefix, number) {
    if (typeof signImageMap === 'undefined' || !signImageMap) return null;
    // Το κείμενο των παραβάσεων γράφει τα επιθήματα με ελληνικούς
    // χαρακτήρες (π.χ. Ρ-50α), αλλά το αυτόματο workflow που παράγει
    // το signs-data.json αποθηκεύει μερικά με λατινικούς (Ρ-50a).
    // Δοκιμάζουμε και τις δύο γραφές για κάθε πιθανό πρόθεμα.
    const latinNumber = number.replace(/α/g, 'a').replace(/β/g, 'b').replace(/δ/g, 'd');
    const numbers = number === latinNumber ? [number] : [number, latinNumber];
    const candidates = [];
    for (const n of numbers) {
        candidates.push('Ρ-' + n, 'P-' + n, 'R-' + n);
    }
    for (const c of candidates) {
        if (signImageMap[c]) return { code: c, url: signImageMap[c] };
    }
    return null;
}

function replaceSignCodes(text, violationId) {
    if (!text) return text;
    return text.replace(/([ΡP])-([\dαβδ]+)/g, function (match, prefix, number) {
        const found = findSignImage(prefix, number);
        if (found) {
            return `<img src="${found.url}" class="sign-img" alt="${found.code}" title="${found.code}" loading="lazy" onclick="openSignModal('${found.url}', '${found.code}', ${violationId})">`;
        }
        return match;
    });
}

// ============================================================
// Σειρά εικονιδίων πινακίδων (chip row) — αντί να «σπάμε» το
// ρέον κείμενο του τίτλου με inline εικόνες (κάποιες παραβάσεις
// αναφέρουν έως και 28 πινακίδες μαζί), βγάζουμε τους κωδικούς
// σε ξεχωριστή, wrap-able σειρά κάτω από τον τίτλο.
// Πινακίδες χωρίς διαθέσιμη εικόνα εμφανίζονται ως ετικέτα
// κειμένου, ώστε το κενό να φαίνεται αντί να εξαφανίζεται σιωπηλά.
// ============================================================
function extractSignRefs(text) {
    if (!text) return [];
    const refs = [];
    const seen = new Set();
    const re = /([ΡP])-([\dαβδ]+)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
        const found = findSignImage(m[1], m[2]);
        const code = found ? found.code : ('Ρ-' + m[2]);
        if (seen.has(code)) continue;
        seen.add(code);
        refs.push({ code: code, url: found ? found.url : null });
    }
    return refs;
}

function renderSignIconsRow(text, violationId) {
    const refs = extractSignRefs(text);
    if (!refs.length) return '';
    const chips = refs.map(function (r) {
        if (r.url) {
            return `<img src="${r.url}" class="sign-img" alt="${r.code}" title="${r.code}" loading="lazy" onclick="openSignModal('${r.url}', '${r.code}', ${violationId})">`;
        }
        return `<span class="sign-img sign-img-missing" title="${r.code} — δεν βρέθηκε εικόνα">${r.code}</span>`;
    }).join('');
    return `<div class="sign-icons-row">${chips}</div>`;
}

// ============================================================
// Καθαρή εκδοχή τίτλου για εμφάνιση — αφαιρεί τους κωδικούς
// πινακίδων (Ρ-40, Ρ-50α, ...) από το κείμενο, αφού πλέον
// εμφανίζονται ήδη σαν εικονίδια στη sign-icons-row. Χωρίς αυτό,
// κάθε κωδικός φαινόταν διπλά (μία ως κείμενο, μία ως εικόνα) και
// γέμιζε την κάρτα. Το v.name το ίδιο ΔΕΝ αλλάζει — μόνο ό,τι
// εμφανίζεται. Η αναζήτηση/εξαγωγή PDF συνεχίζουν να δουλεύουν
// στο πλήρες αρχικό κείμενο.
// ============================================================
function stripSignCodesForDisplay(text) {
    if (!text) return text;
    let out = text;
    out = out.replace(/([ΡP])-([\dαβδ]+)/g, '');
    out = out.replace(/\(\s*\)/g, '');
    out = out.replace(/,(\s*,)+/g, ',');
    out = out.replace(/\(\s*,\s*/g, '(');
    out = out.replace(/,\s*\)/g, ')');
    out = out.replace(/^\s*,\s*/, '');
    out = out.replace(/\s*,\s*$/, '');
    out = out.replace(/(\S)\/(?=\s|$)/g, '$1');
    out = out.replace(/^\s*\/\s*/, '');
    out = out.replace(/\s{2,}/g, ' ');
    out = out.trim();
    out = out.replace(/[\s,/]+$/, '');
    if (out === 'Παραβίαση') out = 'Παραβίαση πινακίδων';
    return out || text;
}

// ============================================================
// MODAL — ασφαλές άνοιγμα/κλείσιμο, συνεργάζεται με τον
// διαχειριστή επιπέδων του app.js (syncModalLock).
// ============================================================
function signEscape(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
}

function signSyncLock() {
    if (typeof window.syncModalLock === 'function') window.syncModalLock();
}

function signIsOpen() {
    const modal = document.getElementById('signModal');
    if (!modal) return false;
    const d = modal.style.display;
    return d === 'flex' || d === 'block';
}

function signFineText(violation) {
    const halfApplied = (typeof isHalfApplied === 'function') && isHalfApplied(violation);
    const value = (typeof effectiveFine === 'function') ? effectiveFine(violation) : violation.fine;
    const shown = (typeof formatFine === 'function')
        ? formatFine(value)
        : (typeof value === 'number' ? value + '€' : value);
    if (halfApplied && typeof violation.fine === 'number') {
        return shown + ' (ήμισυ από ' + violation.fine + '€ — 38§11)';
    }
    return shown;
}

function openSignModal(imgSrc, signCode, violationId) {
    const modal = document.getElementById('signModal');
    const modalImg = document.getElementById('modalSignImg');
    const modalName = document.getElementById('modalSignName');
    const modalDetails = document.getElementById('modalSignDetails');
    if (!modal || !modalImg || !modalName || !modalDetails) return;

    modalImg.src = imgSrc;
    modalImg.alt = signCode;

    const rawDescription = signDescriptions[signCode] || signCode;
    const isUnverified = rawDescription.includes('ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ');
    const description = rawDescription.replace(' (ΜΗ ΕΠΙΒΕΒΑΙΩΜΕΝΟ)', '');

    const warnIcon = (typeof icon === 'function') ? icon('alertTriangle', 'icon-svg icon-inline') : '';
    let noticeHtml = '';
    if (isUnverified) {
        noticeHtml += '<div class="sign-unverified-warning">' + warnIcon +
            ' Η περιγραφή αυτής της πινακίδας δεν έχει ακόμη επιβεβαιωθεί με επίσημη πηγή — έλεγξέ την πριν τη χρησιμοποιήσεις.</div>';
    }
    if (SIGN_VARIABLE_VALUE.has(signCode)) {
        noticeHtml += '<div class="sign-unverified-warning">' + warnIcon +
            ' Η αριθμητική τιμή δεν είναι σταθερή: αναγράφεται στην ίδια την πινακίδα. Διάβασέ την επιτόπου πριν τη βεβαίωση.</div>';
    }

    const violation = (typeof data !== 'undefined' && Array.isArray(data))
        ? data.find(function (v) { return v.id === violationId; })
        : null;

    modalName.textContent = signCode + ' – ' + description;

    if (violation) {
        const parts = [];
        if (violation.fine !== undefined && violation.fine !== null && violation.fine !== '') {
            parts.push('Πρόστιμο: ' + signFineText(violation));
        }
        if (violation.suspend && violation.suspend !== '-') {
            parts.push('Κύρωση: ' + violation.suspend);
        }
        if (violation.points > 0) {
            parts.push('Βαθμοί ΣΕΣΟ: ' + violation.points);
        }
        const body = parts.length
            ? parts.map(signEscape).join(' | ')
            : 'Δεν υπάρχουν διαθέσιμες πληροφορίες ποινών.';
        modalDetails.innerHTML = noticeHtml + '<div>' + body + '</div>';
    } else {
        modalDetails.innerHTML = noticeHtml + '<div>Πινακίδα χωρίς αντιστοιχισμένη παράβαση.</div>';
    }

    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
    signSyncLock();
}

function closeSignModal() {
    if (!signIsOpen()) return;
    const modal = document.getElementById('signModal');
    modal.style.display = 'none';
    signSyncLock();
}

document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && signIsOpen()) closeSignModal();
});

(function bindSignBackdrop() {
    const modal = document.getElementById('signModal');
    if (!modal) return;
    modal.addEventListener('click', function (e) {
        if (e.target === e.currentTarget) closeSignModal();
    });
})();

window.findSignImage = findSignImage;
window.replaceSignCodes = replaceSignCodes;
window.extractSignRefs = extractSignRefs;
window.renderSignIconsRow = renderSignIconsRow;
window.stripSignCodesForDisplay = stripSignCodesForDisplay;
window.openSignModal = openSignModal;
window.closeSignModal = closeSignModal;