// 흐름 시험: 넣기 확인 화면과 준비의 진행 — 이미지를 읽어 오면 원본이 글 옆에 장 차례로 놓이고, 확인이 필요한 곳의 장을 누르면 그 장으로 간다.
// 문제 화면은 준비 중에 AI 풀이가 예시를 통과했는지 보이고, 수정 화면은 AI가 만든 테스트를 읽기만으로 보인다.
// 쓰는 법: node intake_confirm.mjs <주소> <사진 폴더>   (test_flow.py가 서버를 띄운 뒤 부른다)
// 모델은 부르지 않는다: 읽기·상태·준비 폴링 응답을 끼워 넣는다. 이미지는 이 시험이 캔버스로 그린다. 실패하면 사진을 남기고 1로 끝난다.
import { launch } from '../stageshow/scripts/browser.mjs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [base, shots] = process.argv.slice(2)
if (!base || !shots) { console.error('usage: node intake_confirm.mjs <url> <screenshot-dir>'); process.exit(2) }
mkdirSync(shots, { recursive: true })

const textOf = (seed) => ['짝수 세기', '', '문제 설명', '정수 배열 numbers에서 짝수의 개수를 return 하도록 solution 함수를 완성해 주세요.', '',
  '제한사항', '1 ≤ numbers의 길이 ≤ 100', '', '입출력 예', '| numbers | result |', '| --- | --- |', '| [1, 2, 4] | 2 |', `| [3] | 0 |`, '', `(${seed})`].join('\n')
const DOUBTS = [{ where: '2번째 장 표', note: '1번째 줄 1번째 칸을 읽을 때마다 다르게 읽었어요: [1, 2, 4] / [1, 2, 2]' }, { where: '제한사항', note: '수 범위를 찾지 못했어요' },
  { where: '1번째 장', note: 'AI는 7, 글자 읽기는 1' }]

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
  const shot = (color, height) => page.evaluate(([color, height]) => {
    const c = document.createElement('canvas'); c.width = 600; c.height = height
    const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 600, height)
    return c.toDataURL('image/png').split(',')[1]
  }, [color, height])

  await page.goto(`${base}/#/new`)
  await page.route('**/api/problems/read', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: textOf(tag), ocr: false, doubts: DOUBTS }) }))
  await need('이미지를 읽어 오면 원본이 글 옆에 장 차례로 놓인다', async () => {
    const files = [{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(await shot('#ffcc00', 900), 'base64') }, { name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(await shot('#00aaff', 900), 'base64') }]
    must((await page.locator('#originals').isHidden()), '읽기 전에는 원본 칸이 없어야 한다')
    const before = await page.evaluate(() => { const ta = document.getElementById('new-text'); return [ta.getBoundingClientRect().width, ta.closest('.field').getBoundingClientRect().width] })
    must(Math.abs(before[0] - before[1]) <= 2, `원본이 없을 때 글 칸이 칸 너비를 다 쓰지 않는다 ${before}`)
    await page.locator('#new-files').setInputFiles(files)
    await page.locator('#read-files').click()
    await page.locator('#originals figure.orig-page').nth(1).waitFor({ state: 'attached', timeout: 8000 })
    must((await page.locator('#originals figcaption').allTextContents()).join('|') === '1번째 장|2번째 장', '원본의 장 차례가 다르다')
    const text = await page.locator('#new-text').boundingBox(), side = await page.locator('#originals').boundingBox()
    must(side.x >= text.x + text.width - 2 && Math.abs(side.y - text.y) < 4, `원본이 글 옆에 있지 않다 ${JSON.stringify([text, side])}`)
    must(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), '가로로 넘친다')
    const look = await page.evaluate(() => [getComputedStyle(document.getElementById('page-1')).paddingTop, document.getElementById('originals').getBoundingClientRect().width, document.getElementById('text-row').getBoundingClientRect().width])
    must(look[0] === '0px' && Math.abs(look[1] - (look[2] - 12) / 2) <= 2, `원본 칸이 글 칸과 반씩 나누지 않거나 장에 여백이 끼었다 ${look}`)
  })
  await need('확인이 필요한 곳의 장을 누르면 원본 칸이 그 장으로 간다(장이 없는 곳은 누를 수 없다)', async () => {
    must((await page.locator('#doubts button[data-doubt-page]').count()) === 2 && (await page.locator('#doubts li').count()) === 3, '장 단추 수가 다르다')
    await page.locator('#doubts button[data-doubt-page="2"]').click()
    await page.waitForFunction(() => document.getElementById('page-2').classList.contains('flash'), null, { timeout: 2000 })
    const at = await page.evaluate(() => { const box = document.getElementById('originals'), p2 = document.getElementById('page-2'); return [box.scrollTop, p2.offsetTop, document.activeElement.id] })
    must(at[0] > 0 && Math.abs(at[0] - (at[1] - 8)) <= 2 && at[2] === 'page-2', `그 장으로 가지 않았다 ${at}`)
    await page.locator('#doubts button[data-doubt-page="1"]').click()
    must((await page.locator('#originals .flash').count()) === 1 && (await page.locator('#page-1.flash').count()) === 1, '다른 장을 누르면 그 장만 짚어야 한다')
    await page.waitForFunction(() => !document.querySelector('#originals .flash'), null, { timeout: 3000 }) // 잠깐 짚고 걷는다
  })
  await need('좁은 창에서는 원본 칸이 글 칸 아래에 놓인다', async () => {
    await page.setViewportSize({ width: 900, height: 700 })
    const [text, side] = await page.evaluate(() => [document.getElementById('new-text').getBoundingClientRect().bottom, document.getElementById('originals').getBoundingClientRect().top])
    must(side >= text - 1, `좁은 창에서 원본이 글 칸 아래에 있지 않다 ${[text, side]}`)
    await page.setViewportSize(viewport)
  })
  let pid = ''
  await need('등록한다', async () => {
    await page.waitForFunction(() => document.getElementById('new-title').value.trim() === '짝수 세기', null, { timeout: 8000 })
    await page.locator('#new-submit').click()
    await page.waitForURL(/#\/p\/u/, { timeout: 8000 })
    pid = page.url().split('#/p/')[1]
  })
  await need('준비 중이면 AI 풀이가 예시를 통과했는지 보인다', async () => {
    let tries = ['failed']
    await page.route('**/api/prep', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: pid, preparing: true, checking: false, tries }) }))
    await page.route('**/api/state', async (route) => {
      const res = await route.fetch({ timeout: 30000 })
      const data = await res.json()
      if (data.problem) Object.assign(data.problem, { preparing: true, tries })
      return route.fulfill({ response: res, json: data })
    })
    await page.reload({ timeout: 30000 })
    await page.waitForFunction(() => /풀이 준비 중 \d+초 · 보통 1분 안팎 · AI 풀이가 예시를 통과하지 못해 다시 푸는 중\(2번째\)/.test(document.getElementById('p-check').textContent), null, { timeout: 8000 })
    tries = ['toolchain_missing'] // 채점하지 못했으면 다시 푸는 중이 아니다
    await page.reload({ timeout: 30000 })
    await page.waitForFunction(() => /AI 풀이를 채점하지 못했어요 · 블록 나누는 중/.test(document.getElementById('p-check').textContent), null, { timeout: 8000 })
    must(!/다시 푸는 중/.test(await page.locator('#p-check').textContent()), '채점하지 못했는데 다시 푼다고 한다')
    tries = ['failed', 'passed'] // 연결이 없는 시험 서버에서는 화면이 폴링하지 않는다: 다시 열어 바뀐 결과를 본다
    await page.reload({ timeout: 30000 })
    await page.waitForFunction(() => /AI 풀이가 예시를 통과했어요 · 블록 나누는 중/.test(document.getElementById('p-check').textContent), null, { timeout: 10000 })
    await page.unroute('**/api/prep')
    await page.unroute('**/api/state')
  })
  await need('수정 화면에서 AI가 만든 테스트를 읽기만으로 본다', async () => {
    await page.route('**/api/state', async (route) => {
      const res = await route.fetch({ timeout: 30000 })
      const data = await res.json()
      if (data.problem) Object.assign(data.problem, { made_cases: [{ tag: 'edge', input: '[[0]]', expected: '1' }, { tag: 'tricky', input: '[[-2, 3]]', expected: '1' }], made_large: 2 })
      return route.fulfill({ response: res, json: data })
    })
    await page.goto(`${base}/#/edit/${pid}`)
    await page.locator('#made-box').waitFor({ state: 'visible', timeout: 6000 })
    must((await page.locator('#made-sum').textContent()) === 'AI가 만든 테스트 4개', '만든 테스트 수가 다르다')
    await page.locator('#made-sum').click()
    const items = await page.locator('#made-list li').allTextContents()
    must(items.length === 3 && items[0].startsWith('경계 [[0]] → 1') && items[1].startsWith('함정') && /효율성 테스트 2개/.test(items[2]), `목록이 다르다 ${items}`)
    must((await page.locator('#made-list input, #made-list textarea').count()) === 0, '만든 테스트는 고칠 수 없어야 한다')
    must((await page.locator('#originals figure.orig-page').count()) === 2, '수정 화면에도 보관한 원본이 글 옆에 있어야 한다')
    await page.unroute('**/api/state')
    await page.goto(`${base}/#/new`)
    await page.locator('#new-text').waitFor({ state: 'visible', timeout: 4000 })
    must(await page.locator('#made-box').isHidden(), '새로 넣는 화면에 만든 테스트 칸이 남았다')
  })

  if (problems.length) {
    failed++
    await page.screenshot({ path: join(shots, `intake_confirm-${tag}.png`), fullPage: false }).catch(() => {})
    console.error(`FAIL ${tag}\n  - ${problems.join('\n  - ')}`)
  } else console.log(`ok ${tag}`)
  await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
