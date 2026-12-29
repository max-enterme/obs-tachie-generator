import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { loadState, saveState, STORAGE_KEY } from './lib/state'
import { makeDefaultPreset } from './lib/types'

beforeEach(() => {
  saveState({
    users: [{ id: '123', name: 'テスト' }], presets: [makeDefaultPreset('a')],
    pairings: [], seats: [], selection: { userId: '123', presetId: 'a' },
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

function otherTabSaves(name: string) {
  const state = loadState()
  saveState({ ...state, users: [...state.users, { id: '456', name }] })
}
const rename = (value: string) =>
  fireEvent.change(screen.getByLabelText('画面に出す名前'), { target: { value } })

it('別のタブが保存した内容を上書きせず、読み直しを案内する', () => {
  render(<App />)
  otherTabSaves('別のタブの人')
  const before = localStorage.getItem(STORAGE_KEY)
  rename('このタブの名前')
  expect(screen.getByRole('alert')).toHaveTextContent('別のタブで設定が変わった')
  expect(screen.getByRole('button', { name: '読み直す' })).toBeInTheDocument()
  rename('もう一度')
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
})

it('編集する前でも、別のタブの保存を知らせる', () => {
  render(<App />)
  otherTabSaves('別のタブの人')
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })) })
  expect(screen.getByRole('alert')).toBeInTheDocument()
})

it('別のタブの変更とぶつかったペアは、保存済みと出さない', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /組み合わせ & 出力/ }))
  otherTabSaves('別のタブの人')
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.queryByText('保存済み')).toBeNull()
  expect(loadState().pairings).toHaveLength(0)
  expect(loadState().users).toHaveLength(2)
})

it('このタブだけの編集は続けて保存できる', () => {
  render(<App />)
  rename('1 回目')
  rename('2 回目')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(loadState().users[0].displayName).toBe('2 回目')
})

it('保存が消されていたら、このタブの内容を保存する', () => {
  render(<App />)
  localStorage.clear()
  rename('残す名前')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(loadState().users[0].displayName).toBe('残す名前')
})

const storageEvent = () =>
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })) })

it('別のタブが元に戻しても、保存していない変更があるうちは案内を残し、次の編集でまとめて保存する', () => {
  render(<App />)
  const before = localStorage.getItem(STORAGE_KEY)!
  otherTabSaves('別のタブの人')
  storageEvent()
  rename('このタブの名前')
  localStorage.setItem(STORAGE_KEY, before)
  storageEvent()
  expect(screen.getByRole('alert')).toBeInTheDocument()
  rename('このタブの名前2')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(loadState().users[0].displayName).toBe('このタブの名前2')
})

it('項目の順番だけが違う保存は、同じ文字列になる', () => {
  const { users, presets, pairings, selection, seats } = loadState()
  const before = localStorage.getItem(STORAGE_KEY)
  saveState({ seats, selection, pairings, presets, users })
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
})

it('容量不足の後に別のタブの変更とぶつかったら、読み直しの案内だけを出す', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /組み合わせ & 出力/ }))
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('', 'QuotaExceededError')
  })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.getByRole('alert')).toHaveTextContent('保存できませんでした')
  otherTabSaves('別のタブの人')
  storageEvent()
  expect(screen.getByRole('alert')).toHaveTextContent('別のタブで設定が変わった')
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.getByRole('alert')).toHaveTextContent('別のタブで設定が変わった')
})
