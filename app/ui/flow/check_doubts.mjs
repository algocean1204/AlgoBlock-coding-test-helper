// 흐름 시험: 등록한 문제의 대조가 남긴 '확인이 필요한 곳'(예시가 풀이와 맞지 않음, 원본과 다르게 읽힌 예시 등)이 문제 머리의 검증 줄 아래에 보인다.
// 검증을 모두 통과했으면 보이지 않는다. 글은 이스케이프해서 넣는다.
// 쓰는 법: node check_doubts.mjs <주소> <사진 폴더>   (test_flow.py가 서버를 띄운 뒤 부른다)
// 모델은 부르지 않는다: 상태(/api/state)의 대조 결과를 끼워 넣는다. 실패하면 사진을 남기고 1로 끝난다.
import { launch } from '../stageshow/scripts/browser.mjs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [base, shots] = process.argv.slice(2)
if (!base || !shots) { console.error('usage: node check_doubts.mjs <url> <screenshot-dir>'); process.exit(2) }
mkdirSync(shots, { recursive: true })

const DOUBTS = [{ where: '예시 2', note: '기대 결과와 풀이가 맞지 않음' },
  { where: '예시 2', note: '원본을 다시 읽으니 기대 결과가 달라 보여요. 지금: 11, 원본: 10. 원본과 견줘 고쳐 주세요.' },
  { where: '예시 <b>3</b>', note: '<img src=x onerror="window.__x=1">' }]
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
  let verified = 'none'
  const open = async (pid) => {
    await page.goto(`${base}/#/p/${pid}`)
    const peek = page.locator('#problem-peek')
    await page.locator('#p-title').waitFor({ state: 'visible', timeout: 8000 })
    if (await peek.isVisible()) await peek.click() // 좁은 창에서는 문제 칸이 접혀 있다
  }

  await page.goto(`${base}/#/new`)
  let pid = ''
  await need('문제를 하나 등록한다', async () => {
    const r = await page.evaluate(async (seed) => (await fetch('/api/problems/new', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: `더하기 ${seed}`, text: `두 수 a, b의 합을 return 하도록 solution 함수를 완성하세요. (${seed})\n\n제한사항\n- 1 이상 100 이하`,
        cases: [{ input: '[1, 2]', expected: '3' }], again: true }) })).json(), tag)
    pid = r.id
    must(/^u/.test(pid || ''), `등록하지 못했다: ${JSON.stringify(r)}`)
  })
  await page.route('**/api/state', async (route) => {
    const res = await route.fetch({ timeout: 30000 })
    const data = await res.json()
    if (data.problem) Object.assign(data.problem, { verified, verified_name: verified === 'all' ? '예시와 자동 테스트 모두 통과' : '검증하지 못함',
      check: { why: 'AI가 쓴 풀이가 공개 예시를 통과하지 못했어요.', doubts: DOUBTS } })
    return route.fulfill({ response: res, json: data })
  })
  await need('검증하지 못한 문제는 확인이 필요한 곳을 검증 줄 아래에 보인다', async () => {
    await open(pid)
    await page.locator('#p-check .check-doubts').waitFor({ state: 'visible', timeout: 6000 })
    const items = await page.locator('#p-check .check-doubts li').allTextContents()
    must(items.length === 3 && items[0] === '예시 2: 기대 결과와 풀이가 맞지 않음' && items[1].startsWith('예시 2: 원본을 다시 읽으니'), `목록이 다르다: ${items}`)
    must(items[2] === '예시 <b>3</b>: <img src=x onerror="window.__x=1">' && (await page.locator('#p-check .check-doubts img, #p-check .check-doubts b').count()) === 0, '글이 HTML로 들어갔다')
    must(!(await page.evaluate(() => window.__x)), '넣은 글의 스크립트가 돌았다')
    const box = await page.locator('#p-check .check-doubts').boundingBox(), line = await page.locator('#p-check').boundingBox()
    must(box && line && box.x >= line.x - 1 && box.x + box.width <= line.x + line.width + 1, `목록이 검증 줄 밖으로 나간다 ${JSON.stringify([box, line])}`)
  })
  await need('검증을 모두 통과했으면 보이지 않는다', async () => {
    verified = 'all'
    await page.reload({ timeout: 30000 })
    const peek = page.locator('#problem-peek')
    await page.locator('#p-title').waitFor({ state: 'visible', timeout: 8000 })
    if (await peek.isVisible()) await peek.click()
    await page.locator('#p-check').waitFor({ state: 'attached', timeout: 6000 })
    await page.waitForFunction(() => /검증: 예시와 자동 테스트 모두 통과/.test(document.getElementById('p-check').textContent), null, { timeout: 6000 })
    must((await page.locator('#p-check .check-doubts').count()) === 0, '모두 통과했는데 목록이 있다')
  })

  if (problems.length) {
    failed++
    await page.screenshot({ path: join(shots, `check_doubts-${tag}.png`), fullPage: false }).catch(() => {})
    console.error(`FAIL ${tag}\n  - ${problems.join('\n  - ')}`)
  } else console.log(`ok ${tag}`)
  await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
