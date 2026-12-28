import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isDataUri,
  isExpiringImageUrl,
  isStreamkitAllowedImageUrl,
  resolveImageSource,
} from './imageSource'

describe('isDataUri', () => {
  it('data URI を判定する', () => {
    expect(isDataUri('data:image/png;base64,AAAA')).toBe(true)
    expect(isDataUri('  data:image/png;base64,AAAA')).toBe(true)
    expect(isDataUri('https://ex.com/a.png')).toBe(false)
  })
})

describe('isExpiringImageUrl', () => {
  it('Discord の署名付き添付/メディアURLは失効扱い', () => {
    expect(
      isExpiringImageUrl(
        'https://cdn.discordapp.com/attachments/1/2/a.png?ex=abc&is=def&hm=deadbeef',
      ),
    ).toBe(true)
    expect(
      isExpiringImageUrl('https://media.discordapp.net/attachments/1/2/a.png'),
    ).toBe(true)
  })

  it('署名なしの Discord CDN（絵文字・アバター）は失効扱いにしない', () => {
    expect(isExpiringImageUrl('https://cdn.discordapp.com/emojis/12345.png')).toBe(false)
    expect(isExpiringImageUrl('https://cdn.discordapp.com/avatars/1/abc.png')).toBe(false)
  })

  it('imgur・その他ホスト・不正URLは失効扱いにしない', () => {
    expect(isExpiringImageUrl('https://i.imgur.com/x.png')).toBe(false)
    expect(isExpiringImageUrl('https://example.pages.dev/x.png')).toBe(false)
    expect(isExpiringImageUrl('not a url')).toBe(false)
  })
})

describe('isStreamkitAllowedImageUrl', () => {
  it('data:/blob: は許可', () => {
    expect(isStreamkitAllowedImageUrl('data:image/png;base64,AAAA')).toBe(true)
    expect(isStreamkitAllowedImageUrl('blob:https://x/y')).toBe(true)
  })

  it('Discord 系ホストは許可', () => {
    expect(isStreamkitAllowedImageUrl('https://cdn.discordapp.com/x.png')).toBe(true)
    expect(isStreamkitAllowedImageUrl('https://media.discordapp.net/x.png')).toBe(true)
    expect(isStreamkitAllowedImageUrl('https://images.discord.com/x.png')).toBe(true)
  })

  it('imgur は許可', () => {
    expect(isStreamkitAllowedImageUrl('https://i.imgur.com/x.png')).toBe(true)
    expect(isStreamkitAllowedImageUrl('https://imgur.com/x.png')).toBe(true)
  })

  it('サフィックスの偽装は弾く', () => {
    expect(isStreamkitAllowedImageUrl('https://discordapp.com.evil.example/x.png')).toBe(
      false,
    )
    expect(isStreamkitAllowedImageUrl('https://notimgur.com/x.png')).toBe(false)
  })

  it('任意ホスト（Cloudflare Pages 等）は非許可', () => {
    expect(isStreamkitAllowedImageUrl('https://example.pages.dev/x.png')).toBe(false)
    expect(isStreamkitAllowedImageUrl('https://ytama-asset.example/x.png')).toBe(false)
  })

  it('不正な URL は非許可', () => {
    expect(isStreamkitAllowedImageUrl('not a url')).toBe(false)
    expect(isStreamkitAllowedImageUrl('')).toBe(false)
  })
})

describe('resolveImageSource（maxWidth は「URLのまま」には効かない）', () => {
  it('url モードはリサイズ対象外・URL をそのまま返す', async () => {
    const r = await resolveImageSource('https://cdn.discordapp.com/x.png', 'url', 100)
    expect(r.applied).toBe('url')
    expect(r.imageUrl).toBe('https://cdn.discordapp.com/x.png')
  })

  it('auto + 許可ホストは URL のまま（変換しない＝リサイズ対象外）', async () => {
    const r = await resolveImageSource('https://i.imgur.com/x.png', 'auto', 100)
    expect(r.applied).toBe('url')
    expect(r.imageUrl).toBe('https://i.imgur.com/x.png')
  })

  it('入力が data URI ならそのまま（変換なし）', async () => {
    const r = await resolveImageSource('data:image/png;base64,AAAA', 'auto', 100)
    expect(r.applied).toBe('dataUri')
    expect(r.imageUrl).toBe('data:image/png;base64,AAAA')
  })
})

describe('Discord の画像を埋め込めなかったとき', () => {
  const URL_EXPIRING = 'https://cdn.discordapp.com/attachments/1/2/a.png?ex=1&is=2&hm=3'
  const guide = readFileSync('public/guide.html', 'utf8')
  afterEach(() => vi.unstubAllGlobals())

  it('期限付きのリンクのまま残し、出る警告を使い方ガイドが同じ文で案内している', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('CORS')))
    const r = await resolveImageSource(URL_EXPIRING, 'auto')
    expect(r.applied).toBe('url')
    expect(r.imageUrl).toBe(URL_EXPIRING)
    expect(r.warning).not.toBe('')
    expect(guide).toContain(`⚠️ ${r.warning}`)
  })

  it('ガイドに出てくるボタン・欄の名前は画面と同じ', () => {
    const panel = readFileSync('src/ui/PresetPanel.tsx', 'utf8')
    const section = guide.slice(guide.indexOf('画像の URL を貼ったら注意が出た'))
    for (const label of ['URL の扱い', 'アップロード', '画像を設定しました']) {
      expect(section).toContain(label)
      expect(panel).toContain(label)
    }
  })
})
