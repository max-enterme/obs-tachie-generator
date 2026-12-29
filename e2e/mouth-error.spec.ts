import { expect, test } from '@playwright/test'

test('口開き絵を取得できないときは連続取得を止め、差し替えたら再開する', async ({ page }) => {
  let requests = 0
  await page.route('**/missing-mouth.png', async (route) => {
    requests++
    await route.fulfill({ status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } })
  })
  await page.goto('/')
  await page.evaluate(() => {
    const stand = document.createElement('canvas').toDataURL()
    localStorage.setItem('obs-tachie-generator:v1', JSON.stringify({
      presets: [{
        id: 'p', imageUrl: stand, mouthImageUrl: '/missing-mouth.png',
        speak: { durationMs: 100 }, mouthPerMove: 2,
      }],
    }))
  })
  await page.reload()
  await page.getByRole('button', { name: /次へ/ }).click()
  await page.getByRole('button', { name: /^立ち絵プレビュー/ }).click()
  const preview = page.locator('.tp-img')
  await expect.poll(() => requests).toBeGreaterThan(0)
  // 複数回の開閉をまたいでも失敗した URL を取り直さない。
  await page.waitForTimeout(500)
  const stopped = requests
  await page.waitForTimeout(500)
  expect(requests).toBe(stopped)
  await expect(preview).toHaveAttribute('src', /^data:/)
  await expect(preview).toHaveJSProperty('naturalWidth', 300)
  await page.locator('#pr-mouth-file').setInputFiles('specs/006-lip-sync/sample/mouth-blue-600x900.png')
  await expect.poll(() => page.evaluate(() => {
    const img = document.querySelector<HTMLImageElement>('.tp-img')
    return img?.naturalWidth
  }), { intervals: [30, 40] }).toBe(600)
})
