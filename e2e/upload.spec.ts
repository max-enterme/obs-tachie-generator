import { expect, test, type Page } from '@playwright/test'

const stand = 'specs/006-lip-sync/sample/stand-red-600x900.png'
const mouth = 'specs/006-lip-sync/sample/mouth-blue-600x900.png'

async function selectFile(page: Page, selector: string, file: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.locator(selector).click()
  await (await chooser).setFiles(file)
}

async function uploadStand(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /次へ/ }).click()
  await page.getByRole('button', { name: /新規プリセット/ }).click()
  await page.getByRole('button', { name: 'アップロード', exact: true }).click()
  await selectFile(page, '#pr-file', stand)
  await expect(page.getByText(/現在 600×900px/)).toBeVisible()
}

test('切り抜き後に同じファイルを選んで元の立ち絵に戻せる', async ({ page }) => {
  await uploadStand(page)
  await page.getByRole('button', { name: '範囲を指定して切り抜き' }).click()
  await page.locator('#pr-crop-width').fill('300')
  await page.getByRole('button', { name: 'この範囲で切り抜く' }).click()
  await page.getByRole('button', { name: '切り抜きを適用する' }).click()
  await expect(page.getByText(/現在 300×900px/)).toBeVisible()
  await selectFile(page, '#pr-file', stand)
  await expect(page.getByText(/現在 600×900px/)).toBeVisible()
})

test('口開き絵を外した後に同じファイルを選び直せる', async ({ page }) => {
  await uploadStand(page)
  await selectFile(page, '#pr-mouth-file', mouth)
  const remove = page.getByRole('button', { name: '口開き絵を外す' })
  await remove.click()
  await expect(remove).toHaveCount(0)
  await selectFile(page, '#pr-mouth-file', mouth)
  await expect(remove).toBeVisible()
})
