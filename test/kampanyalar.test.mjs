import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// MG-WEB-1 / MG-WEB-2 / MG-WEB-3 (D14 §3.9.4 (b)) — üretilmiş docs/ üstünde ölçer.
// Eşleştirme kuralı E2E-162'nin AASA ölçümüyle aynıdır (`*` sıfır+ karakter, `?` tek karakter, ilk eşleşen karar verir).
const KOK = join(dirname(fileURLToPath(import.meta.url)), '..')
const oku = (g) => readFileSync(join(KOK, 'docs', g), 'utf8')

const desen = (d) => new RegExp('^' + [...d].map((c) => (c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.+^${}()|[\]\\]/g, '\\$&'))).join('') + '$')
const detay = JSON.parse(oku('.well-known/apple-app-site-association')).applinks.details
const kapsar = (yol) => detay.some((d) => d.components.some((k) => desen(k['/']).test(yol) && !k.exclude))

test('AASA: appIDs değişmedi, tek öğe', () => {
  assert.equal(detay.length, 1)
  assert.deepEqual(detay[0].appIDs, ['8AH2DMGQJG.com.firsatci.app.ios'])
})

test('AASA: /esnaf/<kod> ve /kampanyalar (sorgu koşulsuz → ?sektor=… dahil) uygulamaya verilir', () => {
  assert.ok(kapsar('/esnaf/ABCD2345'))
  assert.ok(kapsar('/kampanyalar'))
  assert.ok(detay[0].components.every((k) => Object.keys(k).join() === '/'), "'?' koşulu yok")
})

test('AASA: öteki yollar tarayıcıda kalır', () => {
  for (const yol of ['/', '/gizlilik/', '/kosullar/', '/hesap-silme/', '/privacy/', '/kampanya', '/kampanyalar/xyz', '/esnaf']) {
    assert.ok(!kapsar(yol), `${yol} uygulamaya verilmemeli`)
  }
})

test('assetlinks.json aynen korunur (MG-WEB-2)', () => {
  const al = JSON.parse(oku('.well-known/assetlinks.json'))
  assert.deepEqual(al, [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.firsatci299',
      sha256_cert_fingerprints: ['FB:E6:20:D6:4A:F6:8B:36:F4:44:B8:A4:86:92:21:F0:82:91:59:29:10:0F:94:18:F8:B2:0E:07:41:0C:D2:24'],
    },
  }])
})

test('/kampanyalar sayfası: dizin değil dosya (yönlendirmesiz), iki mağaza bağlantısı', () => {
  assert.ok(existsSync(join(KOK, 'docs', 'kampanyalar.html')))
  assert.ok(!existsSync(join(KOK, 'docs', 'kampanyalar')), 'docs/kampanyalar/ olsaydı /kampanyalar 301 alırdı')
  const h = oku('kampanyalar.html')
  assert.ok(h.includes('href="https://apps.apple.com/app/id6759678548"'))
  assert.ok(h.includes('href="https://play.google.com/store/apps/details?id=com.firsatci299"'))
  assert.ok(h.includes('<h1>Fırsatçı</h1>'))
  assert.ok(h.includes('Kategorideki banka ve mağaza kampanyalarını Fırsatçı uygulamasında gör.'))
})

test('/kampanyalar sayfası: betik, form, dış kaynak, yönlendirme, kategori yok', () => {
  const h = oku('kampanyalar.html')
  assert.doesNotMatch(h, /<script|<form|<iframe|<img|http-equiv="refresh"|sektor|cookie/i)
  assert.doesNotMatch(h, /<link[^>]*rel="(?:preload|prefetch|preconnect)"/)
})

test('Mevcut sayfalar kampanyalar sayfasına bağlanmaz (menü değişmez)', () => {
  for (const g of ['index.html', 'gizlilik/index.html', 'kosullar/index.html', 'hesap-silme/index.html', '404.html']) {
    assert.doesNotMatch(oku(g), /href="[^"]*\/kampanyalar|firsatci\.app\/kampanyalar/, g)
  }
})
