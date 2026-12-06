// ============================================================
// first-aid.js — ΕΚΤΑΚΤΗ ΑΝΑΓΚΗ (v27.2)
// Τρία εγχειρίδια επί τόπου: Τροχαίο / ΚΑΡΠΑ / AED.
// Βήμα-βήμα, χωρίς εικόνες, offline, με μετρονόμο και χρονόμετρο.
// Ενσωματώνεται με τον διαχειριστή επιπέδων modal του app.js.
// ============================================================

var faState = {
    view: 'hub',
    mode: 'cpr',
    step: 0,
    handsOnly: false,
    sound: true,
    vibrate: true,
    bpm: 110,
    scale: 1,
    count: 0,
    metro: false,
    timerOn: false,
    timerLeft: 120
};

var faEls = null;
var faAudio = null;
var faMetroTimer = null;
var faClockTimer = null;
var faWakeLock = null;
var faTouchX = null;

// ------------------------------------------------------------
// ΠΕΡΙΕΧΟΜΕΝΟ
// ------------------------------------------------------------
const FA_SCENE = [
    {
        tag: 'ΣΚΗΝΗ',
        title: 'Κράτα το σημείο ασφαλές',
        lead: 'Περιπολικό λοξά πίσω, φώτα και warning αναμμένα.',
        points: [
            'Φόρεσε ανακλαστικό γιλέκο πριν βγεις.',
            'Τριγωνικό ή κώνοι: πάνω από 50 μ. εκτός κατοικημένης, πάνω από 20 μ. εντός.',
            'Πρόσεχε καύσιμα, πεσμένα καλώδια, καπνό, διερχόμενα.',
            'Μην γίνεις δεύτερος τραυματίας.'
        ],
        art: 'scene'
    },
    {
        tag: 'ΕΚΤΙΜΗΣΗ',
        title: 'Τι έχεις μπροστά σου',
        lead: 'Μέτρα πριν καλέσεις, για να δώσεις σωστή εικόνα.',
        points: [
            'Πόσα οχήματα, πόσα άτομα, πόσοι τραυματίες.',
            'Εγκλωβισμοί, διαρροή καυσίμων, φωτιά, ανατροπή.',
            'Πινακίδες και θέση οχημάτων — σημείωσέ τα πριν μετακινηθούν.',
            'Αν υπάρχει κίνδυνος για άλλους, προτεραιότητα στην ασφάλιση του σημείου.'
        ],
        art: 'assess'
    },
    {
        tag: 'ΚΛΗΣΗ',
        title: 'Ζήτα τα σωστά μέσα',
        lead: '166 για τραυματίες · 199 για εγκλωβισμό ή φωτιά.',
        points: [
            'Πες οδό ή χιλιομετρική θέση και κατεύθυνση.',
            'Πες αριθμό οχημάτων και εκτίμηση τραυματιών.',
            'Αν κάποιος δεν αναπνέει, πες το αμέσως — αλλάζει η προτεραιότητα.',
            'Μην κλείσεις πριν σου πουν. Βάλε ανοικτή ακρόαση.'
        ],
        art: 'call',
        call: true
    },
    {
        tag: 'ΤΡΑΥΜΑΤΙΕΣ',
        title: 'Μην μετακινείς',
        lead: 'Μετακίνηση μόνο για άμεσο κίνδυνο: φωτιά, καύσιμα, κυκλοφορία.',
        points: [
            'Μην βγάζεις κράνος από μοτοσικλετιστή.',
            'Σταθεροποίησε κεφάλι και αυχένα με τα χέρια, χωρίς έλξη.',
            'Έλεγξε αντίδραση και αναπνοή. Δεν αναπνέει φυσιολογικά → ΚΑΡΠΑ.',
            'Σοβαρή αιμορραγία: άμεση πίεση με ύφασμα, μην το σηκώνεις.'
        ],
        art: 'casualty'
    },
    {
        tag: 'ΚΑΤΑΓΡΑΦΗ',
        title: 'Στοιχεία πριν χαθούν',
        lead: 'Φωτογράφησε τη συνολική εικόνα και τις θέσεις.',
        points: [
            'Θέσεις οχημάτων, ίχνη τροχοπέδησης, θραύσματα, πινακίδες.',
            'Στοιχεία οδηγών, ασφαλιστήρια, μάρτυρες με τηλέφωνα.',
            'Ώρα, καιρός, φωτισμός, κατάσταση οδοστρώματος.',
            'Μετακίνηση οχημάτων μόνο αφού σημειώσεις θέσεις ή αν εμποδίζουν επικίνδυνα.'
        ],
        art: 'record'
    }
];

const FA_CPR = [
    {
        tag: 'ΑΣΦΑΛΕΙΑ',
        title: 'Κοίτα γύρω σου',
        lead: 'Μην γίνεις δεύτερος τραυματίας.',
        points: [
            'Κυκλοφορία, φωτιά, καπνός, πεσμένα καλώδια.',
            'Σήμανε ή σταμάτησε την κυκλοφορία πριν πλησιάσεις.',
            'Μετακίνησε τον ασθενή ΜΟΝΟ αν υπάρχει άμεσος κίνδυνος.'
        ],
        art: 'scene'
    },
    {
        tag: 'ΑΝΤΙΔΡΑΣΗ',
        title: 'Φώναξε — τίναξε τους ώμους',
        lead: '«Είσαι καλά; Άνοιξε τα μάτια σου!»',
        points: [
            'Τίναξε απαλά και τους δύο ώμους.',
            'Καμία αντίδραση → προχώρα αμέσως.',
            'Αν αντιδρά, άφησέ τον στη θέση του και παρακολούθησε.'
        ],
        art: 'shoulders'
    },
    {
        tag: 'ΚΛΗΣΗ',
        title: 'Κάλεσε 166 ή 112',
        lead: 'Ανοικτή ακρόαση και πες τοποθεσία.',
        points: [
            'Πες: δεν έχει τις αισθήσεις του, δεν αναπνέει φυσιολογικά.',
            'Αν υπάρχει άλλος, στείλε τον να φέρει AED.',
            'Μην κλείσεις το τηλέφωνο πριν σου πουν.'
        ],
        art: 'call',
        call: true
    },
    {
        tag: 'ΑΝΑΠΝΟΗ',
        title: 'Άνοιξε αεραγωγό — έλεγξε 10″',
        lead: 'Ανάκληση κεφαλής, ανύψωση πηγουνιού.',
        points: [
            'Κοίτα τον θώρακα, άκουσε, νιώσε — το πολύ 10 δευτερόλεπτα.',
            'Λαχανιαστές αναπνοές (gasping) ΔΕΝ είναι φυσιολογικές.',
            'Δεν αναπνέει φυσιολογικά → ξεκίνα συμπιέσεις.'
        ],
        art: 'airway'
    },
    {
        tag: 'ΣΥΜΠΙΕΣΕΙΣ',
        title: '30 συμπιέσεις θώρακα',
        lead: 'Κέντρο του θώρακα — κάτω μισό του στέρνου.',
        points: [
            'Βάθος 5–6 εκατοστά, ρυθμός 100–120 ανά λεπτό.',
            'Άσε τον θώρακα να επανέρχεται πλήρως.',
            'Ώμοι πάνω από τα χέρια, αγκώνες τεντωμένοι.',
            'Σκληρή επιφάνεια — όχι στρώμα ή χορτάρι.'
        ],
        art: 'hands',
        metro: true
    },
    {
        tag: 'ΕΜΦΥΣΗΣΕΙΣ',
        title: '2 εμφυσήσεις',
        lead: 'Μία δευτερόλεπτο η καθεμία — ο θώρακας να ανεβαίνει.',
        points: [
            'Κλείσε τη μύτη, σφράγισε το στόμα, εμφύσησε.',
            'Δεν είσαι εκπαιδευμένος ή δεν έχεις προστατευτικό;',
            'Πάτα «Μόνο συμπιέσεις» και συνέχισε ασταμάτητα.'
        ],
        art: 'breath',
        breath: true
    },
    {
        tag: 'ΣΥΝΕΧΕΙΑ',
        title: 'Κύκλοι 30:2 — χωρίς διακοπή',
        lead: 'Μέχρι να έρθει ΕΚΑΒ ή να αντιδράσει.',
        points: [
            'Άλλαξε διασώστη κάθε 2 λεπτά (χρονόμετρο).',
            'AED μόλις φτάσει — άναψέ τον και ακολούθησέ τον.',
            'Ελαχιστοποίησε κάθε παύση στις συμπιέσεις.'
        ],
        art: 'cycle',
        metro: true,
        clock: true
    }
];

const FA_AED = [
    {
        tag: 'ΕΝΕΡΓΟΠΟΙΗΣΗ',
        title: 'Άναψε τον AED',
        lead: 'Ακολούθησε τις φωνητικές οδηγίες του.',
        points: [
            'Άνοιξε το καπάκι ή πάτα το κουμπί ON.',
            'Ο AED μιλάει και σου λέει τι να κάνεις.',
            'Συνέχισε ΚΑΡΠΑ μέχρι να τοποθετηθούν τα ηλεκτρόδια.'
        ],
        art: 'aed'
    },
    {
        tag: 'ΘΩΡΑΚΑΣ',
        title: 'Γύμνωσε και στέγνωσε',
        lead: 'Γυμνός, στεγνός θώρακας.',
        points: [
            'Αφαίρεσε αυτοκόλλητα φαρμάκων και σκούπισε ιδρώτα ή νερό.',
            'Πολλές τρίχες; ξύρισε τα σημεία των ηλεκτροδίων.',
            'Βηματοδότης; βάλε το ηλεκτρόδιο τουλάχιστον 8 εκ. μακριά.',
            'Βγάλε τον ασθενή από νερό ή λακκούβα.'
        ],
        art: 'chest'
    },
    {
        tag: 'ΗΛΕΚΤΡΟΔΙΑ',
        title: 'Τοποθέτησε τα pads',
        lead: 'Δεξιά κάτω από την κλείδα — αριστερά πλάγια.',
        points: [
            'Δεξιό: κάτω από την κλείδα, δεξιά του στέρνου.',
            'Αριστερό: πλάγια, κάτω από τη μασχάλη.',
            'Παιδί κάτω των 8 ετών: παιδικά pads ή attenuator.',
            'Αν δεν υπάρχουν παιδικά, χρησιμοποίησε ενηλίκων — μην τα ακουμπήσεις μεταξύ τους.'
        ],
        art: 'pads'
    },
    {
        tag: 'ΑΝΑΛΥΣΗ',
        title: 'ΜΗΝ ΑΚΟΥΜΠΑΤΕ',
        lead: 'Ο AED αναλύει τον καρδιακό ρυθμό.',
        points: [
            'Όλοι μακριά από τον ασθενή.',
            'Μην κάνεις συμπιέσεις όσο αναλύει.',
            'Περίμενε την οδηγία του μηχανήματος.'
        ],
        art: 'stop',
        danger: true
    },
    {
        tag: 'ΣΟΚ',
        title: 'Σοκ μόνο αν ζητηθεί',
        lead: 'Όλοι μακριά → πάτα SHOCK.',
        points: [
            'Φώναξε «όλοι μακριά» και έλεγξε οπτικά.',
            'Αμέσως μετά το σοκ: ΚΑΡΠΑ για 2 λεπτά.',
            'Δεν συστήνεται σοκ: ξεκίνα αμέσως ΚΑΡΠΑ 2 λεπτά.'
        ],
        art: 'shock',
        danger: true,
        clock: true
    },
    {
        tag: 'ΣΥΝΕΧΕΙΑ',
        title: 'ΚΑΡΠΑ 2′ — ξανά ανάλυση',
        lead: 'Άσε τον AED να ξανααναλύσει μόνος του.',
        points: [
            'Μην βγάζεις τα ηλεκτρόδια.',
            'Συνέχισε μέχρι να έρθει ΕΚΑΒ ή να αντιδράσει.',
            'Άλλαξε διασώστη κάθε 2 λεπτά.'
        ],
        art: 'cycle',
        metro: true,
        clock: true
    }
];

const FA_MODES = [
    { id: 'scene', label: 'Τροχαίο', steps: FA_SCENE, hint: 'Σημείο, εκτίμηση, κλήση' },
    { id: 'cpr',   label: 'ΚΑΡΠΑ',   steps: FA_CPR,   hint: 'Δεν αντιδρά, δεν αναπνέει' },
    { id: 'aed',   label: 'AED',     steps: FA_AED,   hint: 'Απινιδωτής βήμα-βήμα' }
];

// ------------------------------------------------------------
// ΣΧΗΜΑΤΑ
// ------------------------------------------------------------
function faArt(kind) {
    const navy = '#0B1F3A', red = '#DC2626', gold = '#D9B36C', pale = '#E8EEF7', green = '#16A34A';
    const wrap = function (inner) {
        return '<svg viewBox="0 0 200 130" class="fa-svg" role="img" aria-hidden="true">' + inner + '</svg>';
    };
    const torso = '<rect x="70" y="14" width="60" height="104" rx="26" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5"/>';

    switch (kind) {
        case 'hands':
            return wrap(torso +
                '<circle cx="100" cy="66" r="17" fill="' + red + '" opacity=".92"/>' +
                '<circle cx="100" cy="66" r="7" fill="#fff"/>' +
                '<path d="M100 26v18M100 88v18" stroke="' + navy + '" stroke-width="2" stroke-dasharray="4 4"/>' +
                '<text x="100" y="127" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">ΚΕΝΤΡΟ ΘΩΡΑΚΑ</text>');
        case 'pads':
            return wrap(torso +
                '<rect x="76" y="30" width="24" height="17" rx="5" fill="' + red + '"/>' +
                '<rect x="104" y="72" width="24" height="17" rx="5" fill="' + gold + '"/>' +
                '<text x="150" y="42" font-size="9" font-weight="700" fill="' + red + '">ΔΕΞΙΑ</text>' +
                '<text x="150" y="86" font-size="9" font-weight="700" fill="' + navy + '">ΑΡΙΣΤΕΡΑ</text>' +
                '<path d="M100 38h44M128 80h16" stroke="' + navy + '" stroke-width="1.5" stroke-dasharray="3 3"/>');
        case 'airway':
            return wrap('<circle cx="86" cy="58" r="30" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5"/>' +
                '<path d="M70 78q22 20 44 4" stroke="' + red + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
                '<path d="M120 44l26-14" stroke="' + gold + '" stroke-width="4" stroke-linecap="round"/>' +
                '<text x="100" y="122" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">ΑΝΑΚΛΗΣΗ ΚΕΦΑΛΗΣ</text>');
        case 'stop':
            return wrap('<circle cx="100" cy="62" r="42" fill="' + red + '"/>' +
                '<rect x="72" y="55" width="56" height="14" rx="7" fill="#fff"/>' +
                '<text x="100" y="122" text-anchor="middle" font-size="9.5" font-weight="800" fill="' + red + '">ΟΛΟΙ ΜΑΚΡΙΑ</text>');
        case 'shock':
            return wrap('<circle cx="100" cy="62" r="40" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5"/>' +
                '<path d="M106 28l-22 38h16l-8 32 26-42h-17z" fill="' + gold + '" stroke="' + navy + '" stroke-width="2" stroke-linejoin="round"/>');
        case 'call':
            return wrap('<rect x="74" y="14" width="52" height="98" rx="13" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5"/>' +
                '<text x="100" y="52" text-anchor="middle" font-size="21" font-weight="800" fill="' + red + '">166</text>' +
                '<text x="100" y="76" text-anchor="middle" font-size="16" font-weight="800" fill="' + navy + '">112</text>' +
                '<text x="100" y="97" text-anchor="middle" font-size="13" font-weight="800" fill="' + gold + '">199</text>');
        case 'breath':
            return wrap(torso +
                '<path d="M100 34c-14 0-22 10-22 20s10 18 22 18 22-8 22-18-8-20-22-20z" fill="' + gold + '" opacity=".55"/>' +
                '<path d="M100 12v14" stroke="' + red + '" stroke-width="4" stroke-linecap="round"/>' +
                '<text x="100" y="127" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">1 ΔΕΥΤ. × 2</text>');
        case 'chest':
            return wrap(torso +
                '<path d="M78 44h44M78 62h44M78 80h44" stroke="' + gold + '" stroke-width="3" stroke-linecap="round"/>' +
                '<text x="100" y="127" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">ΓΥΜΝΟΣ · ΣΤΕΓΝΟΣ</text>');
        case 'shoulders':
            return wrap(torso +
                '<circle cx="74" cy="34" r="10" fill="' + red + '"/>' +
                '<circle cx="126" cy="34" r="10" fill="' + red + '"/>' +
                '<text x="100" y="127" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">ΤΙΝΑΞΕ ΤΟΥΣ ΩΜΟΥΣ</text>');
        case 'cycle':
            return wrap('<circle cx="100" cy="62" r="38" fill="none" stroke="' + pale + '" stroke-width="12"/>' +
                '<path d="M100 24a38 38 0 0 1 33 57" fill="none" stroke="' + red + '" stroke-width="12" stroke-linecap="round"/>' +
                '<text x="100" y="69" text-anchor="middle" font-size="20" font-weight="800" fill="' + navy + '">30:2</text>');
        case 'aed':
            return wrap('<rect x="62" y="20" width="76" height="86" rx="12" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5"/>' +
                '<path d="M104 38l-16 28h12l-6 22 20-32h-13z" fill="' + gold + '" stroke="' + navy + '" stroke-width="1.8" stroke-linejoin="round"/>' +
                '<circle cx="100" cy="114" r="6" fill="' + green + '"/>');
        case 'scene':
            return wrap('<path d="M20 96h160" stroke="' + navy + '" stroke-width="3"/>' +
                '<path d="M46 96l16-26 16 26z" fill="' + red + '"/>' +
                '<path d="M96 96l16-26 16 26z" fill="' + gold + '"/>' +
                '<rect x="140" y="70" width="34" height="20" rx="6" fill="' + pale + '" stroke="' + navy + '" stroke-width="2"/>' +
                '<text x="100" y="122" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">ΣΗΜΑΝΕ ΤΟ ΣΗΜΕΙΟ</text>');
        case 'assess':
            return wrap('<circle cx="100" cy="60" r="36" fill="none" stroke="' + navy + '" stroke-width="3"/>' +
                '<path d="M126 86l22 22" stroke="' + navy + '" stroke-width="7" stroke-linecap="round"/>' +
                '<text x="100" y="67" text-anchor="middle" font-size="17" font-weight="800" fill="' + red + '">?</text>');
        case 'casualty':
            return wrap('<rect x="40" y="72" width="120" height="16" rx="8" fill="' + pale + '" stroke="' + navy + '" stroke-width="2"/>' +
                '<circle cx="56" cy="60" r="13" fill="' + pale + '" stroke="' + navy + '" stroke-width="2"/>' +
                '<path d="M46 48q10-12 22-2" stroke="' + red + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
                '<text x="100" y="118" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + red + '">ΜΗΝ ΜΕΤΑΚΙΝΕΙΣ</text>');
        case 'record':
            return wrap('<rect x="60" y="26" width="80" height="72" rx="10" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5"/>' +
                '<circle cx="100" cy="62" r="18" fill="#fff" stroke="' + navy + '" stroke-width="2.5"/>' +
                '<circle cx="100" cy="62" r="8" fill="' + gold + '"/>' +
                '<rect x="86" y="18" width="28" height="10" rx="4" fill="' + navy + '"/>' +
                '<text x="100" y="122" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + navy + '">ΦΩΤΟΓΡΑΦΗΣΕ</text>');
        default:
            return wrap('<path d="M100 18l70 92H30z" fill="' + pale + '" stroke="' + navy + '" stroke-width="2.5" stroke-linejoin="round"/>' +
                '<rect x="95" y="52" width="10" height="30" rx="5" fill="' + red + '"/>' +
                '<circle cx="100" cy="92" r="6" fill="' + red + '"/>');
    }
}

// ------------------------------------------------------------
// STYLES
// ------------------------------------------------------------
function faStyles() {
    if (document.getElementById('faStyles')) return;
    const st = document.createElement('style');
    st.id = 'faStyles';
    st.textContent = [
        "#faOverlay{position:fixed;inset:0;z-index:10000;display:none;flex-direction:column;background:linear-gradient(168deg,#0B1F3A 0%,#152E52 42%,#4A0F17 100%);font-family:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#fff}",
        '#faOverlay.on{display:flex}',
        '#faOverlay *{box-sizing:border-box}',
        '.fa-top{display:flex;align-items:center;gap:7px;padding:10px 12px;background:rgba(0,0,0,.3);border-bottom:1px solid rgba(217,179,108,.35);flex-wrap:wrap}',
        '.fa-call{display:flex;align-items:center;justify-content:center;min-width:60px;height:44px;padding:0 13px;border-radius:12px;background:#DC2626;color:#fff;font-weight:800;font-size:17px;text-decoration:none;border:2px solid rgba(255,255,255,.34);letter-spacing:.5px}',
        '.fa-call.alt{background:#fff;color:#B91C1C}',
        '.fa-call.fire{background:#D97706;color:#fff}',
        '.fa-call:active{transform:scale(.95)}',
        '.fa-x{margin-left:auto;width:44px;height:44px;border-radius:12px;border:1.5px solid rgba(255,255,255,.32);background:transparent;color:#fff;font-size:17px;cursor:pointer}',
        '.fa-bar{display:flex;gap:6px;padding:8px 12px;overflow-x:auto;background:rgba(0,0,0,.2);scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
        '.fa-bar::-webkit-scrollbar{height:7px}',
        '.fa-bar::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
        '.fa-bar::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
        '.fa-bar::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
        '.fa-ctl{flex:0 0 auto;height:40px;padding:0 12px;border-radius:10px;border:1.5px solid rgba(255,255,255,.24);background:rgba(255,255,255,.07);color:#E7EEF8;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;font-family:inherit}',
        '.fa-ctl.on{background:#16A34A;border-color:#16A34A;color:#fff}',
        '.fa-ctl.warn{background:#D97706;border-color:#D97706;color:#fff}',
        '.fa-ctl.hot{background:#DC2626;border-color:#DC2626;color:#fff}',
        '.fa-ctl select{background:transparent;border:0;color:inherit;font:inherit;cursor:pointer}',
        '.fa-body{flex:1;overflow-y:auto;padding:14px 14px 8px;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
        '.fa-body::-webkit-scrollbar{width:9px}',
        '.fa-body::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:8px}',
        '.fa-body::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:8px}',
        '.fa-body::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
        '.fa-hub{max-width:520px;margin:0 auto}',
        '.fa-hub h2{font-size:20px;font-weight:800;margin:2px 0 4px;letter-spacing:.3px}',
        '.fa-hub p{font-size:12.5px;color:#B9CBE2;margin:0 0 14px;line-height:1.5}',
        '.fa-pick{display:block;width:100%;text-align:left;background:#fff;color:#0B1F3A;border:0;border-left:5px solid #D9B36C;border-radius:16px;padding:15px 16px;margin-bottom:10px;cursor:pointer;font-family:inherit;box-shadow:0 8px 26px rgba(0,0,0,.32)}',
        '.fa-pick.cpr{border-left-color:#DC2626}',
        '.fa-pick.aed{border-left-color:#D97706}',
        '.fa-pick b{display:block;font-size:18px;font-weight:800;line-height:1.2}',
        '.fa-pick span{display:block;font-size:12px;color:#5B6B80;margin-top:3px}',
        '.fa-pick:active{transform:scale(.985)}',
        '.fa-hubnote{font-size:11px;color:#9FB2CC;line-height:1.55;margin-top:6px;text-align:center}',
        '.fa-crumbs{display:flex;align-items:center;gap:8px;margin-bottom:10px}',
        '.fa-back{height:34px;padding:0 12px;border-radius:9px;border:1.5px solid rgba(255,255,255,.28);background:transparent;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit}',
        '.fa-modename{font-size:12px;font-weight:800;letter-spacing:1px;color:#D9B36C;text-transform:uppercase}',
        '.fa-dots{display:flex;gap:6px;justify-content:center;margin-bottom:12px}',
        '.fa-dot{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.26);border:0;padding:0;cursor:pointer}',
        '.fa-dot.on{background:#DC2626;transform:scale(1.35)}',
        '.fa-dot.done{background:#D9B36C}',
        '.fa-card{max-width:520px;margin:0 auto;background:#fff;color:#0F172A;border-radius:20px;border-top:4px solid #D9B36C;padding:18px 16px 20px;box-shadow:0 20px 60px rgba(0,0,0,.45)}',
        '.fa-card.danger{border-top-color:#DC2626;background:#FFF1F1}',
        '.fa-tag{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:1.2px;color:#fff;background:#0B1F3A;padding:5px 10px;border-radius:7px}',
        '.fa-card.danger .fa-tag{background:#DC2626}',
        '.fa-title{font-size:calc(26px * var(--fa-scale,1));font-weight:800;line-height:1.16;margin:12px 0 6px;color:#0B1F3A}',
        '.fa-card.danger .fa-title{color:#B91C1C;font-size:calc(30px * var(--fa-scale,1))}',
        '.fa-lead{font-size:calc(15.5px * var(--fa-scale,1));font-weight:600;color:#334155;line-height:1.45;margin:0 0 10px}',
        '.fa-svg{width:100%;max-width:225px;height:auto;display:block;margin:6px auto 10px}',
        '.fa-list{list-style:none;margin:0;padding:0}',
        '.fa-list li{position:relative;padding:8px 0 8px 22px;font-size:calc(13.5px * var(--fa-scale,1));line-height:1.5;color:#1E293B;border-top:1px solid #E2E8F0}',
        '.fa-list li:before{content:"";position:absolute;left:4px;top:15px;width:8px;height:8px;border-radius:2px;background:#D9B36C}',
        '.fa-live{display:flex;gap:10px;margin:14px 0 4px;flex-wrap:wrap}',
        '.fa-metro{flex:1 1 150px;min-height:66px;border-radius:14px;border:2px solid #0B1F3A;background:#0B1F3A;color:#fff;font-weight:800;font-size:14px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-family:inherit}',
        '.fa-metro.on{background:#DC2626;border-color:#DC2626}',
        '.fa-metro small{font-weight:600;font-size:11px;opacity:.86}',
        '.fa-pulse{width:14px;height:14px;border-radius:50%;background:#94A3B8;transition:background .08s,box-shadow .08s}',
        '.fa-pulse.hit{background:#fff;box-shadow:0 0 0 6px rgba(255,255,255,.26)}',
        '.fa-count{flex:1 1 126px;min-height:66px;border-radius:14px;border:2px dashed #D9B36C;background:#FFF7E6;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;color:#0B1F3A;cursor:pointer}',
        '.fa-count b{font-size:26px;line-height:1;font-variant-numeric:tabular-nums}',
        '.fa-count small{font-size:10.5px;font-weight:600;color:#64748B}',
        '.fa-clock{flex:1 1 126px;min-height:66px;border-radius:14px;border:2px solid #E2E8F0;background:#F4F6F9;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;color:#0B1F3A;cursor:pointer}',
        '.fa-clock.on{border-color:#16A34A;background:#ECFDF3}',
        '.fa-clock b{font-size:24px;line-height:1;font-variant-numeric:tabular-nums}',
        '.fa-clock small{font-size:10.5px;font-weight:600;color:#64748B}',
        '.fa-banner{margin-top:12px;padding:12px;border-radius:12px;background:#DC2626;color:#fff;font-weight:800;text-align:center;font-size:calc(14.5px * var(--fa-scale,1));display:none}',
        '.fa-banner.on{display:block;animation:faPop .25s ease}',
        '@keyframes faPop{from{transform:scale(.94);opacity:0}to{transform:scale(1);opacity:1}}',
        '.fa-note{max-width:520px;margin:12px auto 0;font-size:11px;line-height:1.5;color:#9FB2CC;text-align:center}',
        '.fa-nav{display:flex;gap:10px;padding:12px;background:rgba(0,0,0,.32);border-top:1px solid rgba(217,179,108,.3)}',
        '.fa-nav button{flex:1;min-height:54px;border-radius:14px;border:0;font-weight:800;font-size:15.5px;cursor:pointer;font-family:inherit}',
        '.fa-prev{background:rgba(255,255,255,.15);color:#fff}',
        '.fa-next{background:#DC2626;color:#fff}',
        '.fa-nav button:disabled{opacity:.34}',
        '.fa-nav button:active{transform:scale(.98)}',
        '@media(min-width:600px){.fa-title{font-size:calc(30px * var(--fa-scale,1))}}'
    ].join('\n');
    document.head.appendChild(st);
}

// ------------------------------------------------------------
// ΗΧΟΣ / ΔΟΝΗΣΗ
// ------------------------------------------------------------
function faCtx() {
    if (!faAudio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { faAudio = new AC(); } catch (e) { return null; }
    }
    if (faAudio.state === 'suspended') { try { faAudio.resume(); } catch (e) {} }
    return faAudio;
}

function faBeep(freq, dur, gain) {
    if (!faState.sound) return;
    const ctx = faCtx();
    if (!ctx) return;
    try {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.frequency.value = freq;
        g.gain.value = gain;
        o.start();
        o.stop(ctx.currentTime + dur);
    } catch (e) {}
}

function faBuzz(pattern) {
    if (!faState.vibrate || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (e) {}
}

// ------------------------------------------------------------
// ΜΕΤΡΟΝΟΜΟΣ / ΧΡΟΝΟΜΕΤΡΟ
// ------------------------------------------------------------
function faMetroStart() {
    faMetroStop(true);
    faState.metro = true;
    faState.count = 0;
    faMetroTimer = setInterval(faBeat, Math.round(60000 / faState.bpm));
    faBeat();
    faPaint();
}

function faMetroStop(quiet) {
    if (faMetroTimer) { clearInterval(faMetroTimer); faMetroTimer = null; }
    faState.metro = false;
    if (!quiet) faPaint();
}

function faBeat() {
    faBeep(880, 0.05, 0.3);
    faBuzz(28);
    faState.count++;
    if (faEls && faEls.pulse) {
        faEls.pulse.classList.add('hit');
        setTimeout(function () { if (faEls && faEls.pulse) faEls.pulse.classList.remove('hit'); }, 90);
    }
    if (faState.count >= 30) {
        faState.count = 0;
        if (!faState.handsOnly && faEls && faEls.banner) {
            faEls.banner.textContent = '2 ΕΜΦΥΣΗΣΕΙΣ — μετά συνέχισε συμπιέσεις';
            faEls.banner.classList.add('on');
            faBeep(1200, 0.12, 0.35);
            faBuzz([90, 60, 90]);
            setTimeout(function () { if (faEls && faEls.banner) faEls.banner.classList.remove('on'); }, 3500);
        }
    }
    faPaint();
}

function faClockStart() {
    faClockStop(true);
    faState.timerOn = true;
    faState.timerLeft = 120;
    faClockTimer = setInterval(function () {
        faState.timerLeft--;
        if (faState.timerLeft <= 0) {
            faState.timerLeft = 120;
            faBeep(1000, 0.15, 0.4);
            faBuzz([220, 100, 220]);
            if (faEls && faEls.banner) {
                faEls.banner.textContent = 'ΑΛΛΑΓΗ ΔΙΑΣΩΣΤΗ — συνέχισε χωρίς διακοπή';
                faEls.banner.classList.add('on');
                setTimeout(function () { if (faEls && faEls.banner) faEls.banner.classList.remove('on'); }, 4000);
            }
        }
        faPaint();
    }, 1000);
    faPaint();
}

function faClockStop(quiet) {
    if (faClockTimer) { clearInterval(faClockTimer); faClockTimer = null; }
    faState.timerOn = false;
    faState.timerLeft = 120;
    if (!quiet) faPaint();
}

// ------------------------------------------------------------
// WAKE LOCK / LOCK SYNC
// ------------------------------------------------------------
async function faLock() {
    try {
        if ('wakeLock' in navigator) faWakeLock = await navigator.wakeLock.request('screen');
    } catch (e) { faWakeLock = null; }
}

function faUnlock() {
    try { if (faWakeLock) faWakeLock.release(); } catch (e) {}
    faWakeLock = null;
}

function faSyncLock() {
    if (typeof window.syncModalLock === 'function') window.syncModalLock();
    else document.body.classList.add('modal-open');
}

// ------------------------------------------------------------
// DOM
// ------------------------------------------------------------
function faBuild() {
    if (faEls) return;
    faStyles();
    const ov = document.createElement('div');
    ov.id = 'faOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Έκτακτη ανάγκη — πρώτες βοήθειες');
    ov.innerHTML =
        '<div class="fa-top">' +
            '<a class="fa-call" href="tel:166">166</a>' +
            '<a class="fa-call alt" href="tel:112">112</a>' +
            '<a class="fa-call fire" href="tel:199">199</a>' +
            '<button type="button" class="fa-x" data-fa-close aria-label="Κλείσιμο">✕</button>' +
        '</div>' +
        '<div class="fa-bar">' +
            '<button type="button" class="fa-ctl" data-fa-sound></button>' +
            '<button type="button" class="fa-ctl" data-fa-vib></button>' +
            '<button type="button" class="fa-ctl" data-fa-hands></button>' +
            '<label class="fa-ctl">Ρυθμός <select data-fa-bpm>' +
                '<option value="100">100</option><option value="110">110</option><option value="120">120</option>' +
            '</select></label>' +
            '<button type="button" class="fa-ctl" data-fa-smaller>A−</button>' +
            '<button type="button" class="fa-ctl" data-fa-bigger>A+</button>' +
            '<button type="button" class="fa-ctl" data-fa-metro></button>' +
            '<button type="button" class="fa-ctl" data-fa-clock></button>' +
            '<button type="button" class="fa-ctl warn" data-fa-hub>Αρχή</button>' +
            '<button type="button" class="fa-ctl hot" data-fa-reset>Επανεκκίνηση</button>' +
        '</div>' +
        '<div class="fa-body" data-fa-body></div>' +
        '<div class="fa-nav" data-fa-nav>' +
            '<button type="button" class="fa-prev" data-fa-prev>ΠΙΣΩ</button>' +
            '<button type="button" class="fa-next" data-fa-next>ΕΠΟΜΕΝΟ</button>' +
        '</div>';
    document.body.appendChild(ov);

    faEls = {
        ov: ov,
        body: ov.querySelector('[data-fa-body]'),
        nav: ov.querySelector('[data-fa-nav]'),
        prev: ov.querySelector('[data-fa-prev]'),
        next: ov.querySelector('[data-fa-next]'),
        sound: ov.querySelector('[data-fa-sound]'),
        vib: ov.querySelector('[data-fa-vib]'),
        hands: ov.querySelector('[data-fa-hands]'),
        bpm: ov.querySelector('[data-fa-bpm]'),
        metro: ov.querySelector('[data-fa-metro]'),
        clock: ov.querySelector('[data-fa-clock]'),
        card: null, dots: null, pulse: null, banner: null,
        count: null, clockFace: null, metroFace: null, metroLabel: null, clockBox: null
    };

    ov.addEventListener('click', function (e) {
        const t = e.target;
        const hit = function (sel) { return t.closest ? t.closest(sel) : null; };
        if (hit('[data-fa-close]')) { closeFirstAidLightbox(); return; }
        const pick = hit('[data-fa-pick]');
        if (pick) { faOpenMode(pick.getAttribute('data-fa-pick')); return; }
        if (hit('[data-fa-hub]')) { faGoHub(); return; }
        if (hit('[data-fa-prev]')) { faGo(faState.step - 1); return; }
        if (hit('[data-fa-next]')) {
            const total = faSteps().length;
            if (faState.step >= total - 1) { faState.step = 0; faRender(); }
            else faGo(faState.step + 1);
            return;
        }
        const dot = hit('[data-fa-dot]');
        if (dot) { faGo(parseInt(dot.getAttribute('data-fa-dot'), 10)); return; }
        if (hit('[data-fa-sound]')) {
            faState.sound = !faState.sound;
            if (faState.sound) faBeep(660, 0.08, 0.25);
            faPaint(); return;
        }
        if (hit('[data-fa-vib]')) {
            faState.vibrate = !faState.vibrate;
            if (faState.vibrate) faBuzz(60);
            faPaint(); return;
        }
        if (hit('[data-fa-hands]')) { faState.handsOnly = !faState.handsOnly; faRender(); return; }
        if (hit('[data-fa-smaller]')) { faState.scale = Math.max(0.85, faState.scale - 0.15); faPaint(); return; }
        if (hit('[data-fa-bigger]')) { faState.scale = Math.min(1.8, faState.scale + 0.15); faPaint(); return; }
        if (hit('[data-fa-metro]') || hit('[data-fa-metroface]')) { toggleMetronome(); return; }
        if (hit('[data-fa-clock]') || hit('[data-fa-clockface]')) { toggleTimer(); return; }
        if (hit('[data-fa-countface]')) { faState.count = (faState.count + 1) % 30; faBuzz(20); faPaint(); return; }
        if (hit('[data-fa-reset]')) {
            faMetroStop(true); faClockStop(true);
            faState.step = 0; faState.count = 0;
            faRender(); return;
        }
    });

    faEls.bpm.addEventListener('change', function () {
        faState.bpm = parseInt(this.value, 10) || 110;
        if (faState.metro) faMetroStart();
        faPaint();
    });

    ov.addEventListener('touchstart', function (e) {
        faTouchX = e.changedTouches[0].clientX;
    }, { passive: true });
    ov.addEventListener('touchend', function (e) {
        if (faTouchX === null) return;
        const dx = e.changedTouches[0].clientX - faTouchX;
        faTouchX = null;
        if (faState.view !== 'steps') return;
        if (Math.abs(dx) > 60) faGo(faState.step + (dx < 0 ? 1 : -1));
    }, { passive: true });

    document.addEventListener('keydown', function (e) {
        if (!faEls || !faEls.ov.classList.contains('on')) return;
        if (e.key === 'Escape') { closeFirstAidLightbox(); return; }
        if (faState.view !== 'steps') return;
        if (e.key === 'ArrowRight') faGo(faState.step + 1);
        else if (e.key === 'ArrowLeft') faGo(faState.step - 1);
    });

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && faEls && faEls.ov.classList.contains('on')) faLock();
    });
}

function faMode() {
    return FA_MODES.find(function (m) { return m.id === faState.mode; }) || FA_MODES[1];
}
function faSteps() { return faMode().steps; }

function faGoHub() {
    faMetroStop(true);
    faClockStop(true);
    faState.view = 'hub';
    faState.count = 0;
    faRender();
}

function faOpenMode(id) {
    if (!FA_MODES.some(function (m) { return m.id === id; })) return;
    faState.mode = id;
    faState.view = 'steps';
    faState.step = 0;
    faState.count = 0;
    faRender();
}

function faGo(i) {
    const steps = faSteps();
    faState.step = Math.max(0, Math.min(steps.length - 1, i));
    faRender();
}

function faRenderHub() {
    faEls.card = null; faEls.dots = null; faEls.pulse = null; faEls.banner = null;
    faEls.count = null; faEls.clockFace = null; faEls.metroFace = null;
    faEls.metroLabel = null; faEls.clockBox = null;
    faEls.nav.style.display = 'none';

    faEls.body.innerHTML =
        '<div class="fa-hub">' +
        '<h2>Έκτακτη ανάγκη</h2>' +
        '<p>Διάλεξε τι έχεις μπροστά σου. Οι αριθμοί πάνω καλούν αμέσως.</p>' +
        FA_MODES.map(function (m) {
            return '<button type="button" class="fa-pick ' + m.id + '" data-fa-pick="' + m.id + '">' +
                '<b>' + m.label + '</b><span>' + m.hint + ' · ' + m.steps.length + ' βήματα</span></button>';
        }).join('') +
        '<p class="fa-hubnote">166 ΕΚΑΒ · 112 ευρωπαϊκός αριθμός · 199 Πυροσβεστική<br>' +
        'Βοηθητικό εργαλείο. Ακολούθησε πάντα τις οδηγίες του ΕΚΑΒ και του αυτόματου απινιδωτή.</p>' +
        '</div>';
    faEls.body.scrollTop = 0;
}

function faRenderSteps() {
    const steps = faSteps();
    const s = steps[faState.step];
    const showMetro = !!s.metro;
    const showClock = !!s.clock || !!s.metro;
    const handsMode = !!(s.breath && faState.handsOnly);

    let points = s.points.slice();
    if (handsMode) {
        points = [
            'Λειτουργία «Μόνο συμπιέσεις» είναι ενεργή.',
            'Μην σταματήσεις για εμφυσήσεις.',
            'Συνέχισε ασταμάτητα 100–120 ανά λεπτό μέχρι το ΕΚΑΒ.'
        ];
    }

    faEls.nav.style.display = 'flex';
    faEls.body.innerHTML =
        '<div class="fa-crumbs">' +
        '<button type="button" class="fa-back" data-fa-hub>‹ Αρχή</button>' +
        '<span class="fa-modename">' + faMode().label + '</span>' +
        '</div>' +
        '<div class="fa-dots">' + steps.map(function (_, i) {
            const cls = i === faState.step ? 'on' : (i < faState.step ? 'done' : '');
            return '<button type="button" class="fa-dot ' + cls + '" data-fa-dot="' + i + '" aria-label="Βήμα ' + (i + 1) + '"></button>';
        }).join('') + '</div>' +
        '<div class="fa-card' + (s.danger ? ' danger' : '') + '" data-fa-card>' +
        '<span class="fa-tag">' + s.tag + ' · ' + (faState.step + 1) + '/' + steps.length + '</span>' +
        '<h2 class="fa-title">' + (handsMode ? 'Μόνο συμπιέσεις' : s.title) + '</h2>' +
        '<p class="fa-lead">' + (handsMode ? 'Συνεχής συμπίεση χωρίς διακοπή.' : s.lead) + '</p>' +
        faArt(handsMode ? 'hands' : s.art) +
        '<ul class="fa-list">' + points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>' +
        ((showMetro || showClock)
            ? '<div class="fa-live">' +
                (showMetro
                    ? '<button type="button" class="fa-metro" data-fa-metroface>' +
                        '<span class="fa-pulse" data-fa-pulse></span>' +
                        '<span data-fa-metro-label>ΕΝΑΡΞΗ ΡΥΘΜΟΥ</span>' +
                        '<small>' + faState.bpm + ' / λεπτό</small></button>' +
                      '<div class="fa-count" data-fa-countface role="button" tabindex="0">' +
                        '<b data-fa-count>0</b><small>συμπιέσεις / 30</small></div>'
                    : '') +
                (showClock
                    ? '<div class="fa-clock" data-fa-clockface role="button" tabindex="0">' +
                        '<b data-fa-clockval>2:00</b><small>εναλλαγή διασώστη</small></div>'
                    : '') +
              '</div>'
            : '') +
        '<div class="fa-banner" data-fa-banner></div>' +
        '</div>' +
        '<p class="fa-note">Βοηθητικό εργαλείο πρώτων βοηθειών. Ακολούθησε τις οδηγίες του ΕΚΑΒ / 112 και του απινιδωτή.</p>';

    faEls.card = faEls.body.querySelector('[data-fa-card]');
    faEls.pulse = faEls.body.querySelector('[data-fa-pulse]');
    faEls.banner = faEls.body.querySelector('[data-fa-banner]');
    faEls.count = faEls.body.querySelector('[data-fa-count]');
    faEls.clockFace = faEls.body.querySelector('[data-fa-clockval]');
    faEls.metroFace = faEls.body.querySelector('[data-fa-metroface]');
    faEls.metroLabel = faEls.body.querySelector('[data-fa-metro-label]');
    faEls.clockBox = faEls.body.querySelector('[data-fa-clockface]');

    faEls.prev.disabled = faState.step === 0;
    faEls.next.textContent = faState.step === steps.length - 1 ? 'ΑΠΟ ΤΗΝ ΑΡΧΗ' : 'ΕΠΟΜΕΝΟ';

    faEls.body.scrollTop = 0;
    if (showMetro && !faState.metro) faMetroStart();
    if (!showMetro && faState.metro) faMetroStop(true);
}

function faRender() {
    faBuild();
    if (faState.view === 'hub') faRenderHub();
    else faRenderSteps();
    faPaint();
}

function faPaint() {
    if (!faEls) return;
    faEls.ov.style.setProperty('--fa-scale', faState.scale);
    faEls.sound.textContent = faState.sound ? 'Ηχος: ON' : 'Ηχος: OFF';
    faEls.sound.classList.toggle('on', faState.sound);
    faEls.vib.textContent = faState.vibrate ? 'Δονηση: ON' : 'Δονηση: OFF';
    faEls.vib.classList.toggle('on', faState.vibrate);
    faEls.hands.textContent = faState.handsOnly ? 'Μονο συμπιεσεις' : '30:2';
    faEls.hands.classList.toggle('warn', faState.handsOnly);
    faEls.bpm.value = String(faState.bpm);
    faEls.metro.textContent = faState.metro ? 'Ρυθμος: STOP' : 'Ρυθμος: START';
    faEls.metro.classList.toggle('hot', faState.metro);
    faEls.clock.textContent = faState.timerOn ? 'Χρονομετρο: STOP' : 'Χρονομετρο 2′';
    faEls.clock.classList.toggle('on', faState.timerOn);
    if (faEls.count) faEls.count.textContent = String(faState.count);
    if (faEls.metroFace) faEls.metroFace.classList.toggle('on', faState.metro);
    if (faEls.metroLabel) faEls.metroLabel.textContent = faState.metro ? 'ΣΕ ΡΥΘΜΟ — ΠΑΤΑ ΓΙΑ STOP' : 'ΕΝΑΡΞΗ ΡΥΘΜΟΥ';
    if (faEls.clockFace) {
        const m = Math.floor(faState.timerLeft / 60);
        const sec = faState.timerLeft % 60;
        faEls.clockFace.textContent = m + ':' + String(sec).padStart(2, '0');
    }
    if (faEls.clockBox) faEls.clockBox.classList.toggle('on', faState.timerOn);
}

// ------------------------------------------------------------
// PUBLIC API — συμβατό με το υπάρχον index.html
// ------------------------------------------------------------
function openFirstAidLightbox() {
    faBuild();
    const legacy = document.getElementById('firstAidLightbox');
    if (legacy) legacy.style.display = 'none';
    faEls.ov.classList.add('on');
    faState.view = 'hub';
    faState.step = 0;
    faState.count = 0;
    faRender();
    faSyncLock();
    faLock();
}

function closeFirstAidLightbox() {
    if (!faEls || !faEls.ov.classList.contains('on')) return;
    faEls.ov.classList.remove('on');
    faMetroStop(true);
    faClockStop(true);
    faUnlock();
    faSyncLock();
}

function switchCard(card) {
    const id = (card === 'aed' || card === 'scene' || card === 'cpr') ? card : 'cpr';
    faBuild();
    faOpenMode(id);
    if (!faEls.ov.classList.contains('on')) {
        faEls.ov.classList.add('on');
        faSyncLock();
        faLock();
    }
}

function toggleMetronome() {
    if (faState.metro) faMetroStop();
    else { faCtx(); faMetroStart(); }
}

function toggleTimer() {
    if (faState.timerOn) faClockStop();
    else faClockStart();
}

window.openFirstAidLightbox = openFirstAidLightbox;
window.closeFirstAidLightbox = closeFirstAidLightbox;
window.switchCard = switchCard;
window.toggleMetronome = toggleMetronome;
window.toggleTimer = toggleTimer;