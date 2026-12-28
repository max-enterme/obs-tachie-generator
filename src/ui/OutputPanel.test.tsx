import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import OutputPanel from './OutputPanel'
import { makeDefaultPreset, type NameLabel } from '../lib/types'

const USER = { id: '111111111111111111', name: 'ゲストA', displayName: '' }

function show(label: Partial<NameLabel>, imageNaturalWidth: number | null = null) {
  const base = makeDefaultPreset('p')
  const preset = { ...base, nameLabel: { ...base.nameLabel, show: true, ...label } }
  render(<OutputPanel user={USER} preset={preset} imageNaturalWidth={imageNaturalWidth} />)
}

afterEach(cleanup)

describe('名前の設定が出力に入らないときの警告', () => {
  it('左揃え + 立ち絵の幅いっぱいの帯では、帯の幅だけを挙げる', () => {
    show({ align: 'left', background: true, fit: 'stretch' })
    const warning = screen.getByRole('status')
    expect(warning).toHaveTextContent('名前表示の「帯の幅（立ち絵の幅いっぱい）」は出力に入っていません')
    expect(warning).not.toHaveTextContent('行揃え')
  })

  it('行揃えだけなら行揃えだけを挙げる', () => {
    show({ align: 'right' })
    const warning = screen.getByRole('status')
    expect(warning).toHaveTextContent('名前表示の「行揃え（右）」は出力に入っていません')
    expect(warning).not.toHaveTextContent('帯の幅')
  })

  it('両方なら両方を挙げる', () => {
    show({ align: 'center', background: true, fit: 'stretch' })
    expect(screen.getByRole('status')).toHaveTextContent('名前表示の「行揃え（中央）」と「帯の幅（立ち絵の幅いっぱい）」は出力に入っていません')
  })

  it('立ち絵の幅が測れていれば警告しない', () => {
    show({ align: 'center', background: true, fit: 'stretch' }, 600)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
