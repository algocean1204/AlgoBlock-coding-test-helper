// 흐름 시험: 이미지에서 읽은 문제의 그림 — 읽기 결과의 그림 자리를 원본에서 잘라 미리보기에 보이고, 등록하면 문제 화면에도 같은 그림이 보인다.
// 쓰는 법: node figures.mjs <주소> <사진 폴더>   (test_flow.py가 서버를 띄운 뒤 부른다)
// 모델은 부르지 않는다: 읽기(/api/problems/read) 응답을 끼워 넣는다. 이미지는 이 시험이 캔버스로 그린다. 실패하면 사진을 남기고 1로 끝난다.
import { launch } from '../stageshow/scripts/browser.mjs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [base, shots] = process.argv.slice(2)
if (!base || !shots) { console.error('usage: node figures.mjs <url> <screenshot-dir>'); process.exit(2) }
mkdirSync(shots, { recursive: true })

// 400x300 흰 바탕에 파란 사각형(100~300, 100~200). 그림 자리는 그 사각형(0~1000 좌표)
const BOX = [250, 333, 750, 667]
const textOf = (seed) => ['칠한 칸 세기', '', '문제 설명', '격자에 칠한 칸의 수를 return 하도록 solution 함수를 완성해 주세요.', '![그림 1](fig:1)', `위 그림처럼 칠합니다. (${seed})`, '',
  '제한사항', '1 ≤ n ≤ 100', '', '입출력 예', '| n | result |', '| --- | --- |', '| 2 | 4 |', '| 3 | 9 |'].join('\n')

const VIEWPORTS = [{ width: 1366, height: 689 }, { width: 1093, height: 551 }]
const browser = await launch()
let failed = 0

for (const viewport of VIEWPORTS) {
  const tag = `${viewport.width}x${viewport.height}`
  const page = await browser.newPage({ viewport })
  const problems = []
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`) })
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(`${new URL(base).origin}/`) || /^(data|blob|about):/.test(url)) return route.continue()
    problems.push(`external: ${url}`)
    return route.abort()
  })
  let stuck = false
  const need = async (what, fn) => { if (stuck) return; try { await fn() } catch (e) { stuck = true; problems.push(`${what}: ${String(e.message).split('\n')[0]}`) } }
  const must = (ok, why) => { if (!ok) throw new Error(why) }
  /** 그림의 크기와 가운데 점의 색 [너비, 높이, r, g, b] */
  const look = (sel) => page.evaluate(async (sel) => {
    const img = document.querySelector(sel)
    if (!img) return null
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth; c.height = img.naturalHeight
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0)
    return [c.width, c.height, ...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data.slice(0, 3)]
  }, sel)

  await page.goto(`${base}/#/new`)
  await page.route('**/api/problems/read', (route) => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ text: textOf(tag), ocr: false, doubts: [], figures: [{ n: 1, page: 0, box: BOX }] }) }))
  let crop = null
  await need('이미지를 올리고 읽으면 미리보기에 잘라 낸 그림이 보인다', async () => {
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 400; c.height = 300
      const g = c.getContext('2d')
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 400, 300)
      g.fillStyle = '#0000ff'; g.fillRect(100, 100, 200, 100)
      return c.toDataURL('image/png').split(',')[1]
    })
    await page.locator('#new-files').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
    await page.locator('#read-files').click()
    await page.locator('#preview figure.fig img').waitFor({ state: 'visible', timeout: 8000 })
    must(/^data:image\/png/.test(await page.locator('#preview figure.fig img').getAttribute('src')), '미리보기 그림이 잘라 낸 PNG가 아니다')
    crop = await look('#preview figure.fig img')
    must(crop && Math.abs(crop[0] - 206) <= 2 && Math.abs(crop[1] - 105) <= 2, `잘라 낸 크기가 다르다(여백 0.8% 포함): ${crop}`)
    must(crop[2] === 0 && crop[3] === 0 && crop[4] === 255, `그림 가운데가 원본의 파란 사각형이 아니다: ${crop}`)
  })
  await need('등록하면 그림을 함께 보내고 문제 화면에도 같은 그림이 보인다', async () => {
    await page.waitForFunction(() => document.getElementById('new-title').value.trim() === '칠한 칸 세기', null, { timeout: 8000 })
    const sent = page.waitForRequest((r) => r.url().endsWith('/api/problems/new'), { timeout: 8000 })
    await page.locator('#new-submit').click()
    const body = JSON.parse((await sent).postData())
    must(body.figures?.length === 1 && body.figures[0].n === 1 && /^data:image\/png;base64,/.test(body.figures[0].data), `보낸 그림이 다르다: ${JSON.stringify(body.figures?.map((f) => f.n))}`)
    must(body.text.includes('![그림 1](fig:1)'), '저장하는 글에 그림 줄이 없다')
    await page.waitForURL(/#\/p\/u/, { timeout: 8000 })
    const peek = page.locator('#problem-peek')
    if (await peek.isVisible()) await peek.click() // 좁은 창에서는 문제 글이 접혀 있다
    const img = page.locator('#p-text figure.fig img')
    await img.waitFor({ state: 'visible', timeout: 5000 })
    const pid = page.url().split('#/p/')[1]
    must((await img.getAttribute('src')) === `/figure/${pid}/1`, `문제 화면의 그림 주소가 다르다: ${await img.getAttribute('src')}`)
    const shown = await look('#p-text figure.fig img')
    must(JSON.stringify(shown) === JSON.stringify(crop), `저장된 그림이 잘라 낸 것과 다르다: ${shown} / ${crop}`)
    const box = await img.boundingBox(), pane = await page.locator('#p-text').boundingBox()
    must(box && pane && box.width <= pane.width + 1, `그림이 문제 칸을 넘친다 ${JSON.stringify([box, pane])}`)
  })

  await need('잘라 낸 그림이 너무 크면(사진) 줄여서 보내 등록이 막히지 않는다', async () => {
    await page.goto(`${base}/#/new`)
    await page.locator('#new-text').waitFor({ state: 'visible', timeout: 5000 })
    await page.unroute('**/api/problems/read')
    await page.route('**/api/problems/read', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ text: textOf(`${tag} 사진`).replace('칠한 칸 세기', '사진 칸 세기'), ocr: false, doubts: [], figures: [{ n: 1, page: 0, box: [0, 0, 1000, 1000] }] }) }))
    const jpeg = await page.evaluate(() => { // 사진 결(점마다 다른 색): JPEG는 작아도 PNG로 자르면 8MB를 넘는다
      const c = document.createElement('canvas'); c.width = 2400; c.height = 1800
      const g = c.getContext('2d'), pixels = g.createImageData(2400, 1800)
      let seed = 7
      for (let i = 0; i < pixels.data.length; i += 4) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; pixels.data[i] = seed & 255; pixels.data[i + 1] = (seed >> 8) & 255; pixels.data[i + 2] = (seed >> 16) & 255; pixels.data[i + 3] = 255 }
      g.putImageData(pixels, 0, 0)
      return c.toDataURL('image/jpeg', 0.5).split(',')[1]
    })
    const size = Buffer.from(jpeg, 'base64').length
    must(size < 8 * 1024 * 1024, `시험용 사진이 올릴 수 있는 크기를 넘는다: ${size}`)
    await page.locator('#new-files').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') })
    await page.locator('#read-files').click()
    await page.locator('#preview figure.fig img').waitFor({ state: 'visible', timeout: 20000 })
    await page.waitForFunction(() => document.getElementById('new-title').value.trim() === '사진 칸 세기', null, { timeout: 8000 })
    const sent = page.waitForRequest((r) => r.url().endsWith('/api/problems/new'), { timeout: 20000 })
    await page.locator('#new-submit').click()
    const body = JSON.parse((await sent).postData())
    const bytes = Buffer.from(body.figures[0].data.split(',')[1], 'base64').length
    must(bytes <= 7.5 * 1024 * 1024 && bytes > 100000, `보낸 그림 크기가 상한을 넘거나 비었다: ${bytes}`)
    await page.waitForURL(/#\/p\/u/, { timeout: 15000 })
  })

  if (problems.length) {
    failed++
    await page.screenshot({ path: join(shots, `figures-${tag}.png`), fullPage: false }).catch(() => {})
    console.error(`FAIL ${tag}\n  - ${problems.join('\n  - ')}`)
  } else console.log(`ok ${tag}`)
  await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
