#!/usr/bin/env node
/**
 * docs/ için yerel önizleme sunucusu — bağımlılık yok.
 *
 *   node sunucu.mjs            # http://localhost:8000 adresinde yayınlar
 *   node sunucu.mjs --kontrol  # sunucuyu açar, adresleri ister, raporlar, kapanır
 *   PORT=9000 node sunucu.mjs
 *
 * GitHub Pages gibi davranır: /gizlilik → /gizlilik/ → /gizlilik/index.html.
 */

import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, dirname, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const KOK = join(dirname(fileURLToPath(import.meta.url)), 'docs')
const PORT = Number(process.env.PORT || 8000)

const TURLER = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '':'text/plain; charset=utf-8',
}

const sunucu = createServer((istek, yanit) => {
  const yol = decodeURIComponent(new URL(istek.url, 'http://localhost').pathname)
  const guvenli = normalize(yol).replace(/^(\.\.[/\\])+/, '')
  let dosya = join(KOK, guvenli)

  if (existsSync(dosya) && statSync(dosya).isDirectory()) {
    if (!yol.endsWith('/')) {
      yanit.writeHead(301, { Location: yol + '/' }).end()
      return
    }
    dosya = join(dosya, 'index.html')
  } else if (!existsSync(dosya) && existsSync(dosya + '/index.html')) {
    yanit.writeHead(301, { Location: yol + '/' }).end()
    return
  } else if (!existsSync(dosya) && !extname(dosya) && existsSync(dosya + '.html')) {
    dosya += '.html' // /kampanyalar → kampanyalar.html (yönlendirmesiz 200)
  }

  if (!existsSync(dosya) || !statSync(dosya).isFile()) {
    // GitHub Pages gibi: bilinmeyen yola docs/404.html, durum kodu 404.
    const yedek = join(KOK, '404.html')
    yanit.writeHead(404, { 'Content-Type': TURLER['.html'] })
      .end(existsSync(yedek) ? readFileSync(yedek)
        : '<!doctype html><meta charset="utf-8"><p>404 — sayfa yok')
    return
  }
  yanit.writeHead(200, { 'Content-Type': TURLER[extname(dosya)] || TURLER[''] })
    .end(readFileSync(dosya))
})

const ADRESLER = ['/', '/gizlilik/', '/kosullar/', '/hesap-silme/',
  '/privacy/', '/terms/', '/delete-account/']

if (process.argv.includes('--kontrol')) {
  sunucu.listen(PORT, async () => {
    let hata = 0
    console.log(`docs/ → http://localhost:${PORT}\n`)
    for (const adres of ADRESLER) {
      const y = await fetch(`http://localhost:${PORT}${adres}`)
      const govde = await y.text()
      const baslik = (govde.match(/<title>(.*?)<\/title>/) || [, '—'])[1]
      const iyi = y.status === 200 && govde.includes('<!DOCTYPE html>')
      if (!iyi) hata++
      console.log(`  ${iyi ? '✓' : '✗'} ${adres.padEnd(17)} ${y.status}  `
        + `${String(govde.length).padStart(6)} bayt  ${baslik}`)
    }
    // yönlendirmesiz /gizlilik (uzantısız adres) da çalışmalı
    const y = await fetch(`http://localhost:${PORT}/gizlilik`, { redirect: 'manual' })
    const iyi = y.status === 301 && y.headers.get('location') === '/gizlilik/'
    if (!iyi) hata++
    console.log(`  ${iyi ? '✓' : '✗'} /gizlilik         ${y.status} → `
      + `${y.headers.get('location')}`)
    // /esnaf/<kod>: Pages gibi 404.html (tek şablon); doğrulama dosyaları 200 + geçerli JSON
    for (const adres of ['/esnaf/K7M2PQ4X', '/esnaf/k7m2-pq4x/', '/esnaf/', '/esnaf/GECERSIZ!', '/olmayan-sayfa']) {
      const e = await fetch(`http://localhost:${PORT}${adres}`)
      const govde = await e.text()
      const iyi = e.status === 404 && govde.includes('id="esnaf"')
        && /<meta name="robots" content="noindex/.test(govde)
      if (!iyi) hata++
      console.log(`  ${iyi ? '✓' : '✗'} ${adres.padEnd(22)} ${e.status}  404.html şablonu, noindex`)
    }
    for (const adres of ['/.well-known/apple-app-site-association', '/.well-known/assetlinks.json']) {
      const e = await fetch(`http://localhost:${PORT}${adres}`)
      const govde = await e.text()
      let json = false
      try { JSON.parse(govde); json = true } catch { /* geçersiz */ }
      const iyi = e.status === 200 && json
      if (!iyi) hata++
      console.log(`  ${iyi ? '✓' : '✗'} ${adres.padEnd(42)} ${e.status}  ${e.headers.get('content-type')}  JSON=${json}`)
    }
    // /kampanyalar (MG-DB-10): sorgu ne olursa olsun 200, yönlendirmesiz, aynı gövde, iki mağaza bağlantısı
    const kGovdeler = []
    for (const adres of ['/kampanyalar', '/kampanyalar?sektor=5411', '/kampanyalar?sektor=XX']) {
      const k = await fetch(`http://localhost:${PORT}${adres}`, { redirect: 'manual' })
      const g = await k.text()
      kGovdeler.push(g)
      const iyi = k.status === 200 && /^text\/html/.test(k.headers.get('content-type') || '')
        && g.includes('apps.apple.com/app/id6759678548')
        && g.includes('play.google.com/store/apps/details?id=com.firsatci299')
        && g === kGovdeler[0]
      if (!iyi) hata++
      console.log(`  ${iyi ? '✓' : '✗'} ${adres.padEnd(24)} ${k.status}  ${g.length} bayt  yönlendirmesiz, aynı sayfa`)
    }
    // app-ads.txt: kökte, 200, düz metin, tek satır
    const a = await fetch(`http://localhost:${PORT}/app-ads.txt`)
    const aGovde = await a.text()
    const aTur = a.headers.get('content-type') || ''
    const aIyi = a.status === 200 && /^text\/plain/.test(aTur)
      && aGovde === 'google.com, pub-9907183381623414, DIRECT, f08c47fec0942fa0\n'
    if (!aIyi) hata++
    console.log(`  ${aIyi ? '✓' : '✗'} /app-ads.txt${' '.repeat(10)} ${a.status}  ${aTur}  ${aGovde.length} bayt`)
    sunucu.close()
    process.exit(hata ? 1 : 0)
  })
} else {
  sunucu.listen(PORT, () => {
    console.log(`docs/ → http://localhost:${PORT}`)
    for (const adres of ADRESLER) console.log(`   http://localhost:${PORT}${adres}`)
  })
}
