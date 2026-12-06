# ============================================================
// Έλεγχος ακεραιότητας δεδομένων ΚΟΚ Τσέπης
// ERROR = σπάει την εφαρμογή (κόκκινο Action)
// WARN  = νομική/ποιοτική εκκρεμότητα (περνάει, αλλά φαίνεται)
// ============================================================
import json
import os
import re
import sys

ERRORS = []
WARNINGS = []
PASSED = []

CATEGORIES = {
    'στάθμευση', 'σήμανση', 'κίνηση', 'ταχύτητα', 'φορτηγά',
    'δίκυκλα', 'ΕΠΗΟ', 'έγγραφα', 'ασφάλεια', 'αλκοόλ',
    'επαγγελματικά', 'υποτροπή'
}

# Μη αριθμητικά πρόστιμα που είναι νόμιμα (ποινικές / παραπομπή σε άρθρα)
ALLOWED_TEXT_FINES = {
    115: 'Ποινικές κυρώσεις',
    218: 'Κυρώσεις άρθρων 92 & 94 ΚΟΚ'
}

# Ταυτόσημες εγγραφές που κρατήθηκαν σκόπιμα για να μη σπάσουν αναφορές
KNOWN_DUPLICATES = {
    (48, 230): 'Παραβίαση Ρ-15/Ρ-16/Ρ-17 — εκκρεμεί ενοποίηση',
    (132, 236): 'Φώτα ομίχλης 40§2 / 73§3 — εκκρεμεί επαλήθευση άρθρου'
}


def err(code, msg):
    ERRORS.append((code, msg))


def warn(code, msg):
    WARNINGS.append((code, msg))


def ok(msg):
    PASSED.append(msg)


def read(path):
    try:
        with open(path, encoding='utf-8') as f:
            return f.read()
    except Exception:
        return None


def read_json(path):
    raw = read(path)
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except Exception as e:
        err('JSON', 'Το ' + path + ' δεν είναι έγκυρο JSON: ' + str(e))
        return None


def field(chunk, name):
    pat = r'(?<![\w])' + re.escape(name) + r'\s*:\s*'
    m = re.search(pat + r"'((?:[^'\\]|\\.)*)'", chunk)
    if m:
        return m.group(1)
    m = re.search(pat + r'"((?:[^"\\]|\\.)*)"', chunk)
    if m:
        return m.group(1)
    m = re.search(pat + r'(true|false)\b', chunk)
    if m:
        return m.group(1) == 'true'
    m = re.search(pat + r'(-?\d+(?:\.\d+)?)', chunk)
    if m:
        v = m.group(1)
        return float(v) if '.' in v else int(v)
    return None


def parse_records(src):
    if 'const data' not in src:
        return []
    body = src[src.index('const data'):]
    out = []
    for chunk in re.split(r'\{\s*id\s*:\s*', body)[1:]:
        m = re.match(r'(\d+)', chunk)
        if not m:
            continue
        rid = int(m.group(1))
        rec = {'id': rid}
        for key in ('category', 'name', 'article', 'fine', 'severity',
                    'suspend', 'details', 'points', 'criminal', 'half',
                    'offloader_fine', 'fullDescription'):
            rec[key] = field(chunk, key)
        out.append(rec)
    return out


def parse_days(text):
    """Καθρέφτης της parseSanctions του app.js"""
    lic = doc = imm = 0
    life = False
    if not text or text == '-':
        return lic, doc, imm, life
    if re.search(r'δια\s*βίου', text, re.I):
        life = True
    for seg in str(text).split('+'):
        seg = seg.strip()
        if not seg:
            continue
        if re.search(r'απαγόρευση\s+εισόδου', seg, re.I):
            continue
        low = seg.lower()
        is_doc = 'στοιχ' in low
        is_imm = 'ακινητοπ' in low
        m = re.search(r'(\d+)(?:\s*[-–]\s*(\d+))?\s*([^\s\d.,;()]+)', seg)
        if not m:
            continue
        n = int(m.group(2) or m.group(1))
        u = m.group(3).lower()
        if u.startswith('ημερ') or u.startswith('ημ'):
            d = n
        elif u.startswith('μήν') or u.startswith('μην'):
            d = n * 30
        elif u.startswith('έτ') or u.startswith('ετ') or u.startswith('χρόν') or u.startswith('χρον'):
            d = n * 365
        else:
            continue
        if is_imm:
            imm += d
        elif is_doc:
            doc += d
        else:
            lic += d
    return lic, doc, imm, life


def bracket_ids(src):
    ids = set()
    for group in re.findall(r'\[([^\[\]]*)\]', src):
        for n in re.findall(r'\b\d+\b', group):
            ids.add(int(n))
    return ids


def main():
    src = read('data.js')
    if src is None:
        err('MISSING', 'Δεν βρέθηκε το data.js στη ρίζα.')
        report()
        return

    # --- Σταθερές έκδοσης ---
    constants = {}
    for name in ('DATA_VERSION', 'DATA_UPDATED', 'DATA_SOURCE', 'APP_VERSION'):
        m = re.search(r'const\s+' + name + r'\s*=\s*"([^"]*)"', src)
        if not m:
            m = re.search(r"const\s+" + name + r"\s*=\s*'([^']*)'", src)
        if m:
            constants[name] = m.group(1)
        else:
            err('CONST', 'Λείπει η σταθερά ' + name + ' από το data.js.')
    if len(constants) == 4:
        ok('Σταθερές έκδοσης: ' + constants['DATA_VERSION'] + ' / app ' + constants['APP_VERSION'])

    records = parse_records(src)
    if not records:
        err('PARSE', 'Δεν διαβάστηκε καμία εγγραφή από το data.js.')
        report()
        return
    ok(str(len(records)) + ' εγγραφές διαβάστηκαν')

    # --- Διπλότυπα IDs ---
    seen = {}
    for r in records:
        seen.setdefault(r['id'], 0)
        seen[r['id']] += 1
    for rid, count in sorted(seen.items()):
        if count > 1:
            err('DUP_ID', 'Το id ' + str(rid) + ' εμφανίζεται ' + str(count) + ' φορές.')
    if not any(c == 'DUP_ID' for c, _ in ERRORS):
        ok('Όλα τα IDs μοναδικά')

    valid_ids = set(seen.keys())
    max_id = max(valid_ids)

    # --- Ανά εγγραφή ---
    required = ('category', 'name', 'article', 'fine', 'severity',
                'suspend', 'points', 'criminal', 'half')
    groups = {}
    for r in records:
        rid = r['id']
        tag = 'id ' + str(rid)

        for key in required:
            if r.get(key) is None:
                err('FIELD', tag + ': λείπει το πεδίο ' + key + '.')

        cat = r.get('category')
        if cat is not None and cat not in CATEGORIES:
            err('CATEGORY', tag + ': άγνωστη κατηγορία "' + str(cat) + '".')

        fine = r.get('fine')
        if isinstance(fine, str):
            allowed = ALLOWED_TEXT_FINES.get(rid)
            if allowed is None:
                err('FINE', tag + ': μη αριθμητικό πρόστιμο "' + fine + '" χωρίς τεκμηρίωση.')
            elif fine != allowed:
                warn('FINE', tag + ': το κείμενο προστίμου διαφέρει από το αναμενόμενο.')
        elif fine is not None and (not isinstance(fine, (int, float)) or fine < 0):
            err('FINE', tag + ': μη έγκυρο πρόστιμο ' + str(fine) + '.')

        sev = r.get('severity')
        if sev is not None and (not isinstance(sev, int) or sev < 1 or sev > 8):
            err('SEVERITY', tag + ': severity εκτός 1-8 (' + str(sev) + ').')

        pts = r.get('points')
        if pts is not None and (not isinstance(pts, int) or pts < 0):
            err('POINTS', tag + ': μη έγκυροι βαθμοί ΣΕΣΟ ' + str(pts) + '.')

        for key in ('criminal', 'half'):
            v = r.get(key)
            if v is not None and not isinstance(v, bool):
                err('BOOL', tag + ': το ' + key + ' δεν είναι true/false.')

        art = str(r.get('article') or '')
        if r.get('half') is True and not art.startswith('38'):
            warn('HALF', tag + ': half=true σε άρθρο ' + art +
                 '. Το ήμισυ προβλέπεται μόνο στο 38§11.')

        suspend = r.get('suspend')
        if suspend and suspend != '-':
            lic, doc, imm, life = parse_days(suspend)
            has_digit = bool(re.search(r'\d', str(suspend)))
            is_entry_ban = bool(re.search(r'απαγόρευση\s+εισόδου', str(suspend), re.I))
            is_hours = bool(re.search(r'\d+\s*ωρ', str(suspend), re.I))
            if has_digit and lic == 0 and doc == 0 and imm == 0 and not life and not is_entry_ban and not is_hours:
                warn('SUSPEND', tag + ': η κύρωση "' + str(suspend) +
                     '" δεν δίνει αναγνώσιμες ημέρες στη σύνοψη.')

        key = (art, str(fine), str(suspend))
        groups.setdefault(key, []).append(rid)

    if not any(c in ('FIELD', 'CATEGORY', 'FINE', 'SEVERITY', 'POINTS', 'BOOL') for c, _ in ERRORS):
        ok('Πεδία, τύποι, κατηγορίες και βαθμοί έγκυρα')

    # --- Ταυτόσημες εγγραφές ---
    dup_found = 0
    for key, ids in sorted(groups.items(), key=lambda kv: kv[1][0]):
        if len(ids) < 2:
            continue
        pair = tuple(sorted(ids)[:2])
        note = KNOWN_DUPLICATES.get(pair)
        if note:
            warn('KNOWN_DUP', 'ids ' + ', '.join(str(i) for i in ids) + ': ' + note)
        else:
            warn('DUP_CONTENT', 'ids ' + ', '.join(str(i) for i in ids) +
                 ': ίδιο άρθρο/πρόστιμο/κύρωση (' + key[0] + ').')
        dup_found += 1
    if dup_found == 0:
        ok('Καμία ταυτόσημη εγγραφή')

    # --- Συμφωνία εκδόσεων ---
    dv = read_json('data-version.json')
    if dv is None:
        err('MISSING', 'Λείπει ή είναι άκυρο το data-version.json.')
    else:
        if 'version' not in dv:
            err('VERSION', 'Το data-version.json δεν έχει πεδίο version.')
        elif constants.get('DATA_VERSION') and dv['version'] != constants['DATA_VERSION']:
            err('VERSION', 'DATA_VERSION (' + constants['DATA_VERSION'] +
                ') != data-version.json version (' + str(dv['version']) + ').')
        else:
            ok('Έκδοση δεδομένων συγχρονισμένη: ' + str(dv.get('version')))
        if not isinstance(dv.get('changelog'), list) or not dv.get('changelog'):
            warn('VERSION', 'Το data-version.json δεν έχει changelog.')

    # --- law-meta ---
    meta = read_json('law-meta.json')
    if meta is None:
        warn('MISSING', 'Λείπει ή είναι άκυρο το law-meta.json (νόμο-pill θα δείχνει σφάλμα).')
    else:
        through = meta.get('incorporatedThrough')
        if not through:
            warn('LAW', 'Το law-meta.json δεν έχει incorporatedThrough.')
        else:
            ok('Νομοθετική βάση έως ' + through)
            source = constants.get('DATA_SOURCE', '')
            short = through.split('/')[0]
            if short and short not in source:
                warn('LAW', 'Το DATA_SOURCE δεν αναφέρει τον ' + through +
                     ' ενώ το law-meta τον δηλώνει ενσωματωμένο.')
        pending = meta.get('pending') or []
        for p in pending:
            warn('PENDING', 'Εκκρεμότητα: ' + str(p.get('item', '')))

    # --- Αναφορές keywords / scenarios ---
    for fname in ('keywords.js', 'scenarios.js'):
        raw = read(fname)
        if raw is None:
            warn('MISSING', 'Δεν βρέθηκε το ' + fname + ' — δεν ελέγχθηκαν αναφορές.')
            continue
        refs = {i for i in bracket_ids(raw) if 1 <= i <= max_id}
        orphans = sorted(refs - valid_ids)
        if orphans:
            err('ORPHAN', fname + ': αναφορές σε ανύπαρκτα ids ' +
                ', '.join(str(i) for i in orphans) + '.')
        else:
            ok(fname + ': όλες οι αναφορές έγκυρες (' + str(len(refs)) + ' ids)')

    # --- signs-data.json ---
    signs = read_json('signs-data.json')
    if signs is None:
        warn('MISSING', 'Δεν βρέθηκε έγκυρο signs-data.json.')
    else:
        missing = [p for p in signs.values() if isinstance(p, str) and not os.path.exists(p)]
        if missing:
            err('SIGN_FILE', 'Λείπουν ' + str(len(missing)) + ' αρχεία πινακίδων, π.χ. ' +
                ', '.join(missing[:5]))
        else:
            ok(str(len(signs)) + ' πινακίδες, όλα τα αρχεία υπάρχουν')

    # --- sw.js CORE_URLS ---
    sw = read('sw.js')
    if sw is None:
        warn('MISSING', 'Δεν βρέθηκε το sw.js.')
    else:
        block = re.search(r'CORE_URLS\s*=\s*\[(.*?)\]', sw, re.S)
        if not block:
            warn('SW', 'Δεν βρέθηκε CORE_URLS στο sw.js.')
        else:
            urls = re.findall(r"'([^']+)'|\"([^\"]+)\"", block.group(1))
            paths = [a or b for a, b in urls]
            missing = []
            for p in paths:
                rel = p.lstrip('./')
                if not rel or rel.endswith('/'):
                    continue
                if not os.path.exists(rel):
                    missing.append(p)
            if missing:
                err('SW_FILE', 'Το sw.js precache-άρει ανύπαρκτα αρχεία: ' + ', '.join(missing))
            else:
                ok('sw.js precache: όλα τα αρχεία υπάρχουν')
            for must in ('push.js', 'privacy.html', 'law-meta.json'):
                if os.path.exists(must) and must not in ' '.join(paths):
                    warn('SW', 'Το ' + must + ' υπάρχει αλλά δεν είναι στο CORE_URLS (offline κενό).')

    # --- index.html scripts ---
    html = read('index.html')
    if html is None:
        warn('MISSING', 'Δεν βρέθηκε το index.html.')
    else:
        srcs = re.findall(r'<script[^>]+src=["\']([^"\']+)["\']', html)
        missing = [s for s in srcs if not s.startswith('http') and not os.path.exists(s.lstrip('./'))]
        if missing:
            err('HTML_SCRIPT', 'Το index.html φορτώνει ανύπαρκτα scripts: ' + ', '.join(missing))
        else:
            ok('index.html: ' + str(len(srcs)) + ' scripts, όλα υπάρχουν')
        for must in ('push.js', 'law-and-push-ui.js'):
            if os.path.exists(must) and must not in ' '.join(srcs):
                warn('HTML', 'Το ' + must + ' υπάρχει αλλά δεν φορτώνεται από το index.html.')
        order = [s for s in srcs if s in ('push.js', 'law-and-push-ui.js')]
        if order == ['law-and-push-ui.js', 'push.js']:
            err('HTML_ORDER', 'Το law-and-push-ui.js φορτώνεται πριν το push.js — το κουμπί ειδοποιήσεων δεν θα δουλεύει.')

    report()


def report():
    lines = []
    lines.append('# Έλεγχος δεδομένων ΚΟΚ Τσέπης')
    lines.append('')
    lines.append('| Αποτέλεσμα | Πλήθος |')
    lines.append('|---|---|')
    lines.append('| Σφάλματα (μπλοκάρουν) | ' + str(len(ERRORS)) + ' |')
    lines.append('| Προειδοποιήσεις | ' + str(len(WARNINGS)) + ' |')
    lines.append('| Έλεγχοι που πέρασαν | ' + str(len(PASSED)) + ' |')
    lines.append('')

    if ERRORS:
        lines.append('## Σφάλματα')
        for code, msg in ERRORS:
            lines.append('- **[' + code + ']** ' + msg)
        lines.append('')
    if WARNINGS:
        lines.append('## Προειδοποιήσεις')
        for code, msg in WARNINGS:
            lines.append('- [' + code + '] ' + msg)
        lines.append('')
    if PASSED:
        lines.append('## Πέρασαν')
        for msg in PASSED:
            lines.append('- ' + msg)
        lines.append('')

    text = '\n'.join(lines)
    print(text)

    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        try:
            with open(summary, 'a', encoding='utf-8') as f:
                f.write(text + '\n')
        except Exception:
            pass

    if ERRORS:
        print('ΑΠΟΤΥΧΙΑ: ' + str(len(ERRORS)) + ' σφάλματα.')
        sys.exit(1)
    print('ΕΠΙΤΥΧΙΑ — ' + str(len(WARNINGS)) + ' προειδοποιήσεις προς επαλήθευση.')
    sys.exit(0)


main()