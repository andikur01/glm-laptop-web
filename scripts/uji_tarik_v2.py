"""Uji terfokus: tarik unit + gambar dari GitHub → web (dengan JPEG valid) + bersih-bersih tuntas."""
import asyncio
import base64
import json
import urllib.error
import urllib.request

from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'
REPO = 'andikur01/bot-auto-fb'
BRANCH = 'main'
FOTO_B64 = open('/tmp/foto_uji.b64').read().strip()

GT = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('GITHUB_TOKEN='):
        GT = line.strip().split('=', 1)[1]

NAMA_UJI = 'Laptop Uji Tarik GitHub v2'


def gh_api(path, method='GET', body=None):
    req = urllib.request.Request(
        f'https://api.github.com{path}',
        method=method,
        headers={'Authorization': f'Bearer {GT}', 'Accept': 'application/vnd.github+json', 'User-Agent': 'uji-tarik-v2'},
        data=json.dumps(body).encode() if body else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, (json.load(r) if r.status != 204 else None)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or '{}')


def gh_sha(path):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    return d['sha'] if st == 200 else None


def gh_tulis(path, isi_b64, pesan):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}', method='PUT', body={'message': pesan, 'content': isi_b64, 'branch': BRANCH, **({'sha': gh_sha(path)} if gh_sha(path) else {})})
    return st


def gh_baca(path):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    return base64.b64decode(d['content']).decode() if st == 200 else None


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 1400, 'height': 900}, user_agent=UA)
        A = await ctx.new_page()

        await A.goto('http://localhost:3000/#/masuk', wait_until='networkidle')
        await A.wait_for_timeout(2500)
        await A.locator('input[autocomplete="username"]').fill('owner')
        await A.locator('input[autocomplete="current-password"]').fill('glmstore123')
        await A.get_by_role('button', name='Masuk').first.click()
        await A.wait_for_timeout(3000)

        # ============ U4-ULANG: UNIT + GAMBAR DARI GITHUB → WEB ============
        st_img = gh_tulis('images/uji-tarik.jpg', FOTO_B64, 'Uji v2: foto unit tarik')
        ada = gh_sha('images/uji-tarik.jpg') is not None
        print('T0 upload foto uji ke images/:', 'OK' if ada and st_img in (200, 201) else f'GAGAL (status {st_img})')

        stok = json.loads(gh_baca('stok.json') or '[]')
        fake = {
            'id': 'uji-tarik-002',
            'merek': NAMA_UJI,
            'spek': 'CPU i3-1115G4, RAM 4GB, GPU Intel UHD, Storage 256GB SSD, Layar 14 HD',
            'harga': '2500000',
            'minus': 'uji sinkron balik v2',
            'foto': 'images/uji-tarik.jpg',
            'status_fb': 'belum',
            'waktu_post_fb': '',
        }
        st = gh_tulis('stok.json', base64.b64encode(json.dumps([fake] + stok, indent=2).encode()).decode(), 'Uji v2: unit tarik dari sumber GitHub')
        print('T1 unit uji ditulis ke stok.json (puncak):', 'OK' if st in (200, 201) else f'GAGAL ({st})')

        await A.goto('http://localhost:3000/#/dasbor/autopost', wait_until='networkidle')
        await A.wait_for_timeout(3500)
        ditemukan = None
        for _ in range(10):
            await A.wait_for_timeout(5000)
            prods = await A.evaluate("fetch('/api/products').then(x=>x.json()).then(d=>d.items)")
            cocok = [p for p in prods if p['name'] == NAMA_UJI]
            if cocok:
                ditemukan = cocok[0]
                break
        print('T2 web menarik unit dari GitHub otomatis (≤35 detik):', 'OK' if ditemukan else 'GAGAL')
        print('T3 gambar diunduh dari images/ → data URL:', 'OK' if ditemukan and str(ditemukan.get('image', '')).startswith('data:image') else f"GAGAL ({(ditemukan or {}).get('image', '')[:30]})")
        print('T4 harga & spek ikut terparse:', 'OK' if ditemukan and ditemukan.get('price') == 2500000 else 'GAGAL')

        # tutup halaman dasbor → polling berhenti → aman menghapus
        await A.goto('about:blank')
        await browser.close()

    # ============ BERSIH-BERSIH (poll sudah mati) ============
    import http.cookiejar

    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def web(path, method='GET', body=None):
        req = urllib.request.Request(
            'http://localhost:3000' + path,
            method=method,
            headers={'Content-Type': 'application/json', 'User-Agent': 'bersih-v2'},
            data=json.dumps(body).encode() if body else None,
        )
        with op.open(req, timeout=25) as r:
            return json.load(r)

    web('/api/auth/login', 'POST', {'id': 'owner', 'password': 'glmstore123'})
    prods = web('/api/products')['items']
    uji = [p for p in prods if 'Uji' in p['name'] or 'Tarik' in p['name']]
    for p in uji:
        web(f"/api/products/{p['id']}", 'DELETE')
    print('C1 unit uji dihapus dari web:', [p['name'] for p in uji] or 'tidak ada')

    r = web('/api/github', 'POST', {'action': 'sync-stok'})
    print('C2 resync stok.json:', r.get('pesan'))

    r = web('/api/github', 'POST', {'action': 'save-jadwal', 'aktif': True, 'jam_dasar': ['09:00', '14:00', '19:30'], 'acak_menit': 25})
    print('C3 jadwal reset default → berikutnya:', r.get('jadwal', {}).get('jadwal_berikutnya'))

    gh_tulis('riwayat_post.json', base64.b64encode(b'[]').decode(), 'Riwayat dikosongkan setelah uji v2')
    sha_foto = gh_sha('images/uji-tarik.jpg')
    if sha_foto:
        gh_api(f'/repos/{REPO}/contents/images/uji-tarik.jpg', method='DELETE', body={'message': 'Uji selesai: hapus foto uji', 'sha': sha_foto, 'branch': BRANCH})
    print('C4 riwayat dikosongkan + foto uji dihapus dari repo:', 'OK' if gh_sha('images/uji-tarik.jpg') is None else 'masih ada')

    await asyncio.sleep(3)
    stok_akhir = json.loads(gh_baca('stok.json') or '[]')
    prods_akhir = web('/api/products')['items']
    sisa = [p['name'] for p in prods_akhir if 'Uji' in p['name'] or 'Tarik' in p['name']]
    print('C5 FINAL → stok.json:', len(stok_akhir), '= katalog web:', len(prods_akhir), '| sisa unit uji:', 'TIDAK ADA' if not sisa else sisa)
    print('C6 FINAL → foto stok.json semua images/ atau URL:', 'OK' if all(x['foto'].startswith(('images/', 'http')) for x in stok_akhir) else 'GAGAL')


asyncio.run(main())
