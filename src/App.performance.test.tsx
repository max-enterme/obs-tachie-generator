import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import * as generator from './lib/generateCss'
import * as image from './lib/image'
import { saveState } from './lib/state'
import { makeDefaultPreset } from './lib/types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

it('③の画像切り替えで、測定中と測定後の2回だけCSSを作る', async () => {
  const presets = ['a', 'b'].map((id) => ({
    ...makeDefaultPreset(id),
    imageUrl: 'data:image/png;base64,' + id.repeat(1_500_000),
  }))
  saveState({
    presets, users: [{ id: '123', name: 'テスト' }], pairings: [], seats: [],
    selection: { userId: '123', presetId: 'a' },
  })
  vi.spyOn(image, 'measureNaturalSize').mockImplementation(async (url) => ({
    width: url === presets[0].imageUrl ? 600 : 800, height: 900,
  }))
  const generate = vi.spyOn(generator, 'generateCss')
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /組み合わせ & 出力/ }))
  const output = screen.getByRole<HTMLTextAreaElement>('textbox')
  await waitFor(() => expect(output.value.includes('描画サイズ 600x900px')).toBe(true))

  generate.mockClear()
  fireEvent.change(screen.getByLabelText('プリセット（見た目）'), { target: { value: 'b' } })
  await waitFor(() => expect(output.value.includes('描画サイズ 800x900px')).toBe(true))
  expect(generate.mock.calls.map(([, options]) => options.imageNaturalWidth)).toEqual([undefined, 800])
})
