import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import * as download from '../lib/download'
import { makeDefaultPreset } from '../lib/types'
import OutputPanel from './OutputPanel'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('コピーに失敗したら CSS を選択して手でのコピーを案内し、成功したら消す', async () => {
  const copy = vi.spyOn(download, 'copyText').mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  render(<OutputPanel user={{ id: '123', name: 'テスト' }} preset={makeDefaultPreset('a')} />)
  fireEvent.click(screen.getByRole('button', { name: 'コピー' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('コピーできませんでした')
  const css = screen.getByRole<HTMLTextAreaElement>('textbox')
  expect(css).toHaveFocus()
  expect(css.selectionEnd - css.selectionStart).toBe(css.value.length)

  fireEvent.click(screen.getByRole('button', { name: 'コピー' }))
  expect(await screen.findByText('コピーしました')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(copy).toHaveBeenCalledTimes(2)
})

it('別のユーザーの CSS に切り替えたら、前のコピー失敗の案内を残さない', async () => {
  vi.spyOn(download, 'copyText').mockResolvedValue(false)
  const preset = makeDefaultPreset('a')
  const { rerender } = render(<OutputPanel user={{ id: '123', name: 'A' }} preset={preset} />)
  fireEvent.click(screen.getByRole('button', { name: 'コピー' }))
  await screen.findByRole('alert')
  rerender(<OutputPanel user={{ id: '456', name: 'B' }} preset={preset} />)
  expect(screen.queryByRole('alert')).toBeNull()
  rerender(<OutputPanel user={{ id: '123', name: 'A' }} preset={preset} />)
  expect(screen.queryByRole('alert')).toBeNull()
})
