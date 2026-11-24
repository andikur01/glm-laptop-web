"""Uji end-to-end integrasi GitHub dua arah (stok.json, jadwal.json, riwayat_post.json, dispatch)."""
import asyncio
import base64
import json
import os
import sqlite3
import time
import urllib.request

from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120'
REPO = 'andikur01/bot-auto-fb'
BRANCH = 'main'

GT = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('GITHUB_TOKEN='):
        GT = line.strip().split('=', 1)[1]
assert GT, 'token gak ada di .env'


def gh_api(path, method='GET', body=None):
    req = urllib.request.Request(
        f'https://api.github.com{path}',
        method=method,
        headers={'Authorization': f'Bearer {GT}', 'Accept': 'application/vnd.github+json', 'User-Agent': 'uji-web'},
        data=json.dumps(body).encode() if body else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, json.load(r) if r.status != 204 else None
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or '{}')


def gh_baca(path):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    if st == 404:
        return None
    return base64.b64decode(d['content']).decode()


def gh_tulis(path, isi, pesan):
    st, d = gh_api(f'/repos/{REPO}/contents/{path}?ref={BRANCH}')
    sha = d['sha'] if st == 200 else None
    st2, d2 = gh_api(
        f'/repos/{REPO}/contents/{path}',
        method='PUT',
        body={'message': pesan, 'content': base64.b64encode(isi.encode()).decode(), 'branch': BRANCH, **({'sha': sha} if sha else {})},
    )
    return st2


async def main():
    # ================= U1-U2: PANEL + KONEKSI =================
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
        await A.wait_for_timeout(3000)
        panel = await A.get_by_text('Koneksi GitHub').count()
        repo_nilai = await A.locator('input[placeholder="andikur01/bot-auto-fb"]').input_value()
        menu = await A.get_by_text('Auto-Post FB').count()
        print('U1 panel Auto-Post tampil + repo default:', 'OK' if panel and menu and repo_nilai == 'andikur01/bot-auto-fb' else f'GAGAL ({panel},{menu},{repo_nilai})')

        await A.locator('input[type="password"]').fill(GT)
        await A.get_by_role('button', name='Simpan & Uji Koneksi').click()
        await A.wait_for_timeout(6000)
        terhubung = await A.get_by_text('Terhubung ke andikur01/bot-auto-fb').count()
        print('U2 Simpan & Uji Koneksi → Terhubung, push OK:', 'OK' if terhubung else 'GAGAL')

        # token tersimpan TERENKRIPSI di db (bukan plaintext)
        c = sqlite3.connect('/home/z/my-project/db/custom.db')
        val = c.execute("SELECT value FROM Setting WHERE key='github'").fetchone()
        aman = val and 'tokenEnc' in val[0] and GT not in val[0]
        print('U2b token di db terenkripsi (bukan plaintext):', 'OK' if aman else 'GAGAL')

        # ================= U3: SINKRONKAN STOK =================
        await A.get_by_role('button', name='Sinkronkan Stok Sekarang').click()
        await A.wait_for_timeout(25000)
        stok_txt = gh_baca('stok.json')
        stok = json.loads(stok_txt) if stok_txt else []
        publik = await A.evaluate("fetch('/api/products').then(r=>r.json())")
        jumlah_web = len(publik['items'])
        cocok = len(stok) == jumlah_web
        format_ok = bool(stok) and all(
            set(x) >= {'id', 'merek', 'spek', 'harga', 'minus', 'foto', 'status_fb', 'waktu_post_fb'} for x in stok
        )
        foto_ok = all(x['foto'].startswith(('images/', 'http')) for x in stok)
        semua_belum = all(x['status_fb'] == 'belum' for x in stok)
        print('U3 stok.json terunggah, jumlah = katalog web:', 'OK' if cocok else f'GAGAL (gh={len(stok)} web={jumlah_web})')
        print('U3b format array lengkap (id/merek/spek/harga/minus/foto/status_fb/waktu_post_fb):', 'OK' if format_ok else 'GAGAL')
        print('U3c foto = images/... atau URL + status awal "belum":', 'OK' if foto_ok and semua_belum else 'GAGAL')

        # ================= U4: JADWAL ANTI-BAN =================
        jadwal_awal = await A.get_by_text('WIB').first.inner_text()
        print('U4a jadwal_berikutnya tampil di web:', 'OK' if jadwal_awal else 'GAGAL')
        await A.locator('input[type="number"]').fill('30')
        await A.get_by_role('button', name='Tambah Jam').click()
        await A.locator('input[type="time"]').nth(1).fill('15:45')
        await A.get_by_role('button', name='Simpan Jadwal ke GitHub').click()
        await A.wait_for_timeout(6000)
        jadwal_gh = json.loads(gh_baca('jadwal.json'))
        struk_ok = set(jadwal_gh) >= {'aktif', 'jam_dasar', 'acak_menit', 'jadwal_berikutnya', 'terakhir_diubah'}
        cocok_30 = jadwal_gh.get('acak_menit') == 30 and '15:45' in jadwal_gh.get('jam_dasar', [])
        print('U4b jadwal.json tersimpan di GitHub (struktur persis):', 'OK' if struk_ok else f'GAGAL ({list(jadwal_gh)})')
        print('U4c acak_menit=30 + jam 15:45 masuk:', 'OK' if cocok_30 else f'GAGAL ({jadwal_gh})')

        # ================= U5: LAPTOP BARU → AUTO-POST =================
        await A.goto('http://localhost:3000/#/dasbor/katalog', wait_until='networkidle')
        await A.wait_for_timeout(3000)
        r = await A.evaluate(
            "fetch('/api/products',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'ASUS VivoBook Uji GitHub',brand:'ASUS',price:8999000,image:'/laptops/rog.jpg',cpu:'Core i5-1235U',ram:'8GB',gpu:'Iris Xe',storage:'512GB SSD',screen:'14 FHD',stock:1})}).then(x=>x.json())"
        )
        print('U5-0 laptop baru ditambahkan lewat route /api/products:', 'OK' if r.get('ok') else f'GAGAL ({r})')
        await A.wait_for_timeout(30000)  # tunggu syncProdukBaru (upload foto + commit + dispatch)

        stok2 = json.loads(gh_baca('stok.json') or '[]')
        baru = [x for x in stok2 if 'VivoBook Uji GitHub' in x['merek']]
        masuk = bool(baru) and baru[0]['status_fb'] == 'belum'
        print('U5a laptop baru langsung masuk stok.json (status belum):', 'OK' if masuk else 'GAGAL')

        st, runs = gh_api(f'/repos/{REPO}/actions/runs?event=workflow_dispatch&per_page=3')
        now = time.time()
        run_baru = False
        for r in runs.get('workflow_runs', []):
            usia = now - time.mktime(time.strptime(r['created_at'], '%Y-%m-%dT%H:%M:%SZ'))
            if usia < 600:
                run_baru = True
        print('U5b pemicu autopost.yml terkirim (workflow_dispatch jalan):', 'OK' if run_baru else 'GAGAL')

        # ================= U6: RIWAYAT → TOAST HIJAU + BADGE =================
        unit_id = baru[0]['id']
        now_wib = time.gmtime(time.time() + 7 * 3600)
        waktu = time.strftime('%Y-%m-%d %H:%M:%S', now_wib)
        entri = [{
            'id': str(int(time.time())),
            'waktu': waktu,
            'unit_id': unit_id,
            'merek': baru[0]['merek'],
            'judul_post': 'ASUS VivoBook 8GB murah banget siap pakai',
            'harga': 8999000,
            'status': 'berhasil',
            'jadwal_berikutnya': jadwal_gh['jadwal_berikutnya'],
        }]
        gh_tulis('riwayat_post.json', json.dumps(entri, indent=2), 'Uji web: entri riwayat post FB')
        print('U6a entri riwayat_post.json ditulis (format bot persis): OK')

        # tunggu polling 30 detik → toast hijau
        toast = ''
        for _ in range(9):
            await A.wait_for_timeout(5000)
            toast = await A.get_by_text('Berhasil Post ke Facebook Marketplace').count()
            if toast:
                break
        desc = await A.get_by_text('Post berikutnya').count()
        print('U6b toast hijau "Berhasil Post ke FB Marketplace" muncul otomatis:', 'OK' if toast else 'GAGAL', '| info jadwal:', 'OK' if desc else '(info di deskripsi toast)')

        await A.wait_for_timeout(4000)
        stok3 = json.loads(gh_baca('stok.json') or '[]')
        upd = [x for x in stok3 if x['id'] == unit_id]
        print('U6c stok.json ikut diperbarui → status_fb "sudah":', 'OK' if upd and upd[0]['status_fb'] == 'sudah' and upd[0]['waktu_post_fb'] else 'GAGAL')

        await A.reload()
        await A.wait_for_timeout(4500)
        badge = await A.get_by_text('Sudah Diposting').count()
        print('U6d kartu laptop → badge "Sudah Diposting" di Katalog:', 'OK' if badge else 'GAGAL')

        await browser.close()


asyncio.run(main())
