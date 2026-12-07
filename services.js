// ============================================================
// services.js — Ευρετήριο Υπηρεσιών ΕΛ.ΑΣ. (v1)
// 129 υπηρεσίες με διεύθυνση, ΤΚ, πόλη και επίσημο σύνδεσμο.
// Πηγή: επίσημη πύλη astynomia.gr (κατάλογος αναφοράς 2026.11).
// Αυτόνομο: δεν πειράζει κανένα υπάρχον αρχείο.
// ============================================================

(function () {
    'use strict';

    // ------------------------------------------------------------
    // ΕΠΙΣΗΜΟΙ ΣΥΝΔΕΣΜΟΙ
    // ------------------------------------------------------------
    const URLS = [
        'https://www.astynomia.gr/epikoinonia/g-a-d-attikis/geniki-astynomiki-diefthynsi-attikis/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-achaias/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-trikalon/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-imathias/',
        'https://www.astynomia.gr/epikoinonia/g-a-d-thessalonikis/diefthynsi-trochaias-kai-tmimata-trochaias-thessalonikis/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-thessalonikis/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-arkadias/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-voiotias/',
        'https://www.astynomia.gr/anazitisi-ypiresion/nomos-fokidas/',
        ''
    ];

    const NOMOS_URLS = {
        'Αττικής': 'nomos-attikis', 'Θεσσαλονίκης': 'nomos-thessalonikis',
        'Αιτωλοακαρνανίας': 'nomos-aitoloakarnanias', 'Αργολίδας': 'nomos-argolidas',
        'Αρκαδίας': 'nomos-arkadias', 'Άρτας': 'nomos-artas', 'Αχαΐας': 'nomos-achaias',
        'Βοιωτίας': 'nomos-voiotias', 'Γρεβενών': 'nomos-grevenon', 'Δράμας': 'nomos-dramas',
        'Δωδεκανήσου': 'nomos-dodekanisou', 'Έβρου': 'nomos-evrou-alexandroupoli',
        'Ευβοίας': 'nomos-evvoias', 'Ευρυτανίας': 'nomos-evrytanias', 'Ζακύνθου': 'nomos-zakynthou',
        'Ηλείας': 'nomos-ileias', 'Ημαθίας': 'nomos-imathias', 'Ηρακλείου': 'nomos-irakleiou',
        'Θεσπρωτίας': 'nomos-thesprotias', 'Ιωαννίνων': 'nomos-ioanninon', 'Καβάλας': 'nomos-kavalas',
        'Καρδίτσας': 'nomos-karditsas', 'Καστοριάς': 'nomos-kastorias', 'Κέρκυρας': 'nomos-kerkyras',
        'Κεφαλληνίας': 'nomos-kefallinias', 'Κιλκίς': 'nomos-kilkis', 'Κοζάνης': 'nomos-kozanis',
        'Κορινθίας': 'nomos-korinthias', 'Κυκλάδων': 'nomos-kykladon', 'Λακωνίας': 'nomos-lakonias',
        'Λάρισας': 'nomos-larisas', 'Λασιθίου': 'nomos-lasithiou', 'Λέσβου': 'nomos-lesvou',
        'Λευκάδας': 'nomos-lefkadas', 'Μαγνησίας': 'nomos-magnisias', 'Μεσσηνίας': 'nomos-messinias',
        'Ξάνθης': 'nomos-xanthis', 'Πέλλας': 'nomos-pellas', 'Πιερίας': 'nomos-pierias',
        'Πρέβεζας': 'nomos-prevezas', 'Ρεθύμνου': 'nomos-rethymnou', 'Ροδόπης': 'nomos-rodopis',
        'Σάμου': 'nomos-samou', 'Σερρών': 'nomos-serron', 'Τρικάλων': 'nomos-trikalon',
        'Φθιώτιδας': 'nomos-fthiotidas', 'Φλώρινας': 'nomos-florinas', 'Φωκίδας': 'nomos-fokidas',
        'Χαλκιδικής': 'nomos-chalkidikis', 'Χανίων': 'nomos-chanion', 'Χίου': 'nomos-chiou'
    };

    // Τα δύο πρώτα ψηφία του κωδικού ΟΤΑ αντιστοιχούν σε νομό.
    const OTA_PREFIX = {
        '01': 'Αιτωλοακαρνανίας', '03': 'Βοιωτίας', '04': 'Ευβοίας', '05': 'Ευρυτανίας',
        '07': 'Φθιώτιδας', '08': 'Φωκίδας', '11': 'Αργολίδας', '12': 'Αρκαδίας',
        '13': 'Αχαΐας', '14': 'Ηλείας', '15': 'Κορινθίας', '16': 'Λακωνίας', '17': 'Μεσσηνίας',
        '21': 'Ζακύνθου', '22': 'Κέρκυρας', '23': 'Κεφαλληνίας', '24': 'Λευκάδας',
        '31': 'Άρτας', '32': 'Θεσπρωτίας', '33': 'Ιωαννίνων', '34': 'Πρέβεζας',
        '41': 'Καρδίτσας', '42': 'Λάρισας', '43': 'Μαγνησίας', '44': 'Τρικάλων',
        '51': 'Γρεβενών', '52': 'Δράμας', '53': 'Ημαθίας', '54': 'Θεσσαλονίκης',
        '55': 'Καβάλας', '56': 'Καστοριάς', '57': 'Κιλκίς', '58': 'Κοζάνης',
        '59': 'Πέλλας', '61': 'Πιερίας', '62': 'Σερρών', '63': 'Φλώρινας', '64': 'Χαλκιδικής',
        '71': 'Έβρου', '72': 'Ξάνθης', '73': 'Ροδόπης',
        '81': 'Δωδεκανήσου', '82': 'Κυκλάδων', '83': 'Λέσβου', '84': 'Σάμου', '85': 'Χίου',
        '91': 'Ηρακλείου', '92': 'Λασιθίου', '93': 'Ρεθύμνου', '94': 'Χανίων',
        '95': 'Αττικής', '96': 'Αττικής', '97': 'Αττικής', '98': 'Αττικής'
    };

    // ------------------------------------------------------------
    // ΥΠΗΡΕΣΙΕΣ — region|nomos|cat|name|addr|tk|city|urlIdx
    // ------------------------------------------------------------
    const RAW = [
        'Αττική|Αττικής|Τροχαία|Α΄ Τμήμα Τροχαίας Αυτοκινητοδρόμων Π.Α.Θ.Ε. Αττικής|Βόρειος παράδρομος Ν.Ε.Ο.Α.Κ. – Βλυχάδα|191 00|Μέγαρα|0',
        'Αττική|Αττικής|Τροχαία|Διεύθυνση Τροχαίας Αττικής|Θ. Δηληγιάννη 24–26|104 38|Αθήνα|0',
        'Δυτική Ελλάδα|Αχαΐας|Αστυνομικό Τμήμα|Α΄ Αστυνομικό Τμήμα Πατρών|Πανεπιστημίου 138|261 10|Πάτρα|1',
        'Δυτική Ελλάδα|Αχαΐας|Αστυνομικό Τμήμα|Γ΄ Αστυνομικό Τμήμα Πατρών|Φιλ. Ολυμπιάδος & Νικοπόλεως|261 10|Πάτρα|1',
        'Δυτική Ελλάδα|Αχαΐας|Τροχαία|Τμήμα Τροχαίας Πατρών|Πανεπιστημίου 138|264 43|Πάτρα|1',
        'Θεσσαλία|Τρικάλων|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Μετεώρων|Πίνδου & Ιωαννίνων|422 00|Καλαμπάκα|2',
        'Θεσσαλία|Τρικάλων|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Πύλης|25ης Μαρτίου 3 & Ανθέων|420 32|Πύλη|2',
        'Θεσσαλία|Τρικάλων|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Φαρκαδόνας|25ης Μαρτίου 26|420 31|Φαρκαδόνα|2',
        'Κεντρική Μακεδονία|Ημαθίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αλεξάνδρειας|Δ. Βετσόπουλου 89|593 00|Αλεξάνδρεια|3',
        'Κεντρική Μακεδονία|Ημαθίας|Αστυνομικός Σταθμός|Αστυνομικός Σταθμός Πλατέος Ημαθίας||590 32|Πλατύ|3',
        'Κεντρική Μακεδονία|Ημαθίας|Τροχαία|Τμήμα Τροχαίας Βέροιας|Σ. Πέτρουλα 1|591 00|Βέροια|3',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Βόλβης|Παύλου Μελά 2|570 21|Ασπροβάλτα|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Δέλτα|Πατριάρχου Γρηγορίου Ε΄ 1Β|574 00|Σίνδος|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Θέρμης|Πλατεία Παραμάνα 42|570 01|Θέρμη|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Θερμαϊκού|25ης Μαρτίου 9|570 19|Νέοι Επιβάτες|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Καλλινδοίων||570 12|Ζαγκλιβέρι|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Λαγκαδά|Λουτρών 14|572 00|Λαγκαδάς|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Χαλκηδόνος|Αγίου Αθανασίου 33|571 00|Κουφάλια|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ωραιοκάστρου|Λεωφόρος Θεσσαλονίκης & Ευτυχίας 2|570 13|Ωραιόκαστρο|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικός Σταθμός|Αστυνομικός Σταθμός Σοχού||570 02|Σοχός|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικός Σταθμός|Αστυνομικός Σταθμός Χαλάστρας|Πλατεία Ελευθερίας 1|573 00|Χαλάστρα|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Διεύθυνση Τροχαίας Θεσσαλονίκης|Μαργαροπούλου 26|546 29|Θεσσαλονίκη|5',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Τμήμα Τροχαίας Ασπροβάλτας||570 21|Ασπροβάλτα|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Τμήμα Τροχαίας Αυτοκινητοδρόμων Π.Α.Θ.Ε. Θεσσαλονίκης|Σταθμός Διοδίων Νέων Μαλγάρων|573 00|Μάλγαρα|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Τμήμα Τροχαίας Θέρμης|Εντός κτιρίου Δ.Α.Κ.Α.Θ.|551 03|Θεσσαλονίκη|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Τμήμα Τροχαίας Λητής|13ο χλμ. Ε.Ο. Θεσσαλονίκης–Σερρών|545 00|Λητή|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Τμήμα Τροχαίας Χαλκηδόνος|Κατσαντώνη 10|570 07|Χαλκηδόνα|4',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Τροχαία|Υποδιεύθυνση Τροχαίας Θεσσαλονίκης|Μαργαροπούλου 26|546 29|Θεσσαλονίκη|5',
        'Πελοπόννησος|Αρκαδίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Βόρειας Κυνουρίας||220 01|Παράλιο Άστρος|6',
        'Πελοπόννησος|Αρκαδίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Γορτυνίας||220 07|Δημητσάνα|6',
        'Πελοπόννησος|Αρκαδίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Μεγαλόπολης|Σταθοπούλου 37|222 00|Μεγαλόπολη|6',
        'Πελοπόννησος|Αρκαδίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Νότιας Κυνουρίας||223 00|Λεωνίδιο|6',
        'Στερεά Ελλάδα|Βοιωτίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αλιάρτου|Λεωφόρος Αθηνών (χωρίς αριθμό)|320 01|Αλίαρτος|7',
        'Στερεά Ελλάδα|Βοιωτίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Θηβών|Διρκαίου|322 00|Θήβα|7',
        'Στερεά Ελλάδα|Βοιωτίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Τανάγρας|Δεδάκη 27|320 09|Σχηματάρι|7',
        'Στερεά Ελλάδα|Βοιωτίας|Αστυνομικός Σταθμός|Τοπικός Αστυνόμος Σκουρτών||320 09|Πύλη Βοιωτίας|7',
        'Στερεά Ελλάδα|Βοιωτίας|Τροχαία|Τμήμα Τροχαίας Αυτοκινητοδρόμων Βοιωτίας Π.Α.Θ.Ε.|90ή χ/θ Π.Α.Θ.Ε. – Α.Κ. Θηβών|322 00|Θήβα|7',
        'Στερεά Ελλάδα|Φωκίδας|Αστυνομικός Σταθμός|Αστυνομικός Σταθμός Γραβιάς||330 57|Γραβιά|8',
        'Στερεά Ελλάδα|Φωκίδας|Τροχαία|Τμήμα Τροχαίας Ιτέας|Νικ. Ευθυμίου 3|332 00|Ιτέα|8',
        'Αττική|Αττικής|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αγίου Παντελεήμονα|Μ. Βόδα 85|104 40|Αθήνα|9',
        'Αττική|Αττικής|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ακροπόλεως|Λ. Συγγρού 83|117 45|Αθήνα|9',
        'Αττική|Αττικής|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αμπελοκήπων|Σεβαστουπόλεως 14|115 26|Αθήνα|9',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αμπελοκήπων-Μενεμένης|Θερίσου 36|561 23|Αμπελόκηποι|9',
        'Κεντρική Μακεδονία|Θεσσαλονίκης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Λευκού Πύργου|Νότια Πύλη Δ.Ε.Θ. HELEXPO|546 21|Θεσσαλονίκη|9',
        'Θεσσαλία|Τρικάλων|Τροχαία|Τμήμα Τροχαίας Τρικάλων|Γιαννιτσών και Φαρμάκη|421 32|Τρίκαλα|9',
        'Θεσσαλία|Τρικάλων|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Τρικάλων|Γιαννιτσών και Φαρμάκη|421 00|Τρίκαλα|9',
        'Κεντρική Μακεδονία|Ημαθίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Βέροιας|Σ. Πέτρουλα 1|591 00|Βέροια|9',
        'Πελοπόννησος|Αρκαδίας|Τροχαία|Τμήμα Τροχαίας Τρίπολης|Αλ. Σούτσου 29 και Γ. Σαχτούρη 20|221 00|Τρίπολη|9',
        'Πελοπόννησος|Αρκαδίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Τρίπολης|Αλ. Σούτσου 29 και Γ. Σαχτούρη 20|221 00|Τρίπολη|9',
        'Στερεά Ελλάδα|Βοιωτίας|Τροχαία|Τμήμα Τροχαίας Λιβαδειάς|Φίλωνος 51|321 31|Λιβαδειά|9',
        'Στερεά Ελλάδα|Βοιωτίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Λιβαδειάς|Φίλωνος 51|321 31|Λιβαδειά|9',
        'Στερεά Ελλάδα|Φωκίδας|Τροχαία|Τμήμα Τροχαίας Άμφισσας - Δελφών|Λ. Σαλόνων & Κων/νου Καραμανλή|331 00|Άμφισσα|9',
        'Στερεά Ελλάδα|Φωκίδας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Άμφισσας - Δελφών|Λ. Σαλόνων & Κων/νου Καραμανλή|331 00|Άμφισσα|9',
        'Δυτική Ελλάδα|Αιτωλοακαρνανίας|Τροχαία|Τμήμα Τροχαίας Μεσολογγίου|Αρχιεπισκόπου Δαμασκηνού 11|302 00|Μεσολόγγι|9',
        'Δυτική Ελλάδα|Αιτωλοακαρνανίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Μεσολογγίου|Αρχιεπισκόπου Δαμασκηνού 11|302 00|Μεσολόγγι|9',
        'Πελοπόννησος|Αργολίδας|Υποδιεύθυνση|Υποδιεύθυνση Αστυνομίας Άργους - Μυκηνών|Αγ. Αρτεμίου 4|212 31|Άργος|9',
        'Ήπειρος|Άρτας|Τροχαία|Τμήμα Τροχαίας Άρτας|Αγίου Αρτεμίου & Ειρήνης|471 00|Άρτα|9',
        'Ήπειρος|Άρτας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Άρτας|Αγίου Αρτεμίου & Ειρήνης|471 00|Άρτα|9',
        'Δυτική Μακεδονία|Γρεβενών|Τροχαία|Τμήμα Τροχαίας Γρεβενών|Μ. Αλεξάνδρου 83|511 00|Γρεβενά|9',
        'Δυτική Μακεδονία|Γρεβενών|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Γρεβενών|Μ. Αλεξάνδρου 83|511 00|Γρεβενά|9',
        'Ανατολική Μακεδονία & Θράκη|Δράμας|Τροχαία|Τμήμα Τροχαίας Δράμας|Χρυσοβέργη 2|661 33|Δράμα|9',
        'Ανατολική Μακεδονία & Θράκη|Δράμας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Δράμας|Χρυσοβέργη 2|661 33|Δράμα|9',
        'Νότιο Αιγαίο|Δωδεκανήσου|Τροχαία|Τμήμα Τροχαίας Ρόδου|Πλ. Ελευθερίας 1|851 00|Ρόδος|9',
        'Νότιο Αιγαίο|Δωδεκανήσου|Τροχαία|Τμήμα Τροχαίας Κω|||Κως|9',
        'Ανατολική Μακεδονία & Θράκη|Έβρου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αλεξανδρούπολης|Καραϊσκάκη 6|681 00|Αλεξανδρούπολη|9',
        'Ανατολική Μακεδονία & Θράκη|Έβρου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ορεστιάδας|Βασ. Κων/νου 4|682 00|Ορεστιάδα|9',
        'Στερεά Ελλάδα|Ευβοίας|Τροχαία|Τμήμα Τροχαίας Χαλκίδας|Αρεθούσης 153|341 00|Χαλκίδα|9',
        'Στερεά Ελλάδα|Ευβοίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Χαλκίδας|Αρεθούσης 153|341 00|Χαλκίδα|9',
        'Στερεά Ελλάδα|Ευρυτανίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Καρπενησίου|Εθνικής Αντιστάσεως 9|361 00|Καρπενήσι|9',
        'Ιόνια Νησιά|Ζακύνθου|Τροχαία|Τμήμα Τροχαίας Ζακύνθου|Λομβάρδου 62|291 00|Ζάκυνθος|9',
        'Ιόνια Νησιά|Ζακύνθου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ζακύνθου|Λομβάρδου 62|291 00|Ζάκυνθος|9',
        'Δυτική Ελλάδα|Ηλείας|Τροχαία|Τμήμα Τροχαίας Πύργου|Διονύσου 1|271 00|Πύργος|9',
        'Δυτική Ελλάδα|Ηλείας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Πύργου|Διονύσου 1|271 00|Πύργος|9',
        'Κρήτη|Ηρακλείου|Αστυνομικό Τμήμα|Α΄ Αστυνομικό Τμήμα Ηρακλείου|Αγ. Αρτεμίου 1, Ν. Αλικαρνασσός|716 01|Ηράκλειο|9',
        'Ήπειρος|Θεσπρωτίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ηγουμενίτσας|Αγ. Αποστόλων 5|461 00|Ηγουμενίτσα|9',
        'Ήπειρος|Ιωαννίνων|Τροχαία|Τμήμα Τροχαίας Ιωαννίνων|28ης Οκτωβρίου 11|454 44|Ιωάννινα|9',
        'Ήπειρος|Ιωαννίνων|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ιωαννίνων|28ης Οκτωβρίου 11|454 44|Ιωάννινα|9',
        'Ανατολική Μακεδονία & Θράκη|Καβάλας|Τροχαία|Τμήμα Τροχαίας Καβάλας|Ομονοίας 119|651 10|Καβάλα|9',
        'Ανατολική Μακεδονία & Θράκη|Καβάλας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Καβάλας|Ομονοίας 119|651 10|Καβάλα|9',
        'Θεσσαλία|Καρδίτσας|Τροχαία|Τμήμα Τροχαίας Καρδίτσας|2ο χλμ. Περ. Οδού Καρδίτσας - Τρικάλων|431 00|Καρδίτσα|9',
        'Θεσσαλία|Καρδίτσας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Καρδίτσας|2ο χλμ. Περ. Οδού Καρδίτσας - Τρικάλων|431 00|Καρδίτσα|9',
        'Δυτική Μακεδονία|Καστοριάς|Τροχαία|Τμήμα Τροχαίας Καστοριάς|Πάροδος Γράμμου (Ο.Τ.237)|521 00|Καστοριά|9',
        'Δυτική Μακεδονία|Καστοριάς|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Καστοριάς|Πάροδος Γράμμου (Ο.Τ.237)|521 00|Καστοριά|9',
        'Ιόνια Νησιά|Κέρκυρας|Τροχαία|Τμήμα Τροχαίας Κέρκυρας|Ι. Ανδρεάδη 01|491 00|Κέρκυρα|9',
        'Ιόνια Νησιά|Κέρκυρας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Κέρκυρας|Ι. Ανδρεάδη 01|491 32|Κέρκυρα|9',
        'Ιόνια Νησιά|Κεφαλληνίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αργοστολίου|Βιομηχανική Περιοχή Αργοστολίου|281 00|Αργοστόλι|9',
        'Κεντρική Μακεδονία|Κιλκίς|Τροχαία|Τμήμα Τροχαίας Κιλκίς|Ανθ/μου Γεωργίου Καμπούρογλου 3|611 00|Κιλκίς|9',
        'Κεντρική Μακεδονία|Κιλκίς|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Κιλκίς|Ανθ/μου Γεωργίου Καμπούρογλου 3|611 00|Κιλκίς|9',
        'Δυτική Μακεδονία|Κοζάνης|Τροχαία|Τμήμα Τροχαίας Κοζάνης|Λ. Ανδρέα Παπανδρέου|501 00|Κοζάνη|9',
        'Δυτική Μακεδονία|Κοζάνης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Κοζάνης|Λ. Ανδρέα Παπανδρέου|501 32|Κοζάνη|9',
        'Πελοπόννησος|Κορινθίας|Τροχαία|Τμήμα Τροχαίας Κορίνθου|Ερμού 51|201 00|Κόρινθος|9',
        'Πελοπόννησος|Κορινθίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Κορίνθου|Ερμού 51|201 00|Κόρινθος|9',
        'Νότιο Αιγαίο|Κυκλάδων|Υποδιεύθυνση|Υποδιεύθυνση Αστυνομίας Μυκόνου|Σπιτάλια Παλιός Λιμένας|846 00|Μύκονος|9',
        'Πελοπόννησος|Λακωνίας|Τροχαία|Τμήμα Τροχαίας Σπάρτης|Επισκόπου & Βρεσθένης 18|231 00|Σπάρτη|9',
        'Πελοπόννησος|Λακωνίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Σπάρτης|Επισκόπου & Βρεσθένης 18|231 00|Σπάρτη|9',
        'Θεσσαλία|Λάρισας|Τροχαία|Τμήμα Τροχαίας Λάρισας|Γ. Παπανδρέου 14 & Μουσών|413 34|Λάρισα|9',
        'Θεσσαλία|Λάρισας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Λάρισας|Γ. Παπανδρέου 14 & Μουσών|413 34|Λάρισα|9',
        'Κρήτη|Λασιθίου|Τροχαία|Τμήμα Τροχαίας Αγίου Νικολάου|Ερ. Σταυρού 47|721 00|Άγιος Νικόλαος|9',
        'Κρήτη|Λασιθίου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Αγίου Νικολάου|Ερ. Σταυρού 47|721 00|Άγιος Νικόλαος|9',
        'Βόρειο Αιγαίο|Λέσβου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Μυτιλήνης|Στρ. Μυριβίλλη & Μ. Κουντουρά 2|811 00|Μυτιλήνη|9',
        'Ιόνια Νησιά|Λευκάδας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Λευκάδας|Ηρ. Πολυτεχνείου 30|311 00|Λευκάδα|9',
        'Θεσσαλία|Μαγνησίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Βόλου|Ελ. Βενιζέλου και Πατούχα|384 46|Βόλος|9',
        'Πελοπόννησος|Μεσσηνίας|Τροχαία|Τμήμα Τροχαίας Καλαμάτας|Ηρ. Πολυτεχνείου (Νέα Είσοδος)|241 00|Καλαμάτα|9',
        'Πελοπόννησος|Μεσσηνίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Καλαμάτας|Ηρώων Πολυτεχνείου - Ν. Είσοδος|241 00|Καλαμάτα|9',
        'Ανατολική Μακεδονία & Θράκη|Ξάνθης|Τροχαία|Τμήμα Τροχαίας Ξάνθης|Νέστου 2Α|671 00|Ξάνθη|9',
        'Ανατολική Μακεδονία & Θράκη|Ξάνθης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ξάνθης|Νέστου 2Α|671 00|Ξάνθη|9',
        'Κεντρική Μακεδονία|Πέλλας|Τροχαία|Τμήμα Τροχαίας Έδεσσας|Ηρώων Πολυτεχνείου 13|582 00|Έδεσσα|9',
        'Κεντρική Μακεδονία|Πέλλας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Έδεσσας|Ηρώων Πολυτεχνείου 13|582 00|Έδεσσα|9',
        'Κεντρική Μακεδονία|Πιερίας|Τροχαία|Τμήμα Τροχαίας Κατερίνης|1ο χιλ. Παλαιάς Ε.Ο. Κατερίνης-Θεσσαλονίκης|601 00|Κατερίνη|9',
        'Κεντρική Μακεδονία|Πιερίας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Κατερίνης|1ο χιλ. Παλαιάς Ε.Ο. Κατερίνης-Θεσσαλονίκης|601 00|Κατερίνη|9',
        'Ήπειρος|Πρέβεζας|Τροχαία|Τμήμα Τροχαίας Πρέβεζας|Λ. Ιωαννίνων 200|481 00|Πρέβεζα|9',
        'Ήπειρος|Πρέβεζας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Πρέβεζας|Λ. Ιωαννίνων 200|481 00|Πρέβεζα|9',
        'Κρήτη|Ρεθύμνου|Τροχαία|Τμήμα Τροχαίας Ρεθύμνου|Πλ. Ηρώων Πολυτεχνείου 26|741 00|Ρέθυμνο|9',
        'Κρήτη|Ρεθύμνου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Ρεθύμνου|Πλ. Ηρώων Πολυτεχνείου 26|741 00|Ρέθυμνο|9',
        'Ανατολική Μακεδονία & Θράκη|Ροδόπης|Τροχαία|Τμήμα Τροχαίας Κομοτηνής|Λ. Δημοκρατίας 3|691 00|Κομοτηνή|9',
        'Ανατολική Μακεδονία & Θράκη|Ροδόπης|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Κομοτηνής|Λ. Δημοκρατίας 3|691 00|Κομοτηνή|9',
        'Βόρειο Αιγαίο|Σάμου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Σάμου|Πρεσ. Δημητρίου Νικολαρεϊζη 3|831 00|Σάμος|9',
        'Κεντρική Μακεδονία|Σερρών|Τροχαία|Τμήμα Τροχαίας Σερρών|Κερασούντος 3|621 23|Σέρρες|9',
        'Κεντρική Μακεδονία|Σερρών|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Σερρών|Κερασούντος 3|621 23|Σέρρες|9',
        'Στερεά Ελλάδα|Φθιώτιδας|Τροχαία|Τμήμα Τροχαίας Λαμίας|Λ. Αθηνών 188|351 00|Λαμία|9',
        'Στερεά Ελλάδα|Φθιώτιδας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Λαμίας|Λ. Αθηνών 188|351 00|Λαμία|9',
        'Δυτική Μακεδονία|Φλώρινας|Τροχαία|Τμήμα Τροχαίας Φλώρινας|Ιωάννου Τρύπη 1|531 00|Φλώρινα|9',
        'Δυτική Μακεδονία|Φλώρινας|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Φλώρινας|Ιωάννου Τρύπη 1|531 00|Φλώρινα|9',
        'Κεντρική Μακεδονία|Χαλκιδικής|Τροχαία|Τμήμα Τροχαίας Πολύγυρου|Χαρ. Τρικούπη 41|631 00|Πολύγυρος|9',
        'Κεντρική Μακεδονία|Χαλκιδικής|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Πολυγύρου|Χαρ. Τρικούπη 41|631 00|Πολύγυρος|9',
        'Κρήτη|Χανίων|Τροχαία|Τμήμα Τροχαίας Χανίων|Λ. Ηρακλείου 23|731 34|Χανιά|9',
        'Κρήτη|Χανίων|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Χανίων|Λ. Ηρακλείου 23|731 00|Χανιά|9',
        'Βόρειο Αιγαίο|Χίου|Τροχαία|Τμήμα Τροχαίας Χίου|Πολεμίδη 1|821 32|Χίος|9',
        'Βόρειο Αιγαίο|Χίου|Αστυνομικό Τμήμα|Αστυνομικό Τμήμα Χίου|Πολεμίδη 1|821 32|Χίος|9'
    ];

    const SERVICES = RAW.map(function (line, i) {
        const p = line.split('|');
        const idx = parseInt(p[7], 10);
        let url = URLS[idx] || '';
        if (!url && NOMOS_URLS[p[1]]) {
            url = 'https://www.astynomia.gr/anazitisi-ypiresion/' + NOMOS_URLS[p[1]] + '/';
        }
        return {
            id: i + 1, region: p[0], nomos: p[1], cat: p[2],
            name: p[3], addr: p[4] || '', tk: p[5] || '', city: p[6] || '', url: url
        };
    });

    const CAT_TONE = {
        'Τροχαία': 'tro',
        'Αστυνομικό Τμήμα': 'at',
        'Αστυνομικός Σταθμός': 'as',
        'Υποδιεύθυνση': 'yp'
    };

    const FAV_KEY = 'kok_service_favs';
    let favs = {};
    try { favs = JSON.parse(localStorage.getItem(FAV_KEY)) || {}; } catch (e) { favs = {}; }

    let st = {
        q: '', region: 'all', nomos: 'all', cat: 'all',
        onlyFav: false, onlyAddr: false, sort: 'name', group: false, scale: 1
    };
    let els = null;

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
    function uniq(arr) { return Array.from(new Set(arr)).sort(function (a, b) { return a.localeCompare(b, 'el'); }); }

    const REGIONS = uniq(SERVICES.map(function (s) { return s.region; }));
    const NOMOI = uniq(SERVICES.map(function (s) { return s.nomos; }));
    const CATS = uniq(SERVICES.map(function (s) { return s.cat; }));

    function otaNomos() {
        let code = null;
        try {
            if (typeof selectedOta !== 'undefined' && selectedOta && selectedOta.code) code = String(selectedOta.code);
        } catch (e) {}
        if (!code) {
            try {
                const raw = localStorage.getItem('kok_selected_ota');
                if (raw) { const o = JSON.parse(raw); if (o && o.code) code = String(o.code); }
            } catch (e) {}
        }
        if (!code) return null;
        return OTA_PREFIX[code.slice(0, 2)] || null;
    }

    function filtered() {
        const q = norm(st.q.trim());
        let out = SERVICES.filter(function (s) {
            if (st.region !== 'all' && s.region !== st.region) return false;
            if (st.nomos !== 'all' && s.nomos !== st.nomos) return false;
            if (st.cat !== 'all' && s.cat !== st.cat) return false;
            if (st.onlyFav && !favs[s.id]) return false;
            if (st.onlyAddr && !s.addr) return false;
            if (!q) return true;
            return norm(s.name + ' ' + s.city + ' ' + s.nomos + ' ' + s.region + ' ' + s.addr + ' ' + s.tk + ' ' + s.cat).indexOf(q) >= 0;
        });
        out.sort(function (a, b) {
            if (st.sort === 'city') return a.city.localeCompare(b.city, 'el') || a.name.localeCompare(b.name, 'el');
            if (st.sort === 'nomos') return a.nomos.localeCompare(b.nomos, 'el') || a.name.localeCompare(b.name, 'el');
            if (st.sort === 'cat') return a.cat.localeCompare(b.cat, 'el') || a.name.localeCompare(b.name, 'el');
            if (st.sort === 'fav') return (favs[b.id] ? 1 : 0) - (favs[a.id] ? 1 : 0) || a.name.localeCompare(b.name, 'el');
            return a.name.localeCompare(b.name, 'el');
        });
        return out;
    }

    function fullAddress(s) {
        return [s.name, s.addr, (s.tk ? s.tk + ' ' : '') + s.city].filter(Boolean).join(', ');
    }

    // ------------------------------------------------------------
    // STYLES
    // ------------------------------------------------------------
    function styles() {
        if (document.getElementById('svStyles')) return;
        const s = document.createElement('style');
        s.id = 'svStyles';
        s.textContent = [
            '#svOverlay{position:fixed;inset:0;z-index:10005;background:rgba(4,21,46,.72);display:none;align-items:flex-end;justify-content:center;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '#svOverlay.on{display:flex}',
            '#svOverlay *{box-sizing:border-box}',
            '.sv-card{width:100%;max-width:620px;height:94vh;display:flex;flex-direction:column;background:#EFF3F8;border-top:4px solid #D9B36C;border-radius:20px 20px 0 0;overflow:hidden;box-shadow:0 -16px 54px rgba(4,21,46,.5)}',
            '.sv-head{display:flex;align-items:flex-start;gap:10px;padding:14px 16px;background:linear-gradient(118deg,#0B1F3A,#173257 56%,#2C2350);color:#fff}',
            '.sv-head h2{margin:0;font-size:16px;font-weight:800;line-height:1.2}',
            '.sv-head small{display:block;margin-top:3px;font-size:10.5px;font-weight:600;letter-spacing:.7px;color:#D9B36C}',
            '.sv-x{margin-left:auto;flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1.5px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;cursor:pointer}',
            '.sv-search{padding:10px 12px;background:#0B1F3A}',
            '.sv-search input{width:100%;height:44px;padding:0 13px;border-radius:12px;border:1.5px solid rgba(217,179,108,.4);background:rgba(255,255,255,.09);color:#fff;font:inherit;font-size:14px}',
            '.sv-search input::placeholder{color:#93A9C6}',
            '.sv-search input:focus{outline:0;border-color:#D9B36C;background:rgba(255,255,255,.14)}',
            '.sv-tools{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#13294B;scrollbar-width:thin;scrollbar-color:#D9B36C rgba(255,255,255,.1)}',
            '.sv-tools::-webkit-scrollbar{height:7px}',
            '.sv-tools::-webkit-scrollbar-track{background:rgba(255,255,255,.1);border-radius:6px}',
            '.sv-tools::-webkit-scrollbar-thumb{background:#D9B36C;border-radius:6px}',
            '.sv-tools::-webkit-scrollbar-thumb:hover{background:#F0D9A8}',
            '.sv-tool{flex:0 0 auto;height:36px;padding:0 11px;border-radius:9px;border:1.5px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#E7EEF8;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.sv-tool.on{background:#D9B36C;border-color:#D9B36C;color:#0B1F3A}',
            '.sv-tool.hot{background:#DC2626;border-color:#DC2626;color:#fff}',
            '.sv-tool select{background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;max-width:150px}',
            '.sv-tool select option{color:#0F172A}',
            '.sv-filters{display:flex;gap:6px;padding:9px 12px;overflow-x:auto;background:#E3E9F1;border-bottom:1px solid #CFD9E6;scrollbar-width:thin;scrollbar-color:#A8762F #CFD9E6}',
            '.sv-filters::-webkit-scrollbar{height:6px}',
            '.sv-filters::-webkit-scrollbar-track{background:#CFD9E6;border-radius:6px}',
            '.sv-filters::-webkit-scrollbar-thumb{background:#A8762F;border-radius:6px}',
            '.sv-chip{flex:0 0 auto;height:32px;padding:0 12px;border-radius:999px;border:1.5px solid #C3CFDE;background:#fff;color:#4A5A70;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
            '.sv-chip.on{background:#0B1F3A;border-color:#0B1F3A;color:#fff}',
            '.sv-chip.tro.on{background:#DC2626;border-color:#DC2626}',
            '.sv-chip.at.on{background:#2563EB;border-color:#2563EB}',
            '.sv-chip.as.on{background:#7C3AED;border-color:#7C3AED}',
            '.sv-chip.yp.on{background:#0891B2;border-color:#0891B2}',
            '.sv-meta{display:flex;align-items:center;gap:8px;padding:8px 14px;background:#EFF3F8;font-size:11.5px;font-weight:700;color:#4A5A70;flex-wrap:wrap}',
            '.sv-meta b{color:#0B1F3A;font-size:13px}',
            '.sv-ota{margin-left:auto;height:30px;padding:0 11px;border-radius:8px;border:1.5px solid #D9B36C;background:#FFF7E6;color:#8A6D2F;font:inherit;font-size:11px;font-weight:800;cursor:pointer}',
            '.sv-body{flex:1;overflow-y:auto;padding:12px 14px 18px;scrollbar-width:thin;scrollbar-color:#D9B36C #DFE6EF}',
            '.sv-body::-webkit-scrollbar{width:11px}',
            '.sv-body::-webkit-scrollbar-track{background:#DFE6EF;border-radius:8px}',
            '.sv-body::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#D9B36C,#A8762F);border-radius:8px;border:2px solid #DFE6EF;background-clip:padding-box}',
            '.sv-body::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#F0D9A8,#D9B36C);background-clip:padding-box}',
            '.sv-group{margin:14px 0 8px;font-size:10.5px;font-weight:800;letter-spacing:1.1px;color:#5B6B80;text-transform:uppercase;border-bottom:2px solid #D9B36C;padding-bottom:5px}',
            '.sv-group:first-child{margin-top:0}',
            '.sv-item{background:#fff;border:1px solid #D6DEE9;border-left:4px solid #D6DEE9;border-radius:14px;padding:12px 13px;margin-bottom:9px;box-shadow:0 2px 10px rgba(11,31,58,.05)}',
            '.sv-item.tro{border-left-color:#DC2626}',
            '.sv-item.at{border-left-color:#2563EB}',
            '.sv-item.as{border-left-color:#7C3AED}',
            '.sv-item.yp{border-left-color:#0891B2}',
            '.sv-item.fav{background:linear-gradient(100deg,#FFFBF0,#fff 55%);border-color:#D9B36C}',
            '.sv-top{display:flex;align-items:flex-start;gap:9px}',
            '.sv-name{flex:1;min-width:0;font-size:calc(13.5px * var(--sv-scale,1));font-weight:800;color:#0B1F3A;line-height:1.3}',
            '.sv-star{flex:0 0 auto;width:34px;height:34px;border-radius:9px;border:1.5px solid #D6DEE9;background:#F4F7FB;color:#94A3B8;font-size:15px;cursor:pointer;line-height:1}',
            '.sv-star.on{background:#FFF3D6;border-color:#D9B36C;color:#B8860B}',
            '.sv-tags{display:flex;gap:5px;flex-wrap:wrap;margin:7px 0}',
            '.sv-tag{font-size:9.5px;font-weight:800;letter-spacing:.5px;padding:3px 8px;border-radius:6px;background:#EEF3F9;color:#4A5A70}',
            '.sv-tag.tro{background:#FEE2E2;color:#991B1B}',
            '.sv-tag.at{background:#DBEAFE;color:#1E40AF}',
            '.sv-tag.as{background:#EDE9FE;color:#5B21B6}',
            '.sv-tag.yp{background:#CFFAFE;color:#155E75}',
            '.sv-addr{font-size:calc(12.5px * var(--sv-scale,1));line-height:1.55;color:#334155}',
            '.sv-addr b{color:#0B1F3A;font-weight:700}',
            '.sv-noaddr{font-size:12px;color:#92400E;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:7px 9px;line-height:1.45}',
            '.sv-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}',
            '.sv-act{height:34px;padding:0 11px;border-radius:9px;border:1.5px solid #D6DEE9;background:#F4F7FB;color:#0B1F3A;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:5px}',
            '.sv-act:hover{border-color:#D9B36C;background:#FFF7E6}',
            '.sv-act.p{background:linear-gradient(135deg,#D9B36C,#A8762F);border-color:#A8762F;color:#0B1F3A}',
            '.sv-empty{text-align:center;color:#5B6B80;font-size:13px;padding:30px 14px;background:#fff;border:2px dashed #D6DEE9;border-radius:14px;line-height:1.6}',
            '.sv-note{font-size:11px;color:#5B6B80;line-height:1.5;margin:12px 2px 0}'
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
        ov.id = 'svOverlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Ευρετήριο Υπηρεσιών ΕΛ.ΑΣ.');
        ov.innerHTML =
            '<div class="sv-card">' +
            '<div class="sv-head"><div><h2>Υπηρεσίες ΕΛ.ΑΣ.</h2><small>' + SERVICES.length + ' ΥΠΗΡΕΣΙΕΣ · ΔΙΕΥΘΥΝΣΕΙΣ &amp; ΕΠΙΣΗΜΟΙ ΣΥΝΔΕΣΜΟΙ</small></div>' +
            '<button type="button" class="sv-x" data-sv-close aria-label="Κλείσιμο">✕</button></div>' +
            '<div class="sv-search"><input data-sv-q placeholder="Αναζήτηση: Καλαμαριά, Τροχαία, Ηράκλειο, 546 29…" autocomplete="off"></div>' +
            '<div class="sv-tools">' +
            '<label class="sv-tool">Περιφέρεια <select data-sv-region><option value="all">Όλες</option>' +
            REGIONS.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('') + '</select></label>' +
            '<label class="sv-tool">Νομός <select data-sv-nomos><option value="all">Όλοι</option>' +
            NOMOI.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') + '</select></label>' +
            '<label class="sv-tool">Ταξινόμηση <select data-sv-sort>' +
            '<option value="name">Όνομα</option><option value="city">Πόλη</option>' +
            '<option value="nomos">Νομός</option><option value="cat">Τύπος</option>' +
            '<option value="fav">Αγαπημένα πρώτα</option></select></label>' +
            '<button type="button" class="sv-tool" data-sv-fav></button>' +
            '<button type="button" class="sv-tool" data-sv-addr></button>' +
            '<button type="button" class="sv-tool" data-sv-group></button>' +
            '<button type="button" class="sv-tool" data-sv-smaller>A−</button>' +
            '<button type="button" class="sv-tool" data-sv-bigger>A+</button>' +
            '<button type="button" class="sv-tool hot" data-sv-reset>Επαναφορά</button>' +
            '</div>' +
            '<div class="sv-filters" data-sv-cats></div>' +
            '<div class="sv-meta" data-sv-meta></div>' +
            '<div class="sv-body" data-sv-body></div>' +
            '</div>';
        document.body.appendChild(ov);

        els = {
            ov: ov,
            q: ov.querySelector('[data-sv-q]'),
            region: ov.querySelector('[data-sv-region]'),
            nomos: ov.querySelector('[data-sv-nomos]'),
            sort: ov.querySelector('[data-sv-sort]'),
            cats: ov.querySelector('[data-sv-cats]'),
            meta: ov.querySelector('[data-sv-meta]'),
            body: ov.querySelector('[data-sv-body]'),
            fav: ov.querySelector('[data-sv-fav]'),
            addr: ov.querySelector('[data-sv-addr]'),
            group: ov.querySelector('[data-sv-group]')
        };

        ov.addEventListener('click', function (e) {
            const t = e.target;
            const hit = function (s) { return t.closest ? t.closest(s) : null; };
            if (t === ov || hit('[data-sv-close]')) { closeServices(); return; }
            const cat = hit('[data-sv-cat]');
            if (cat) { st.cat = cat.getAttribute('data-sv-cat'); render(); return; }
            const star = hit('[data-sv-star]');
            if (star) { toggleFav(parseInt(star.getAttribute('data-sv-star'), 10)); return; }
            const copy = hit('[data-sv-copy]');
            if (copy) { copyAddr(parseInt(copy.getAttribute('data-sv-copy'), 10)); return; }
            if (hit('[data-sv-fav]')) { st.onlyFav = !st.onlyFav; render(); return; }
            if (hit('[data-sv-addr]')) { st.onlyAddr = !st.onlyAddr; render(); return; }
            if (hit('[data-sv-group]')) { st.group = !st.group; render(); return; }
            if (hit('[data-sv-smaller]')) { st.scale = Math.max(0.85, st.scale - 0.15); render(); return; }
            if (hit('[data-sv-bigger]')) { st.scale = Math.min(1.6, st.scale + 0.15); render(); return; }
            if (hit('[data-sv-ota]')) { applyOta(); return; }
            if (hit('[data-sv-reset]')) {
                st.q = ''; st.region = 'all'; st.nomos = 'all'; st.cat = 'all';
                st.onlyFav = false; st.onlyAddr = false; st.sort = 'name'; st.group = false;
                els.q.value = ''; render(); return;
            }
        });

        els.q.addEventListener('input', function () { st.q = this.value; renderBody(); });
        els.region.addEventListener('change', function () { st.region = this.value; render(); });
        els.nomos.addEventListener('change', function () { st.nomos = this.value; render(); });
        els.sort.addEventListener('change', function () { st.sort = this.value; render(); });

        document.addEventListener('keydown', function (e) {
            if (!els.ov.classList.contains('on')) return;
            if (e.key === 'Escape') closeServices();
        });
    }

    function toggleFav(id) {
        favs[id] = !favs[id];
        if (!favs[id]) delete favs[id];
        try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {}
        renderBody();
        paintTools();
    }

    function copyAddr(id) {
        const s = SERVICES.find(function (x) { return x.id === id; });
        if (!s) return;
        const text = fullAddress(s);
        const done = function () { if (typeof showToast === 'function') showToast('Αντιγράφηκε: ' + s.name); };
        try {
            navigator.clipboard.writeText(text).then(done).catch(function () { window.prompt('Αντιγραφή χειροκίνητα:', text); });
        } catch (e) { window.prompt('Αντιγραφή χειροκίνητα:', text); }
    }

    function applyOta() {
        const n = otaNomos();
        if (!n) {
            if (typeof showToast === 'function') showToast('Δεν έχει επιλεγεί δήμος (ΟΤΑ) για αντιστοίχιση νομού.');
            return;
        }
        st.nomos = n;
        st.region = 'all';
        render();
        if (typeof showToast === 'function') showToast('Φίλτρο νομού: ' + n);
    }

    function itemHtml(s) {
        const tone = CAT_TONE[s.cat] || 'at';
        const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(fullAddress(s) + ', Ελλάδα');
        return '<div class="sv-item ' + tone + (favs[s.id] ? ' fav' : '') + '">' +
            '<div class="sv-top">' +
            '<div class="sv-name">' + esc(s.name) + '</div>' +
            '<button type="button" class="sv-star' + (favs[s.id] ? ' on' : '') + '" data-sv-star="' + s.id + '" aria-label="Αγαπημένη υπηρεσία">' + (favs[s.id] ? '★' : '☆') + '</button>' +
            '</div>' +
            '<div class="sv-tags">' +
            '<span class="sv-tag ' + tone + '">' + esc(s.cat) + '</span>' +
            '<span class="sv-tag">' + esc(s.nomos) + '</span>' +
            '<span class="sv-tag">' + esc(s.region) + '</span>' +
            '</div>' +
            (s.addr
                ? '<div class="sv-addr"><b>' + esc(s.addr) + '</b>' + (s.tk || s.city ? '<br>' + esc((s.tk ? s.tk + ' ' : '') + s.city) : '') + '</div>'
                : '<div class="sv-noaddr">Δεν υπάρχει καταχωρημένη διεύθυνση στον κατάλογο. Άνοιξε την επίσημη σελίδα του νομού για τα στοιχεία επικοινωνίας.</div>') +
            '<div class="sv-acts">' +
            (s.addr ? '<button type="button" class="sv-act p" data-sv-copy="' + s.id + '">Αντιγραφή</button>' +
                '<a class="sv-act" href="' + esc(maps) + '" target="_blank" rel="noopener">Χάρτης</a>' : '') +
            (s.url ? '<a class="sv-act" href="' + esc(s.url) + '" target="_blank" rel="noopener">Επίσημη σελίδα</a>' : '') +
            '</div></div>';
    }

    function renderBody() {
        const list = filtered();
        els.meta.innerHTML = '<b>' + list.length + '</b> από ' + SERVICES.length + ' υπηρεσίες' +
            (Object.keys(favs).length ? ' · <b>' + Object.keys(favs).length + '</b> αγαπημένες' : '') +
            (otaNomos() ? '<button type="button" class="sv-ota" data-sv-ota>Νομός από ΟΤΑ: ' + esc(otaNomos()) + '</button>' : '');

        if (!list.length) {
            els.body.innerHTML = '<div class="sv-empty">Δεν βρέθηκε υπηρεσία με αυτά τα κριτήρια.<br>Δοκίμασε άλλη λέξη ή καθάρισε τα φίλτρα με «Επαναφορά».</div>';
            return;
        }

        let html = '';
        if (st.group) {
            const key = st.sort === 'city' ? 'city' : (st.sort === 'cat' ? 'cat' : 'nomos');
            let last = null;
            list.forEach(function (s) {
                if (s[key] !== last) {
                    last = s[key];
                    html += '<div class="sv-group">' + esc(last || '—') + '</div>';
                }
                html += itemHtml(s);
            });
        } else {
            html = list.map(itemHtml).join('');
        }
        html += '<p class="sv-note">Τα στοιχεία προέρχονται από τον κατάλογο αναφοράς της επίσημης πύλης astynomia.gr. Πριν από επίδοση ή αποστολή εγγράφου, επιβεβαίωσε τη διεύθυνση και την αρμοδιότητα στην επίσημη σελίδα της υπηρεσίας.</p>';
        els.body.innerHTML = html;
        els.body.scrollTop = 0;
    }

    function paintTools() {
        els.fav.textContent = st.onlyFav ? 'Μόνο αγαπημένες' : 'Όλες οι υπηρεσίες';
        els.fav.classList.toggle('on', st.onlyFav);
        els.addr.textContent = st.onlyAddr ? 'Μόνο με διεύθυνση' : 'Και χωρίς διεύθυνση';
        els.addr.classList.toggle('on', st.onlyAddr);
        els.group.textContent = st.group ? 'Ομαδοποίηση: ON' : 'Ομαδοποίηση: OFF';
        els.group.classList.toggle('on', st.group);
        els.region.value = st.region;
        els.nomos.value = st.nomos;
        els.sort.value = st.sort;
        els.cats.innerHTML = '<button type="button" class="sv-chip' + (st.cat === 'all' ? ' on' : '') + '" data-sv-cat="all">Όλοι οι τύποι</button>' +
            CATS.map(function (c) {
                const tone = CAT_TONE[c] || 'at';
                return '<button type="button" class="sv-chip ' + tone + (st.cat === c ? ' on' : '') + '" data-sv-cat="' + esc(c) + '">' + esc(c) + '</button>';
            }).join('');
    }

    function render() {
        build();
        els.ov.style.setProperty('--sv-scale', st.scale);
        paintTools();
        renderBody();
    }

    function syncLock() {
        if (typeof window.syncModalLock === 'function') window.syncModalLock();
    }

    function openServices(prefill) {
        build();
        if (prefill && typeof prefill === 'string') { st.q = prefill; els.q.value = prefill; }
        els.ov.classList.add('on');
        document.body.classList.add('modal-open');
        render();
        syncLock();
        setTimeout(function () { try { els.q.focus(); } catch (e) {} }, 180);
    }

    function closeServices() {
        if (!els || !els.ov.classList.contains('on')) return;
        els.ov.classList.remove('on');
        syncLock();
    }

    // ------------------------------------------------------------
    // ΚΟΥΜΠΙ ΣΤΟ ΜΕΝΟΥ + QUICK ACTION
    // ------------------------------------------------------------
    function mountRow() {
        if (document.getElementById('svMenuBtn')) return;
        const sheet = document.getElementById('moreSheet');
        if (!sheet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bottom-sheet-row';
        btn.id = 'svMenuBtn';
        btn.setAttribute('onclick', 'openServices()');
        btn.innerHTML =
            '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>' +
            '<span>Υπηρεσίες ΕΛ.ΑΣ.</span>';
        const rows = sheet.querySelectorAll('button, .bottom-sheet-row');
        let placed = false;
        for (let i = 0; i < rows.length; i++) {
            if (/Έλεγχος βεβαίωσης|Υπολογιστής|Ειδοποιήσεις|Οδηγός χρήσης/.test(rows[i].textContent || '')) {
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
        try {
            const u = new URL(location.href);
            const q = (u.searchParams.get('quick') || '').toLowerCase();
            const h = (u.hash || '').replace(/^#/, '').toLowerCase();
            if (q === 'services' || h === 'services') {
                u.searchParams.delete('quick');
                u.hash = '';
                const s = u.searchParams.toString();
                history.replaceState(null, '', u.pathname + (s ? '?' + s : ''));
                setTimeout(function () { openServices(); }, 500);
            }
        } catch (e) {}
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 320);

    window.openServices = openServices;
    window.closeServices = closeServices;
})();