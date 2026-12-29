import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { loadState, saveState } from './lib/state'
import { makeDefaultPreset } from './lib/types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

it('起動時に保存済みの画像を書き戻さず、最初の編集はすぐに保存する', () => {
  const imageUrl = 'data:image/png;base64,' + 'A'.repeat(1_500_000)
  saveState({
    presets: [{ ...makeDefaultPreset('a'), imageUrl }],
    users: [{ id: '123', name: 'テスト' }], pairings: [], seats: [],
    selection: { userId: '123', presetId: 'a' },
  })
  const write = vi.spyOn(Storage.prototype, 'setItem')
  render(<App />)
  expect(write.mock.calls.length).toBe(0)

  fireEvent.change(screen.getByLabelText('画面に出す名前'), { target: { value: '新しい名前' } })
  expect(write.mock.calls.length).toBe(1)
  const saved = JSON.parse(write.mock.calls[0][1])
  expect(saved.users[0].displayName).toBe('新しい名前')
  expect(saved.presets[0].imageUrl).toBe(imageUrl)
})

it('③で選択中の保存ペアを押しても画像と設定を書き直さない', () => {
  const pairings = ['123', '456'].map((userId) => ({ userId, presetId: 'a' }))
  saveState({
    presets: [makeDefaultPreset('a')],
    users: pairings.map(({ userId }) => ({ id: userId, name: userId })),
    pairings, selection: pairings[0], seats: [],
  })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /組み合わせ & 出力/ }))
  const write = vi.spyOn(Storage.prototype, 'setItem')
  fireEvent.click(screen.getByLabelText('保存ペア1を呼び戻す'))
  expect(write).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('保存ペア2を呼び戻す'))
  expect(write).toHaveBeenCalledTimes(1)
  expect(JSON.parse(write.mock.calls[0][1]).selection).toEqual(pairings[1])
})

function openPair() {
  saveState({
    users: [{ id: '123', name: 'テスト' }], presets: [makeDefaultPreset('a')],
    pairings: [], seats: [], selection: { userId: '123', presetId: 'a' },
  })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /組み合わせ & 出力/ }))
}

it('容量超過で保存できなかったペアは一覧に加えず、再試行できる', () => {
  openPair()
  const before = localStorage.getItem('obs-tachie-generator:v1')
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('', 'QuotaExceededError')
  })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.queryByText('保存済み')).toBeNull()
  expect(screen.queryByLabelText('保存ペア1を呼び戻す')).toBeNull()
  expect(screen.getByRole('alert')).toHaveTextContent('保存できませんでした')
  expect(localStorage.getItem('obs-tachie-generator:v1')).toBe(before)
  expect(loadState().pairings).toHaveLength(0)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toContain('avatars/123/')
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('保存済み')).toBeDisabled()
  expect(loadState().pairings).toHaveLength(1)
  expect(write).toHaveBeenCalledTimes(2)
})

it('登録済みのペアでも設定の自動保存が失敗したら、重複を作らず保存をやり直せる', () => {
  openPair()
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  fireEvent.click(screen.getByRole('button', { name: /戻る/ }))
  const before = localStorage.getItem('obs-tachie-generator:v1')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('', 'QuotaExceededError')
  })
  fireEvent.change(screen.getByLabelText(/プリセット名/), { target: { value: '配信用' } })
  fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
  expect(localStorage.getItem('obs-tachie-generator:v1')).toBe(before)
  expect(screen.queryByText('保存済み')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.getByText('保存済み')).toBeDisabled()
  expect(loadState().presets[0].name).toBe('配信用')
  expect(loadState().pairings).toHaveLength(1)
})
