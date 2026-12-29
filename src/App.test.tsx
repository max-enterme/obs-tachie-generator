import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from './App'

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  localStorage.clear()
})

/** ②に入り、新規プリセットへ URL 画像を設定する共通手順。 */
async function addPresetWithImage(dataUri: string) {
  fireEvent.click(screen.getByRole('button', { name: /次へ/ })) // ① → ②
  fireEvent.click(screen.getByRole('button', { name: /新規プリセット/ }))
  fireEvent.click(screen.getByRole('button', { name: '画像URL' })) // 排他セグメントを URL に
  fireEvent.change(screen.getByLabelText(/画像URL/), { target: { value: dataUri } })
  fireEvent.click(screen.getByRole('button', { name: /画像URLを反映/ }))
  expect(await screen.findByText(/画像を設定しました/)).toBeInTheDocument()
}

describe('App', () => {
  it('初期表示：見出しと空メッセージ', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'OBS 立ち絵ジェネレーター' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/まだ登録がありません/)).toBeInTheDocument()
  })

  it('Discord ID に全角数字が混ざっても桁を落とさず出力する', async () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '１２３456789０１２345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    expect(screen.getByLabelText('ユーザー（ID）')).toHaveValue('123456789012345678')
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toContain('avatars/123456789012345678/')
  })

  it('M19 口開き絵を URL で設定・外せる', async () => {
    render(<App />)
    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.change(screen.getByLabelText('口開き絵のURL'), { target: { value: 'data:image/png;base64,BBBB' } })
    fireEvent.click(screen.getByRole('button', { name: '口開き絵のURLを反映' }))
    expect(await screen.findByText(/口開き絵を設定しました/)).toBeInTheDocument()
    expect(screen.getByLabelText(/口パクの回数/)).toBeEnabled()
    expect(screen.getByRole('button', { name: '口開き絵を外す' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: '口開き絵を外す' }))
    expect(screen.getByLabelText(/口パクの回数/)).toBeDisabled()
    expect(screen.queryByRole('button', { name: '口開き絵を外す' })).not.toBeInTheDocument()
  })

  it('M20 立ち絵が未設定なら口開き絵の欄は使えない', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    fireEvent.click(screen.getByRole('button', { name: /新規プリセット/ }))
    expect(screen.getByText(/先に上の「立ち絵画像」を設定してください/)).toBeInTheDocument()
    expect(screen.getByLabelText('口開き絵のURL')).toBeDisabled()
    expect(screen.getByRole('button', { name: '口開き絵のURLを反映' })).toBeDisabled()
    expect(screen.getByLabelText(/口パクの回数/)).toBeDisabled()
  })

  it('M21 実サイズが測れないときだけ出力パネルに注意', async () => {
    render(<App />)
    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    expect(screen.queryByText(/口パクは出力CSSに入りません/)).toBeNull()
  })

  it('M21 口開き絵があり実サイズが測れないと出力注意を出す', async () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.change(screen.getByLabelText('口開き絵のURL'), { target: { value: 'data:image/png;base64,BBBB' } })
    fireEvent.click(screen.getByRole('button', { name: '口開き絵のURLを反映' }))
    expect(await screen.findByText(/口開き絵を設定しました/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    expect(screen.getByText(/口パクは出力CSSに入りません/)).toBeInTheDocument()
    const panel = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    expect(within(panel as HTMLElement).getByRole<HTMLTextAreaElement>('textbox').value).not.toContain('speak-mouth')
  })

  it('ユーザー追加 → プリセット＋画像 → ③選択で出力CSSに反映される', async () => {
    render(<App />)

    // ① ユーザー
    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    const listPanel = screen.getByRole('heading', { name: /登録ユーザー/ }).closest('.panel')!
    expect(
      await within(listPanel as HTMLElement).findByText('123456789012345678'),
    ).toBeInTheDocument()

    // ② プリセット＋画像
    await addPresetWithImage('data:image/png;base64,AAAA')

    // ③ 組み合わせ & 出力（作業中選択は先頭ユーザー×先頭プリセットに自動フォールバック）
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    expect(textarea.value).toContain('body::after')
    expect(textarea.value).toContain('--img-stand-url-123456789012345678')
  })

  it('ユーザーselectをBに変えると出力IDだけ変わり、画像（プリセット）は据え置き', async () => {
    render(<App />)

    // ① 2人（A / B）
    const idInput = () => screen.getByLabelText('Discord ユーザーID')
    const addBtn = () => screen.getByRole('button', { name: '追加' })
    fireEvent.change(idInput(), { target: { value: '111111111111111111' } })
    fireEvent.click(addBtn())
    fireEvent.change(idInput(), { target: { value: '222222222222222222' } })
    fireEvent.click(addBtn())

    // ② プリセット＋画像
    await addPresetWithImage('data:image/png;base64,ZZZZ')

    // ③ ユーザーを B に差し替え
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    const userSelect = screen.getByLabelText('ユーザー（ID）') as HTMLSelectElement
    fireEvent.change(userSelect, { target: { value: '222222222222222222' } })

    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    expect(textarea.value).toContain('--img-stand-url-222222222222222222')
    expect(textarea.value).not.toContain('--img-stand-url-111111111111111111')
    expect(textarea.value).toContain('data:image/png;base64,ZZZZ')
  })

  it('「画面に出す名前」＋プリセットの名前表示ONで、出力CSSに body::before が出る', async () => {
    render(<App />)

    // ① ユーザー（メモ名とは別の「画面に出す名前」を入れる）
    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.change(screen.getByLabelText(/表示名/), { target: { value: 'ユーザーA' } })
    fireEvent.change(screen.getByLabelText('画面に出す名前（任意）'), {
      target: { value: '画面名A' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))

    // ② プリセット＋画像 → 名前表示ON
    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.click(screen.getByLabelText(/名前を表示する/))
    fireEvent.change(screen.getByLabelText(/文字サイズ/), { target: { value: '48' } })

    // ③ 出力に反映される
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    expect(textarea.value).toContain('body::before {')
    expect(textarea.value).toContain('content: "画面名A";')
    expect(textarea.value).toContain('font-size: 48px;')
  })

  it('登録済みユーザーの「画面に出す名前」を一覧で後から変えられる', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.change(screen.getByLabelText(/表示名/), { target: { value: 'ユーザーA' } })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))

    const edit = await screen.findByLabelText('画面に出す名前')
    fireEvent.change(edit, { target: { value: '画面名B' } })

    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.click(screen.getByLabelText(/名前を表示する/))
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))

    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    expect(textarea.value).toContain('content: "画面名B";')
  })

  it('名前が空なら、③のプレビューに仮名を出さず「出力に入らない」と警告する', async () => {
    render(<App />)

    // ① ID だけ登録（表示名も画面に出す名前も空）
    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))

    // ② 名前表示ON（このステップでは仮名で見え方を確認できる）
    await addPresetWithImage('data:image/png;base64,AAAA')
    fireEvent.click(screen.getByLabelText(/名前を表示する/))
    expect(screen.getByText('名前')).toBeInTheDocument()

    // ③ 出力に名前は入らない。プレビューにも仮名を出さず、理由を出す
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    expect(textarea.value).not.toContain('body::before')
    expect(screen.getByText(/「画面に出す名前」が空のため/)).toBeInTheDocument()
    expect(screen.queryByText('名前')).not.toBeInTheDocument()
  })

  it('「保存」で作業中の組が保存リストに出る', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    fireEvent.click(screen.getByRole('button', { name: /次へ/ })) // ② → ③
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(await screen.findByLabelText('保存ペア1を呼び戻す')).toBeInTheDocument()
  })

  it('3×3 のアンカー選択が出力CSSに反映され、オフセットのラベルが追従する（T4）', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    // 既定は左下：ラベルも left/bottom
    const group = screen.getByRole('radiogroup', { name: /基準の位置/ })
    expect(within(group).getByRole('radio', { name: '左下' })).toBeChecked()
    expect(screen.getByLabelText(/左端からの距離/)).toBeInTheDocument()
    expect(screen.getByLabelText(/下端からの距離/)).toBeInTheDocument()

    // 右上に切り替える
    fireEvent.click(within(group).getByRole('radio', { name: '右上' }))
    expect(within(group).getByRole('radio', { name: '右上' })).toBeChecked()
    expect(within(group).getByRole('radio', { name: '左下' })).not.toBeChecked()

    // オフセットのラベルがアンカーに追従する（「左端からの距離」は消える）
    expect(screen.getByLabelText(/右端からの距離/)).toBeInTheDocument()
    expect(screen.getByLabelText(/上端からの距離/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/左端からの距離/)).not.toBeInTheDocument()

    // 距離は明示的に入れる。ここで見たいのは「right/top で出るか」であって既定値ではないので、
    // 既定が変わってもこのテストの意味が変わらないようにする。
    fireEvent.change(screen.getByLabelText(/右端からの距離/), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(/上端からの距離/), { target: { value: '16' } })

    // 出力CSSが right/top で出る（left/bottom は出ない）
    fireEvent.click(screen.getByRole('button', { name: /次へ/ })) // ② → ③
    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    const after = /body::after \{[\s\S]*?\n\}/.exec(textarea.value)?.[0] ?? ''
    expect(after).toContain('right: 16px;')
    expect(after).toContain('top: 16px;')
    expect(after).not.toContain('left:')
    expect(after).not.toContain('bottom:')
  })

  it('クロップUIは画像があるときだけ出る（T8）', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))

    // 画像を入れる前は出さない（切り抜く対象が無い）
    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    fireEvent.click(screen.getByRole('button', { name: /新規プリセット/ }))
    expect(screen.queryByText('クロップ（切り抜き）')).not.toBeInTheDocument()

    // 画像を入れると出る。canvas が無い環境では寸法が取れないので、操作は無効のまま
    // （押して例外にならないこと＝縮退が効いていること。実際の切り抜きは実ブラウザで確認）。
    fireEvent.click(screen.getByRole('button', { name: '画像URL' }))
    fireEvent.change(screen.getByLabelText(/画像URL/), {
      target: { value: 'data:image/png;base64,AAAA' },
    })
    fireEvent.click(screen.getByRole('button', { name: /画像URLを反映/ }))
    expect(await screen.findByText(/画像を設定しました/)).toBeInTheDocument()

    expect(screen.getByText('クロップ（切り抜き）')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '余白を詰める' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '範囲を指定して切り抜き' })).toBeDisabled()
  })

  it('中央アンカーを選ぶと 50% + 中央寄せの transform が出る（T4）', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    const group = screen.getByRole('radiogroup', { name: /基準の位置/ })
    fireEvent.click(within(group).getByRole('radio', { name: '下中央' }))
    // 中央は「距離」ではなく符号付きのズレなので、ラベルの文言も変わる
    expect(screen.getByLabelText(/横中央からのズレ/)).toBeInTheDocument()
    // ズレを 0 にすると calc を出さず 50% のまま
    fireEvent.change(screen.getByLabelText(/横中央からのズレ/), { target: { value: '0' } })

    fireEvent.click(screen.getByRole('button', { name: /次へ/ }))
    const out = screen.getByRole('heading', { name: /出力 CSS/ }).closest('.panel')!
    const textarea = within(out as HTMLElement).getByRole<HTMLTextAreaElement>('textbox')
    const after = /body::after \{[\s\S]*?\n\}/.exec(textarea.value)?.[0] ?? ''
    expect(after).toContain('left: 50%;')
    expect(after).toContain('transform: translateX(-50%);')
    // 中央寄せ + ぴょこぴょこ（既定ON）で keyframe に中央寄せ分が織り込まれる
    expect(textarea.value).toContain('50% { transform: translateX(-50%) translateY(-10px); }')
  })

  it('A1 既定のプリセットでは距離の欄に余白の警告が出て、足りると補足になる', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    expect(document.querySelector('label[for="pr-left"]')?.textContent).toContain(
      '14px 以上にしてください',
    )
    expect(document.querySelector('label[for="pr-bottom"]')?.textContent).toContain(
      '14px 以上にしてください',
    )

    fireEvent.change(screen.getByLabelText(/左端からの距離/), { target: { value: '16' } })
    const left = document.querySelector('label[for="pr-left"]')?.textContent ?? ''
    expect(left).toContain('発話演出に必要な余白: 14px')
    expect(left).not.toContain('切れます')
  })

  it('A2 枠・後光の幅を変えると必要値が追従する', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    fireEvent.change(screen.getByLabelText(/枠・後光の幅/), { target: { value: '4' } })
    expect(document.querySelector('label[for="pr-bottom"]')?.textContent).toContain(
      '28px 以上にしてください',
    )
  })

  it('A3 上アンカーは縦に跳ね量を足し、中央アンカーの欄には出さない', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    const group = screen.getByRole('radiogroup', { name: /基準の位置/ })
    fireEvent.click(within(group).getByRole('radio', { name: '左上' }))
    expect(document.querySelector('label[for="pr-bottom"]')?.textContent).toContain(
      '24px 以上にしてください',
    )

    fireEvent.click(within(group).getByRole('radio', { name: '下中央' }))
    const left = document.querySelector('label[for="pr-left"]')?.textContent ?? ''
    expect(left).not.toContain('余白')
    expect(left).not.toContain('切れます')
  })

  it('A4 演出を全部 OFF にすると余白の表示が消える', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Discord ユーザーID'), {
      target: { value: '123456789012345678' },
    })
    fireEvent.click(screen.getByRole('button', { name: '追加' }))
    await addPresetWithImage('data:image/png;base64,AAAA')

    fireEvent.click(screen.getByRole('button', { name: /枠・後光/ }))
    fireEvent.click(screen.getByRole('button', { name: /ぴょこぴょこ/ }))

    const left = document.querySelector('label[for="pr-left"]')?.textContent ?? ''
    const bottom = document.querySelector('label[for="pr-bottom"]')?.textContent ?? ''
    expect(left).not.toContain('余白')
    expect(left).not.toContain('切れます')
    expect(bottom).not.toContain('余白')
    expect(bottom).not.toContain('切れます')
  })
})
