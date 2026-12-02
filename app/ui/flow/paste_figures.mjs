// 흐름 시험: 웹 페이지를 복사해 붙여 넣을 때 그림도 함께 넣는다 — 본문의 그림은 그 자리에 그림 줄로 남고(아이콘·메뉴 그림은 빠진다),
// 웹 주소의 그림은 서버가 받고(이 화면은 다른 사이트를 부르지 않는다) 받지 못한 그림은 자리 표시로 남는다. 등록·수정 뒤 문제 화면에도 같은 그림이 보인다.
// 쓰는 법: node paste_figures.mjs <주소> <사진 폴더>   (test_flow.py가 서버를 띄운 뒤 부른다)
// 모델·네트워크는 쓰지 않는다: 서버의 그림 받기는 한 주소만 응답을 끼워 넣고, 나머지는 실제 서버가 거절한다(문서용 주소). 실패하면 사진을 남기고 1로 끝난다.
import { launch } from '../stageshow/scripts/browser.mjs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [base, shots] = process.argv.slice(2)
if (!base || !shots) { console.error('usage: node paste_figures.mjs <url> <screenshot-dir>'); process.exit(2) }
mkdirSync(shots, { recursive: true })

const REMOTE = 'https://example.com/board.png' // 서버의 그림 받기를 끼워 넣는 주소(실제로 부르지 않는다)
const BLOCKED = 'http://203.0.113.9/board.png' // 문서용 주소: 서버가 내부·예약 주소로 거절한다
const page_html = (seed, green) => `<nav><img src="https://example.com/logo.png"> 홈 · 문제 목록</nav><article><h1>칠한 칸 세기</h1><h2>문제 설명</h2>
<p>격자에 칠한 칸의 수를 return 하도록 solution 함수를 완성해 주세요.</p><img src="${REMOTE}" width="300" height="200">
<p>위 그림처럼 칠합니다.</p><picture><source srcset="x.webp"><img src="${green}"></picture><p>아래는 받지 못하는 그림입니다.</p>
<img src="${BLOCKED}"><p>아이콘 <img src="https://example.com/icon.png" width="16" height="16"> 은 뺍니다. (${seed})</p>
<div style="display:none"><img src="https://example.com/hidden.png"></div><img src="https://example.com/pixel.gif" width="0" height="0">
<h2>제한사항</h2><ul><li>1 ≤ n ≤ 100</li></ul><h2>입출력 예</h2><table><tr><th>n</th><th>result</th></tr><tr><td>2</td><td>4</td></tr><tr><td>3</td><td>9</td></tr></table></article>`
const PLAIN = '칠한 칸 세기\n격자에 칠한 칸의 수를 return 하도록 solution 함수를 완성해 주세요.'

const VIEWPORTS = [{ width: 1366, height: 689 }, { width: 1093, height: 551 }]
const browser = await launch()
let failed = 0

for (const viewport of VIEWPORTS) {
  const tag = `${viewport.width}x${viewport.height}`
  const page = await browser.newPage({ viewport })
  const problems = []
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 400/.test(m.text())) problems.push(`console: ${m.text()}`) }) // 거절한 그림 받기(400)는 예상한 것
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(`${new URL(base).origin}/`) || /^(data|blob|about):/.test(url)) return route.continue()
    problems.push(`external: ${url}`)
    return route.abort()
  })
  let stuck = false
  const need = async (what, fn) => { if (stuck) return; try { await fn() } catch (e) { stuck = true; problems.push(`${what}: ${String(e.message).split('\n')[0]}`) } }
  const must = (ok, why) => { if (!ok) throw new Error(why) }
  const paste = (html, plain) => page.evaluate(([html, plain]) => {
    const ta = document.getElementById('new-text')
    ta.focus()
    ta.setSelectionRange(ta.value.length, ta.value.length)
    const data = new DataTransfer()
    data.setData('text/html', html)
    data.setData('text/plain', plain)
    ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, [html, plain])
  const dot = (color) => page.evaluate((color) => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 40, 30); return c.toDataURL('image/png') }, color)
  /** 그림들의 가운데 색 [[r, g, b] …] */
  const colors = (sel) => page.evaluate(async (sel) => Promise.all([...document.querySelectorAll(sel)].map(async (img) => {
    await img.decode()
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
    const g = c.getContext('2d'); g.drawImage(img, 0, 0)
    return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data.slice(0, 3)]
  })), sel)

  await page.goto(`${base}/#/new`)
  const blue = await dot('#0000ff'), green = await dot('#00ff00'), red = await dot('#ff0000')
  const fetched = []
  await page.route('**/api/figures/fetch', (route) => {
    const url = JSON.parse(route.request().postData()).url
    fetched.push(url)
    return url === REMOTE ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: blue }) }) : route.continue()
  })
  await need('붙여 넣으면 본문의 그림이 제자리에 그림 줄로 남는다', async () => {
    await paste(page_html(tag, green), PLAIN)
    await page.waitForFunction(() => /그림 2개를 넣었어요\. 1개는 받지 못해/.test(document.getElementById('read-note').textContent), null, { timeout: 8000 })
    const text = await page.locator('#new-text').inputValue()
    must(/완성해 주세요\.\n\n!\[그림 1\]\(fig:1\)\n\n위 그림처럼 칠합니다\.\n\n!\[그림 2\]\(fig:2\)\n\n아래는 받지 못하는 그림입니다\.\n\n!\[그림 3\]\(fig:3\)/.test(text), `그림 줄 자리가 다르다:\n${text}`)
    must(!/fig:4|logo|icon|hidden|pixel/.test(text), '메뉴·숨긴 그림이나 아이콘·0 크기 그림이 들어갔다')
    must(JSON.stringify(fetched) === JSON.stringify([REMOTE, BLOCKED]), `서버에 받으라고 한 주소가 다르다: ${fetched}`)
  })
  await need('미리보기에 받은 그림 둘과 자리 표시 하나가 보인다', async () => {
    await page.waitForFunction(() => document.querySelectorAll('#preview figure.fig img').length === 2, null, { timeout: 6000 })
    must(JSON.stringify(await colors('#preview figure.fig img')) === JSON.stringify([[0, 0, 255], [0, 255, 0]]), '그림의 차례나 내용이 다르다')
    must((await page.locator('#preview .fig-missing').textContent()) === '[그림 3]', '받지 못한 그림의 자리 표시가 없다')
  })
  let pid = ''
  await need('등록하면 받은 그림을 보내고 문제 화면에 보인다', async () => {
    await page.waitForFunction(() => document.getElementById('new-title').value.trim() === '칠한 칸 세기', null, { timeout: 8000 })
    const sent = page.waitForRequest((r) => r.url().endsWith('/api/problems/new'), { timeout: 8000 })
    await page.locator('#new-submit').click()
    const body = JSON.parse((await sent).postData())
    must(JSON.stringify(body.figures.map((f) => f.n)) === '[1,2]', `보낸 그림 번호가 다르다: ${body.figures.map((f) => f.n)}`)
    await page.waitForURL(/#\/p\/u/, { timeout: 8000 })
    pid = page.url().split('#/p/')[1]
    const peek = page.locator('#problem-peek')
    if (await peek.isVisible()) await peek.click()
    await page.waitForFunction(() => document.querySelectorAll('#p-text figure.fig img').length === 2, null, { timeout: 6000 })
    must(JSON.stringify(await colors('#p-text figure.fig img')) === JSON.stringify([[0, 0, 255], [0, 255, 0]]), '문제 화면의 그림이 다르다')
  })
  await need('수정에서 그림을 더 붙여 넣어도 저장된 그림이 남는다', async () => {
    await page.goto(`${base}/#/edit/${pid}`)
    await page.locator('#new-submit').waitFor({ state: 'visible', timeout: 6000 })
    await page.waitForFunction(() => document.getElementById('new-text').value.includes('fig:3'), null, { timeout: 6000 })
    await paste(`<p>덧붙인 그림</p><img src="${red}">`, '덧붙인 그림')
    await page.waitForFunction(() => /그림 1개를 넣었어요\./.test(document.getElementById('read-note').textContent), null, { timeout: 8000 })
    must((await page.locator('#new-text').inputValue()).includes('![그림 4](fig:4)'), '새 그림은 4번이어야 한다')
    const sent = page.waitForRequest((r) => r.url().endsWith('/api/problems/edit'), { timeout: 8000 })
    await page.locator('#new-submit').click()
    await page.locator('#edit-yes').click({ timeout: 4000 })
    const body = JSON.parse((await sent).postData())
    must(JSON.stringify(body.figures.map((f) => f.n).sort()) === '[1,2,4]', `저장된 그림을 함께 보내지 않았다: ${body.figures.map((f) => f.n)}`)
    await page.waitForURL(/#\/p\/u/, { timeout: 8000 })
    const peek = page.locator('#problem-peek')
    if (await peek.isVisible()) await peek.click()
    await page.waitForFunction(() => document.querySelectorAll('#p-text figure.fig img').length === 3, null, { timeout: 6000 })
    must(JSON.stringify(await colors('#p-text figure.fig img')) === JSON.stringify([[0, 0, 255], [0, 255, 0], [255, 0, 0]]), '수정 뒤 그림이 다르다')
  })

  if (problems.length) {
    failed++
    await page.screenshot({ path: join(shots, `paste_figures-${tag}.png`), fullPage: false }).catch(() => {})
    console.error(`FAIL ${tag}\n  - ${problems.join('\n  - ')}`)
  } else console.log(`ok ${tag}`)
  await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
