import json, os, re, subprocess, urllib.request, urllib.error, time

UA = {'User-Agent': 'KOK-Radar-Draft/1.0'}
NORM_MAP = str.maketrans({'Ά':'Α','Έ':'Ε','Ή':'Η','Ί':'Ι','Ό':'Ο','Ύ':'Υ','Ώ':'Ω','ά':'α','έ':'ε','ή':'η','ί':'ι','ό':'ο','ύ':'υ','ώ':'ω'})
REPO = os.environ['GITHUB_REPOSITORY']
OWNER = REPO.split('/')[0]
BASE = os.environ['BASE_BRANCH']
TOKEN = os.environ['GITHUB_TOKEN']

def norm(s):
    return re.sub(r'\s+', ' ', s.translate(NORM_MAP).upper())

def load(p, d):
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return d

def save(p, o):
    d = os.path.dirname(p)
    if d:
        os.makedirs(d, exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(o, f, ensure_ascii=False, indent=2)

def git(*a):
    subprocess.run(['git'] + list(a), check=True, capture_output=True, text=True)

def gh(method, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request('https://api.github.com' + path, method=method, data=data,
        headers={'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/vnd.github+json',
                 'User-Agent': 'KOK-Radar-Draft', 'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(req, timeout=30).read())

def pdf_text(u):
    try:
        data = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        open('/tmp/f.pdf', 'wb').write(data)
        r = subprocess.run(['pdftotext', '-l', '40', '/tmp/f.pdf', '-'], capture_output=True, timeout=90)
        return r.stdout.decode('utf-8', 'ignore')
    except Exception:
        return ''

def detect_articles(text):
    n = norm(text)
    arts = set()
    for m in re.finditer(r'(ΤΡΟΠΟΠΟΙ|ΑΝΤΙΚΑΘΙΣΤ|ΠΡΟΣΤΙΘ|ΚΑΤΑΡΓ|ΣΥΜΠΛΗΡ)', n):
        w = n[max(0, m.start()-300):m.start()+400]
        if ('5209' in w) or ('ΚΩΔΙΚΑΣ ΟΔΙΚΗΣ ΚΥΚΛΟΦΟΡΙΑΣ' in w) or ('ΚΟΚ' in w):
            for a in re.findall(r'ΑΡΘΡ[ΑΟ]\s+([0-9]+[ΑΑ]?)', w):
                arts.add(a)
    return sorted(arts, key=lambda x: (int(re.match(r'\d+', x).group()), x))

def parse_records():
    try:
        d = open('data.js', encoding='utf-8').read()
    except Exception:
        return []
    body = d[d.index('const data = ['):] if 'const data = [' in d else d
    recs = []
    for p in re.split(r'\{\s*id:\s*', body)[1:]:
        rid = int(re.match(r'(\d+)', p).group(1))
        def fld(n):
            m = re.search(n + r":\s*'((?:[^'\\]|\\.)*)'", p) or re.search(n + r':\s*"((?:[^"\\]|\\.)*)"', p)
            if m:
                return m.group(1)
            m = re.search(n + r':\s*([^,\n}]+)', p)
            return m.group(1).strip() if m else None
        recs.append({'id': rid, 'article': fld('article'), 'name': fld('name'),
                     'fine': fld('fine'), 'suspend': fld('suspend')})
    return recs

def base_article(a):
    m = re.match(r'\s*(\d+[ΑΑ]?)', a or '')
    return m.group(1) if m else None

def pr_exists(branch):
    try:
        return len(gh('GET', '/repos/' + REPO + '/pulls?state=open&head=' + OWNER + ':' + branch)) > 0
    except Exception:
        return False

alerts = load('law-alerts.json', {}).get('alerts', [])
meta = load('law-meta.json', {})
records = parse_records()
pending = [a for a in alerts if a.get('status') == 'pending-verification']
if not pending:
    print('Κανένα pending alert.')
    raise SystemExit(0)

made = 0
for a in pending[:3]:
    issue = a.get('issue')
    year = a.get('year')
    fek = a.get('fek', "Α' " + str(issue) + '/' + str(year))
    branch = 'radar/fek-' + str(issue) + '-' + str(year)
    if pr_exists(branch):
        print('Υπάρχει ήδη PR για', fek)
        continue
    arts = detect_articles(pdf_text(a.get('url', '')))
    art_set = set(arts)
    affected = [r for r in records if base_article(r.get('article')) in art_set]
    laws = a.get('laws') or []

    git('checkout', BASE)
    git('checkout', '-b', branch)

    meta.setdefault('amendments', [])
    if not any(x.get('fek') == fek for x in meta['amendments']):
        meta['amendments'].append({'law': (laws[0] if laws else 'Άγνωστος — συμπλήρωσε'),
            'fek': fek, 'date': '', 'articles': arts, 'status': 'pending-verification',
            'affectsData': bool(affected), 'topic': 'Αυτόματο scaffold — ΠΡΟΣ ΕΠΑΛΗΘΕΥΣΗ'})
    save('law-meta.json', meta)

    folder = 'radar-drafts/fek-' + str(issue) + '-' + str(year)
    save(folder + '/affected-records.json', {'fek': fek, 'url': a.get('url'),
         'detectedArticles': arts, 'records': affected})

    rows = '\n'.join('| ' + str(r['id']) + ' | ' + str(r.get('article') or '') + ' | ' +
                     (r.get('name') or '')[:60] + ' | ' + str(r.get('fine') or '') + ' | ' +
                     str(r.get('suspend') or '') + ' |' for r in affected)
    if not rows:
        rows = '| — | — | καμία άμεση αντιστοίχιση | — | — |'
    lines = [
        '# Scaffold Ραντάρ — ' + fek,
        '',
        '> ΑΥΤΟΜΑΤΟ DRAFT — ΟΧΙ ΕΠΑΛΗΘΕΥΜΕΝΟ. Δεν αλλάχθηκαν ποσά/κυρώσεις/IDs.',
        '',
        '- ΦΕΚ: ' + fek,
        '- Επίσημο PDF: ' + str(a.get('url') or ''),
        '- Πιθανοί νόμοι: ' + (', '.join(laws) or '—'),
        '- Πιθανά άρθρα: ' + (', '.join(arts) or 'Δεν εντοπίστηκαν — συμπλήρωσε'),
        '',
        '## Πριν το Merge',
        '1. Άνοιξε το PDF και επιβεβαίωσε ποια άρθρα αλλάζουν.',
        '2. Διόρθωσε in-place μόνο όσα άλλαξαν (χωρίς νέα πεδία/IDs).',
        '3. law-meta.json: status -> incorporated, incorporatedThrough -> ο νέος νόμος.',
        '4. data-version.json: version + changelog.',
        '5. Μόνο τότε Merge -> στέλνεται push αυτόματα.',
        '',
        '## Επηρεαζόμενες εγγραφές (τρέχουσες τιμές)',
        '| id | άρθρο | παράβαση | πρόστιμο | κύρωση |',
        '|---|---|---|---|---|',
        rows,
        '',
        '## Κενά επαλήθευσης',
        '- Νέο πρόστιμο: ____',
        '- Νέα αφαίρεση άδειας: ____',
        '- Νέα αφαίρεση στοιχείων: ____',
    ]
    os.makedirs(folder, exist_ok=True)
    open(folder + '/CHANGES.md', 'w', encoding='utf-8').write('\n'.join(lines))

    git('add', 'law-meta.json', folder)
    git('commit', '-m', 'Radar draft: ' + fek)
    git('push', '-u', 'origin', branch)

    body = ('Αυτόματο scaffold για ' + fek + '.\n\n'
            '- PDF: ' + str(a.get('url') or '') + '\n'
            '- Πιθανά άρθρα: ' + (', '.join(arts) or '—') + '\n'
            '- Επηρεαζόμενες εγγραφές: ' + str(len(affected)) + '\n\n'
            'Δεν αλλάχθηκαν ποσά. Δες CHANGES.md, επαλήθευσε, συμπλήρωσε, μετά Merge.')
    try:
        pr = gh('POST', '/repos/' + REPO + '/pulls',
                {'title': '[Radar Draft] ' + fek, 'head': branch, 'base': BASE, 'body': body, 'draft': True})
        try:
            gh('POST', '/repos/' + REPO + '/issues/' + str(pr['number']) + '/labels',
               {'labels': ['nomiko-radar', 'needs-verification']})
        except Exception:
            pass
        made += 1
        print('Άνοιξε draft PR για', fek)
    except urllib.error.HTTPError as e:
        print('PR error', e.code, e.read().decode()[:200])
    git('checkout', BASE)
    time.sleep(1)

print('Ολοκληρώθηκε:', made, 'νέα draft PR.')
