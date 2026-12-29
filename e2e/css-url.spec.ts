import { expect, test } from '@playwright/test'

test('改ページ文字を含む画像URLも、プレビューと出力CSSの両方で使える', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Discord ユーザーID').fill('123')
  await page.getByRole('button', { name: '追加' }).click()
  await page.getByRole('button', { name: /次へ/ }).click()
  await page.getByRole('button', { name: /新規プリセット/ }).click()
  const url = await page.evaluate(() => {
    const png = document.createElement('canvas').toDataURL()
    return png.slice(0, 40) + '\f' + png.slice(40)
  })
  await page.locator('#pr-url').fill(url)
  await page.getByRole('button', { name: '画像URLを反映' }).click()
  await expect(page.getByText(/現在 300×150px/)).toBeVisible()
  await page.getByRole('button', { name: /次へ/ }).click()
  const css = await page.locator('.css-out').inputValue()
  const value = await page.evaluate((text) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(text)
    const root = sheet.cssRules[0] as CSSStyleRule
    return root.style.getPropertyValue('--img-stand-url-123')
  }, css)
  expect(value.trim()).toBe(`url("${url.replace('\f', '\\c ')}")`)
})
