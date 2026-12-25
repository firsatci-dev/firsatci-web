import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Ana sayfayı geçici klasörde derler (depodaki docs/ değişmez). Öteki kaynaklar
 *  bilerek yok: derleme onları hata sayar, index.html yine üretilir. */
function derleAnaSayfa (indexMetni) {
  const gecici = mkdtempSync(join(tmpdir(), 'firsatci-web-'))
  try {
    cpSync(join(KOK, 'build.mjs'), join(gecici, 'build.mjs'))
    cpSync(join(KOK, 'assets'), join(gecici, 'assets'), { recursive: true })
    writeFileSync(join(gecici, 'index.md'), indexMetni)
    spawnSync(process.execPath, [join(gecici, 'build.mjs')], { env: { ...process.env, FIRSATCI_WEB_MD: gecici } })
    return readFileSync(join(gecici, 'docs', 'index.html'), 'utf8')
  } finally {
    rmSync(gecici, { recursive: true, force: true })
  }
}

const magazaListesi = (html) => html.match(/<ul class="magazalar">.*?<\/ul>/s)[0]

test('İndir: bağlantılı madde mağaza düğmesi olur, "Yakında" yok', () => {
  const liste = magazaListesi(derleAnaSayfa('## İndir\n\n- [App Store](https://apps.apple.com/app/id1)\n'))
  assert.equal(liste, '<ul class="magazalar"><li><a class="magaza" href="https://apps.apple.com/app/id1">'
    + '<span class="magaza-ad">App Store</span></a></li></ul>')
})

test('İndir: işaretli madde eskisi gibi "Yakında" verir', () => {
  const liste = magazaListesi(derleAnaSayfa('## İndir\n\n- [DOLDURULACAK: App Store bağlantısı]\n'))
  assert.match(liste, /aria-disabled="true"><span class="magaza-ad">App Store<\/span><span class="magaza-not">Yakında</)
  assert.doesNotMatch(liste, /<a class="magaza"/)
})
