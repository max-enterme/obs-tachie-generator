import { expect, test } from '@playwright/test'

test('2 つのタブで編集しても、先に保存した内容が残る', async ({ context }) => {
  const [a, b] = [await context.newPage(), await context.newPage()]
  await a.goto('/')
  await b.goto('/')
  const id = (page: typeof a) => page.getByLabel(/ユーザー ?ID/).first()
  await id(a).fill('111111111111111111')
  await a.getByRole('button', { name: /追加|登録/ }).first().click()
  const saved = () => a.evaluate(() => localStorage.getItem('obs-tachie-generator:v1'))
  const before = await saved()
  expect(before).toContain('111111111111111111')

  await expect(b.getByRole('alert')).toContainText('別のタブで設定が変わった')
  await id(b).fill('222222222222222222')
  await b.getByRole('button', { name: /追加|登録/ }).first().click()
  expect(await saved()).toBe(before)

  await b.getByRole('button', { name: '読み直す' }).click()
  await expect(b.getByRole('alert')).toHaveCount(0)
  await expect(b.getByText('111111111111111111')).toBeVisible()
})
