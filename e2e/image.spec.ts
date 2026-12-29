import { expect, test, type Page } from '@playwright/test'

const stand = 'specs/006-lip-sync/sample/stand-red-600x900.png'

async function uploadStand(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /次へ/ }).click()
  await page.getByRole('button', { name: /新規プリセット/ }).click()
  await page.getByRole('button', { name: 'アップロード', exact: true }).click()
  await page.locator('#pr-file').setInputFiles(stand)
  await expect(page.getByText(/現在 600×900px/)).toBeVisible()
}

test('原寸で壊れたファイルを選んでも保存済みの立ち絵を上書きしない', async ({ page }) => {
  await uploadStand(page)
  const before = await page.evaluate(() => localStorage.getItem('obs-tachie-generator:v1'))
  await page.locator('#pr-file').setInputFiles({
    name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken'),
  })
  await expect(page.getByText(/画像の読み込みに失敗しました|この画像は読み込めない/)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('obs-tachie-generator:v1')) === before).toBe(true)
  await expect(page.getByRole('alert')).toHaveText('画像の読み込みに失敗しました。')
})

const tallImage = {
  name: 'tall.svg',
  mimeType: 'image/svg+xml',
  buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200000"><rect width="200" height="200000"/></svg>'),
}

test('縮小先がブラウザの上限を超えても空の画像で上書きしない', async ({ page }) => {
  await uploadStand(page)
  const before = await page.evaluate(() => localStorage.getItem('obs-tachie-generator:v1'))
  await page.locator('#pr-maxw').fill('100')
  await page.locator('#pr-file').setInputFiles(tallImage)
  await expect(page.getByText(/画像の読み込みに失敗しました|この画像は読み込めない/)).toBeVisible()
  const after = await page.evaluate(() => localStorage.getItem('obs-tachie-generator:v1'))
  expect(after === before).toBe(true)
})

test('切り抜き結果がブラウザの上限を超えたら空の画像を適用させない', async ({ page }) => {
  await uploadStand(page)
  await page.locator('#pr-file').setInputFiles(tallImage)
  await expect(page.getByText(/現在 200×200000px/)).toBeVisible()
  await page.getByRole('button', { name: '範囲を指定して切り抜き' }).click()
  await page.locator('#pr-crop-width').fill('100')
  await page.getByRole('button', { name: 'この範囲で切り抜く' }).click()
  await expect(page.getByRole('alertdialog').or(page.getByRole('alert'))).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0, { timeout: 500 })
})
