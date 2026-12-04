import json, os, subprocess, urllib.request, urllib.error

UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'

def load(p):
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}

def prev(p):
    try:
        r = subprocess.run(['git', 'show', 'HEAD~1:' + p], capture_output=True, text=True, timeout=20)
        return json.loads(r.stdout) if r.returncode == 0 else {}
    except Exception:
        return {}

base = (os.environ.get('PUSH_WORKER_URL') or '').strip().rstrip('/')
secret = (os.environ.get('PUSH_SEND_SECRET') or '').strip()
if not base or not secret:
    print('ΛΕΙΠΟΥΝ SECRETS: PUSH_WORKER_URL ή PUSH_SEND_SECRET.')
    print('Repo -> Settings -> Secrets and variables -> Actions -> New repository secret.')
    raise SystemExit(1)

cur_v, old_v = load('data-version.json'), prev('data-version.json')
cur_m, old_m = load('law-meta.json'), prev('law-meta.json')
test = os.environ.get('TEST_MODE') == 'true' or os.environ.get('EVENT_NAME') == 'workflow_dispatch'
changed = (cur_v.get('version') != old_v.get('version')) or (cur_m.get('incorporatedThrough') != old_m.get('incorporatedThrough'))

if not changed and not test:
    print('Καμία αλλαγή επαληθευμένης έκδοσης — δεν στέλνεται push.')
    raise SystemExit(0)

through = cur_m.get('incorporatedThrough') or cur_v.get('version') or ''
cl = cur_v.get('changelog') or []
body = cl[0] if cl else 'Νέα επαληθευμένη ενημέρωση ΚΟΚ.'
if through:
    body += ' (έως ' + str(through) + ')'

payload = {'title': 'ΚΟΚ Τσέπης — ενημέρωση νομοθεσίας', 'body': body,
           'url': 'https://giadokimes.github.io/KOK2025/', 'tag': 'kok-law-update'}
if test:
    payload['title'] = 'ΚΟΚ Τσέπης — δοκιμή ειδοποιήσεων'
    payload['body'] = 'Οι ειδοποιήσεις λειτουργούν.'

cursor = None
total = {'sent': 0, 'removed': 0, 'failed': 0}
last_errors = []
while True:
    u = base + '/send' + ('?cursor=' + cursor if cursor else '')
    req = urllib.request.Request(u, method='POST', data=json.dumps(payload).encode(),
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + secret,
                 'User-Agent': UA, 'Accept': 'application/json'})
    try:
        r = json.loads(urllib.request.urlopen(req, timeout=60).read())
    except urllib.error.HTTPError as e:
        print('send error', e.code, e.read().decode()[:300])
        raise SystemExit(1)
    for k in total:
        total[k] += r.get(k, 0)
    if r.get('errors'):
        last_errors.extend(r['errors'])
    cursor = r.get('cursor')
    if not cursor:
        break

print('push result', total)
if last_errors:
    print('errors:', json.dumps(last_errors, ensure_ascii=False))
if total['sent'] == 0 and total['failed'] == 0 and total['removed'] == 0:
    print('Δεν βρέθηκαν συνδρομές στο KV. Ενεργοποίησε τις ειδοποιήσεις μέσα στην εφαρμογή.')
