"""Uji end-to-end pemicu BOT LOKAL (tanpa GitHub Actions) + sinkron balik dua arah."""
import asyncio
import base64
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta

from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'
REPO = 'andikur01/bot-auto-fb'
BRANCH = 'main'

GT = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('GITHUB_TOKEN='):
        GT = line.strip().split('=', 1)[1]
assert GT

JPEG_1PX = (
    '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/'
    '2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAA'
    'AQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JgggEE5RFBMRMS'
    'o2FqJDZGJVME5QJ1MoTI1OTU5VVFVWV1ZWWFpaXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1f/EABkQAQEAAwEAAAAA'
    'AAAAAAAAAAAECAwQF/8QAJRAAAgEDAwMBAQAAAAAAAAAAAQIDABEEEiExQRNRYXEFIzL/xAAVAQEBAAAAAAAAAAAAAAAAAAABAv/EABQRAQAAAAAAAAAAAAAAAAAA'
    'AAD/2gAMAwEAAhEDEQA/AJQA1QAB/9k='
)


def wib_str(fmt='%Y-%m-%d %H:%M', offset_min=0):
    return (datetime.utcnow() + timedelta(hours=7, minutes=offset_min)).strftime(fmt)


def gh_api(path, method='GET', body=None):
    req = urllib.request.Request(
        f'https://api.github.com{path}',
        method=method,
        headers={'Authorization': f'Bearer {GT}', 'Accept': 'application/vnd.github+json', 'User-Agent': 'uji-bot-lokal'},
        data=json.dumps(body).encode() if body else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, json.load(r) if r.status != 204 else None
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or '{}')


def gh_baca(path):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    if st != 200:
        return None
    return base64.b64decode(d['content']).decode()


def gh_sha(path):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    return d['sha'] if st == 200 else None


def gh_tulis(path, isi_b64, pesan, sha=None):
    st, _ = gh_api(
        f'/repos/{REPO}/contents/{path}',
        method='PUT',
        body={'message': pesan, 'content': isi_b64, 'branch': BRANCH, **({'sha': sha} if sha else {})},
    )
    return st


def gh_hapus(path, pesan):
    sha = gh_sha(path)
    if sha:
        gh_api(f'/repos/{REPO}/contents/{path}', method='DELETE', body={'message': pesan, 'sha': sha, 'branch': BRANCH})


def jadwal_sekarang_cek(nilai):
    """jadwal_berikutnya harus == waktu sekarang WIB (toleransi ±1 menit)."""
    return nilai in (wib_str(offset_min=d) for d in (-1, 0, 1))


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
        await A.goto('http://localhost:3000/#/dasbor/autopost', wait_until='networkidle')
        await A.wait_for_timeout(3500)

        # ============ U1: PANGGIL BOT SEKARANG → jadwal.json = SEKARANG ============
        await A.get_by_role('button', name='Panggil Bot Sekarang (jadwal = sekarang)').click()
        await A.wait_for_timeout(6000)
        jadwal = json.loads(gh_baca('jadwal.json'))
        ok1 = jadwal.get('aktif') is True and jadwal_sekarang_cek(jadwal.get('jadwal_berikutnya', ''))
        print('U1 Panggil Bot Sekarang → aktif:true + jadwal_berikutnya = sekarang:', 'OK' if ok1 else f'GAGAL ({jadwal})')

        # ============ U2: LAPTOP BARU DITAMBAHKAN → PUNCAK STOK + PEMICU ============
        r = await A.evaluate(
            "fetch('/api/products',{method:'POST',headers:{'Content-Type':'application/json'},"
            "body:JSON.stringify({name:'ASUS Uji Bot Lokal 2026',brand:'ASUS',price:7500000,image:'/laptops/msi.jpg',"
            "cpu:'Ryzen 5',ram:'16GB',gpu:'RTX 3050',storage:'512GB SSD',screen:'15.6 FHD',stock:1})}).then(x=>x.json())"
        )
        print('U2-0 laptop baru ditambahkan:', 'OK' if r.get('ok') else f'GAGAL ({r})')
        await A.wait_for_timeout(30000)  # tunggu hook syncProdukBaru
        stok = json.loads(gh_baca('stok.json') or '[]')
        top = stok[0] if stok else {}
        ok2 = top.get('merek') == 'ASUS Uji Bot Lokal 2026' and top.get('status_fb') == 'belum' and top.get('foto', '').startswith('images/')
        jadwal2 = json.loads(gh_baca('jadwal.json'))
        ok2b = jadwal2.get('aktif') is True and jadwal_sekarang_cek(jadwal2.get('jadwal_berikutnya', ''))
        print('U2 laptop baru di PUNCAK stok.json (status belum, foto images/):', 'OK' if ok2 else f'GAGAL ({top})')
        print('U2b pemicu bot lokal ikut jalan (jadwal = sekarang):', 'OK' if ok2b else f'GAGAL ({jadwal2})')

        # ============ U3: TOMBOL "Posting ke FB Sekarang" DI KARTU → UNIT LAMA KE PUNCAK ============
        prods = await A.evaluate("fetch('/api/products').then(x=>x.json()).then(d=>d.items)")
        unit_lama = [p for p in prods if p['name'] != 'ASUS Uji Bot Lokal 2026'][0]
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(3500)
        await A.locator(f'[aria-label="Posting ke FB Sekarang: {unit_lama["name"]}"]').click()
        await A.wait_for_timeout(12000)
        stok3 = json.loads(gh_baca('stok.json') or '[]')
        jadwal3 = json.loads(gh_baca('jadwal.json') or '{}')
        ok3 = stok3 and stok3[0].get('merek') == unit_lama['name'] and stok3[0].get('status_fb') == 'belum'
        ok3b = jadwal3.get('aktif') is True and jadwal_sekarang_cek(jadwal3.get('jadwal_berikutnya', ''))
        print('U3 tombol kartu → unit lama pindah ke PUNCAK + status belum:', 'OK' if ok3 else f'GAGAL ({stok3[0] if stok3 else None})')
        print('U3b jadwal.json = sekarang lagi:', 'OK' if ok3b else f'GAGAL ({jadwal3})')

        # ============ U4: SINKRON BALIK — UNIT + GAMBAR DARI GITHUB → WEB ============
        # bot/sumber lain menulis unit baru ke stok.json + foto di images/
        gh_tulis('images/uji-tarik.jpg', JPEG_1PX, 'Uji: foto unit tarik', None)
        fake = {
            'id': 'uji-tarik-001',
            'merek': 'Laptop Uji Tarik GitHub',
            'spek': 'CPU i3-1115G4, RAM 4GB, GPU Intel UHD, Storage 256GB SSD, Layar 14 HD',
            'harga': '2500000',
            'minus': 'uji sinkron balik',
            'foto': 'images/uji-tarik.jpg',
            'status_fb': 'belum',
            'waktu_post_fb': '',
        }
        stok4 = json.loads(gh_baca('stok.json') or '[]')
        gh_tulis('stok.json', base64.b64encode(json.dumps([fake] + stok4, indent=2).encode()).decode(), 'Uji: unit tarik dari sumber GitHub', gh_sha('stok.json'))
        print('U4-0 unit uji + foto ditulis ke GitHub oleh "sumber lain": OK')

        ditemukan = None
        for _ in range(10):
            await A.wait_for_timeout(5000)
            prods4 = await A.evaluate("fetch('/api/products').then(x=>x.json()).then(d=>d.items)")
            cocok = [p for p in prods4 if p['name'] == 'Laptop Uji Tarik GitHub']
            if cocok:
                ditemukan = cocok[0]
                break
        ok4 = bool(ditemukan) and str(ditemukan.get('image', '')).startswith('data:image')
        print('U4 web menarik unit dari GitHub otomatis (≤35 detik):', 'OK' if ditemukan else 'GAGAL')
        print('U4b gambar diunduh dari folder images/ → data URL:', 'OK' if ok4 else f'GAGAL ({(ditemukan or {}).get("image", "")[:40]})')

        # ============ U5: TOAST HIJAU MASIH JALAN ============
        riw = json.loads(gh_baca('riwayat_post.json') or '[]')
        entri = [{
            'id': str(int(time.time())),
            'waktu': wib_str('%Y-%m-%d %H:%M:%S'),
            'unit_id': 'uji-tarik-001',
            'merek': 'Laptop Uji Tarik GitHub',
            'judul_post': 'Laptop uji tayang',
            'harga': 2500000,
            'status': 'berhasil',
            'jadwal_berikutnya': jadwal3.get('jadwal_berikutnya', ''),
        }]
        gh_tulis('riwayat_post.json', base64.b64encode(json.dumps([entri] + riw, indent=2).encode()).decode(), 'Uji: entri riwayat', gh_sha('riwayat_post.json'))
        toast = 0
        for _ in range(10):
            await A.wait_for_timeout(5000)
            toast = await A.get_by_text('Berhasil Post ke Facebook Marketplace').count()
            if toast:
                break
        print('U5 toast hijau "Berhasil Post" otomatis (poll 30 detik):', 'OK' if toast else 'GAGAL')

        # ============ BERSIH-BERSIH TOTAL ============
        await A.evaluate("fetch('/api/products').then(x=>x.json()).then(async d=>{for (const p of d.items.filter(x=>x.name==='Laptop Uji Tarik GitHub'||x.name==='ASUS Uji Bot Lokal 2026')) await fetch('/api/products/'+p.id,{method:'DELETE'})})")
        await A.wait_for_timeout(3000)
        rr = await A.evaluate("fetch('/api/github',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'sync-stok'})}).then(x=>x.json())")
        rj = await A.evaluate("fetch('/api/github',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save-jadwal',aktif:true,jam_dasar:['09:00','14:00','19:30'],acak_menit:25})}).then(x=>x.json())")
        gh_tulis('riwayat_post.json', base64.b64encode(b'[]').decode(), 'Riwayat dikosongkan setelah uji', gh_sha('riwayat_post.json'))
        gh_hapus('images/uji-tarik.jpg', 'Uji selesai: hapus foto uji')
        await A.wait_for_timeout(4000)
        stok_akhir = json.loads(gh_baca('stok.json') or '[]')
        prods_akhir = await A.evaluate("fetch('/api/products').then(x=>x.json()).then(d=>d.items)")
        sisa = [p['name'] for p in prods_akhir if 'Uji' in p['name']]
        foto_ok = all(x['foto'].startswith('images/') or x['foto'].startswith('http') for x in stok_akhir)
        print('BERSIH → stok.json == katalog web:', 'OK' if len(stok_akhir) == len(prods_akhir) else f'GAGAL ({len(stok_akhir)} vs {len(prods_akhir)})', '| sisa unit uji:', 'TIDAK ADA' if not sisa else sisa)
        print('BERSIH → foto semua images/ atau URL:', 'OK' if foto_ok else 'GAGAL', '| jadwal reset:', rj.get('pesan', '')[:40], '| riwayat kosong:', json.loads(gh_baca('riwayat_post.json') or '[1]') == [])

        await browser.close()


asyncio.run(main())
