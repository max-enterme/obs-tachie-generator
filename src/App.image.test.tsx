import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import * as crop from './lib/crop'
import * as image from './lib/image'
import { loadState, saveState } from './lib/state'
import { makeDefaultPreset } from './lib/types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

function openEditor() {
  const preset = { ...makeDefaultPreset('p1'), imageUrl: 'data:image/png;base64,AAAA' }
  saveState({ ...loadState(), presets: [preset] })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
  fireEvent.click(screen.getByRole('button', { name: 'アップロード' }))
}

function startUpload(label: RegExp) {
  let finish!: (url: string) => void
  const pending = new Promise<string>((resolve) => { finish = resolve })
  vi.spyOn(image, 'fileToDataUri').mockReturnValueOnce(pending)
  const file = new File(['image'], 'test.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } })
  return (url: string) => act(async () => { finish(url) })
}

it('立ち絵と口開き絵の取り込み中に編集しても、両方の画像と最新の設定が保存される', async () => {
  openEditor()
  const stand = startUpload(/^アップロード/)
  const mouth = startUpload(/口開き絵のアップロード/)
  fireEvent.change(screen.getByLabelText(/プリセット名/), { target: { value: '配信用' } })

  await mouth('data:image/png;base64,BBBB')
  expect(loadState().presets[0].name).toBe('配信用')
  await stand('data:image/png;base64,CCCC')
  expect(loadState().presets[0]).toMatchObject({
    name: '配信用',
    imageUrl: 'data:image/png;base64,CCCC',
    mouthImageUrl: 'data:image/png;base64,BBBB',
  })
})

it('後から選んだ立ち絵を、先に始めた読み込みで上書きしない', async () => {
  openEditor()
  const first = startUpload(/^アップロード/)
  const second = startUpload(/^アップロード/)
  await second('data:image/png;base64,CCCC')
  await first('data:image/png;base64,BBBB')
  expect(loadState().presets[0].imageUrl).toBe('data:image/png;base64,CCCC')
})

it('別のステップに移って戻った後の取り込みも、以前の結果で上書きしない', async () => {
  openEditor()
  const first = startUpload(/^アップロード/)
  fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
  fireEvent.click(screen.getByRole('button', { name: /戻る/ }))
  fireEvent.change(screen.getByLabelText(/^画像URL/), { target: { value: 'data:image/png;base64,CCCC' } })
  fireEvent.click(screen.getByRole('button', { name: '画像URLを反映' }))
  await screen.findByText(/画像を設定しました/)
  await first('data:image/png;base64,BBBB')
  expect(loadState().presets[0].imageUrl).toBe('data:image/png;base64,CCCC')
})

it('口開き絵の差し替え中に外したら、読み込みが終わっても復活しない', async () => {
  openEditor()
  await startUpload(/口開き絵のアップロード/)('data:image/png;base64,BBBB')
  const replace = startUpload(/口開き絵のアップロード/)
  fireEvent.click(screen.getByRole('button', { name: '口開き絵を外す' }))
  await replace('data:image/png;base64,CCCC')
  expect(loadState().presets[0].mouthImageUrl).toBeUndefined()
  expect(screen.queryByText(/口開き絵を設定しました/)).toBeNull()
})

it('読み込み中にプリセットを削除しても次の画像URLを反映できる', async () => {
  openEditor()
  const finish = startUpload(/^アップロード/)
  fireEvent.click(screen.getByRole('button', { name: '削除' }))
  fireEvent.click(screen.getByRole('button', { name: /新規プリセット/ }))
  await finish('data:image/png;base64,BBBB')
  fireEvent.click(screen.getByRole('button', { name: '画像URL' }))
  expect(screen.getByRole('button', { name: '画像URLを反映' })).toBeEnabled()
  expect(screen.queryByText(/画像を設定しました/)).toBeNull()
})

it('別の画像に切り替えた後に前の切り抜きが完了しても、適用できない', async () => {
  vi.spyOn(crop, 'readDimensions').mockResolvedValue({ width: 600, height: 900 })
  const rect = { x: 0, y: 0, width: 100, height: 200 }
  vi.spyOn(crop, 'detectTrimRect').mockResolvedValue(rect)
  let finish!: () => void
  vi.spyOn(crop, 'cropDataUri').mockImplementation(() => new Promise((resolve) => {
    finish = () => resolve({ dataUrl: 'data:image/png;base64,BBBB', rect })
  }))
  openEditor()
  await screen.findByText(/現在 600×900px/)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '余白を詰める' })) })
  await startUpload(/^アップロード/)('data:image/png;base64,CCCC')
  await act(async () => { finish() })
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(screen.getByRole('button', { name: '余白を詰める' })).toBeEnabled()
})

it('同じ画像を使う別プリセットに切り抜きの確認を持ち越さない', async () => {
  vi.spyOn(crop, 'readDimensions').mockResolvedValue({ width: 600, height: 900 })
  const rect = { x: 0, y: 0, width: 100, height: 200 }
  vi.spyOn(crop, 'detectTrimRect').mockResolvedValue(rect)
  vi.spyOn(crop, 'cropDataUri').mockResolvedValue({ dataUrl: 'data:image/png;base64,BBBB', rect })
  const presets = ['A', 'B'].map((name) => ({
    ...makeDefaultPreset(name), name, imageUrl: 'data:image/png;base64,AAAA',
  }))
  saveState({ ...loadState(), presets })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
  await screen.findByText(/現在 600×900px/)
  fireEvent.click(screen.getByRole('button', { name: '余白を詰める' }))
  await screen.findByRole('alertdialog')
  fireEvent.click(screen.getByRole('button', { name: 'B' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

it('別のプリセットでも取り込んだ後に、最初の画像の読み込み失敗が分かる', async () => {
  openEditor()
  fireEvent.change(screen.getByLabelText(/プリセット名/), { target: { value: '最初の絵' } })
  let fail!: () => void
  vi.spyOn(image, 'fileToDataUri').mockReturnValueOnce(new Promise((_, reject) => {
    fail = () => reject(new Error('読み込み失敗'))
  }))
  const file = new File(['image'], 'test.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText(/^アップロード/), { target: { files: [file] } })
  fireEvent.click(screen.getByRole('button', { name: /新規プリセット/ }))
  await startUpload(/^アップロード/)('data:image/png;base64,BBBB')
  await act(async () => { fail() })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /最初の絵/ }))
  expect(screen.queryByRole('alert')).toHaveTextContent('画像の読み込みに失敗しました。')
})

it.each(['接続中', '受信中'])('画像URLの%sに応答が途絶えても、元の立ち絵を残して再試行できる', async (stage) => {
  openEditor()
  fireEvent.click(screen.getByRole('button', { name: '画像URL' }))
  fireEvent.change(screen.getByLabelText(/^画像URL/), { target: { value: 'https://example.invalid/image.png' } })
  const apply = screen.getByRole('button', { name: '画像URLを反映' })
  vi.useFakeTimers()
  vi.stubGlobal('fetch', (_url: string, { signal }: RequestInit) => {
    const wait = () => new Promise<never>((_, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
    })
    return stage === '接続中' ? wait() : Promise.resolve({ ok: true, blob: wait })
  })
  try {
    fireEvent.click(apply)
    expect(apply).toBeDisabled()
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(apply).toBeEnabled()
    expect(screen.getByRole('alert')).toHaveTextContent('画像の読み込みに失敗しました。')
    expect(loadState().presets[0].imageUrl).toBe('data:image/png;base64,AAAA')
  } finally {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
