"""Bersihkan artefak uji GitHub: hapus laptop fiktif, resync stok.json, reset jadwal & riwayat."""
import json
import urllib.request
import urllib.error
import http.cookiejar
import base64

BASE = 'http://localhost:3000'
REPO = 'andikur01/bot-auto-fb'
BRANCH = 'main'

GT = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('GITHUB_TOKEN='):
        GT = line.strip().split('=', 1)[1]


def gh_api(path, method='GET', body=None):
    req = urllib.request.Request(
        f'https://api.github.com{path}',
        method=method,
        headers={'Authorization': f'Bearer {GT}', 'Accept': 'application/vnd.github+json', 'User-Agent': 'bersih-uji'},
        data=json.dumps(body).encode() if body else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, json.load(r) if r.status != 204 else None
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or '{}')


def gh_baca(path):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    return base64.b64decode(d['content']).decode() if st == 200 else None


def gh_tulis(path, isi, pesan):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    sha = d['sha'] if st == 200 else None
    gh_api(
        f'/repos/{REPO}/contents/{path}',
        method='PUT',
        body={'message': pesan, 'content': base64.b64encode(isi.encode()).decode(), 'branch': BRANCH, **({'sha': sha} if sha else {})},
    )


# login owner (session cookie)
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def web(path, method='GET', body=None):
    req = urllib.request.Request(
        BASE + path,
        method=method,
        headers={'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 uji-bersih'},
        data=json.dumps(body).encode() if body else None,
    )
    with op.open(req, timeout=25) as r:
        return json.load(r)


web('/api/auth/login', 'POST', {'id': 'owner', 'password': 'glmstore123'})
prods = web('/api/products')['items']
uji = [p for p in prods if 'Uji GitHub' in p['name']]
print('laptop fiktif ditemukan:', [p['name'] for p in uji])
for p in uji:
    web(f"/api/products/{p['id']}", 'DELETE')
    print('  dihapus:', p['name'])

# resync stok.json tanpa unit uji
r = web('/api/github', 'POST', {'action': 'sync-stok'})
print('resync stok.json:', r.get('pesan'))

# jadwal balik ke default (bot default + sesuai spesifikasi)
r = web('/api/github', 'POST', {'action': 'save-jadwal', 'aktif': True, 'jam_dasar': ['09:00', '14:00', '19:30'], 'acak_menit': 25})
print('jadwal reset default:', r.get('pesan'), '→ berikutnya:', r.get('jadwal', {}).get('jadwal_berikutnya'))

# riwayat dikosongkan biar bot mulai bersih
gh_tulis('riwayat_post.json', '[]', 'Riwayat post dikosongkan setelah uji integrasi web')

stok = json.loads(gh_baca('stok.json') or '[]')
jadwal = json.loads(gh_baca('jadwal.json') or '{}')
riw = json.loads(gh_baca('riwayat_post.json') or '[]')
prods2 = web('/api/products')['items']
print('cek akhir → stok.json:', len(stok), 'unit | web:', len(prods2), '| sisa unit uji di stok:', sum(1 for x in stok if 'Uji GitHub' in x['merek']))
print('cek akhir → jadwal:', jadwal['jam_dasar'], '±', jadwal['acak_menit'], 'menit, berikutnya', jadwal['jadwal_berikutnya'], '| riwayat:', len(riw), 'entri')
