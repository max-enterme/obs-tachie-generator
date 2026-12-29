/**
 * 画像ソースの解決。Streamkit オーバーレイの CSP(`img-src`)で表示できるホストの URL は
 * そのまま使い、それ以外は data URI に変換して埋め込む。ユーザーが明示指定もできる。
 *
 * 注意: 許可ホスト一覧は「実用上安全と分かっている範囲」のベストエフォート。厳密な CSP は
 * Streamkit 側の更新で変わりうるため、判定できないものは data URI 化(またはアップロード)に倒す。
 */

import { resizeDataUri } from './image'

/** どうやって画像を CSS に載せるか。 */
export type ImageSourceMode = 'auto' | 'url' | 'dataUri'

/** Streamkit の CSP `img-src` が許可すると分かっているホスト(サフィックス一致)。 */
export const STREAMKIT_ALLOWED_HOST_SUFFIXES = [
  'discordapp.com',
  'discord.com',
  'discordapp.net',
  'imgur.com',
] as const

/** data URI か。 */
export function isDataUri(url: string): boolean {
  return /^data:/i.test(url.trim())
}

/**
 * その URL が Streamkit の CSP で「そのまま表示できる」と判断できるか。
 * data:/blob: は埋め込み系なので true。http(s) はホストが許可リストのサフィックスに一致すれば true。
 */
export function isStreamkitAllowedImageUrl(url: string): boolean {
  const u = url.trim()
  if (/^(data|blob):/i.test(u)) return true
  let parsed: URL
  try {
    parsed = new URL(u)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
  const host = parsed.hostname.toLowerCase()
  return STREAMKIT_ALLOWED_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  )
}

/**
 * その URL が「時間で失効する」種類か（＝そのまま使うと後で表示されなくなる）。
 * Discord の添付/メディア CDN は 2023 以降 署名付きURL（`?ex=&is=&hm=`）で約24時間で失効する。
 * 立ち絵に貼りがちな `cdn.discordapp.com/attachments/...` `media.discordapp.net/...` を検知する。
 * （絵文字・アバター等の署名なし URL は失効しないので対象外。）
 */
export function isExpiringImageUrl(url: string): boolean {
  const u = url.trim()
  let parsed: URL
  try {
    parsed = new URL(u)
  } catch {
    return false
  }
  const host = parsed.hostname.toLowerCase()
  const isDiscordCdn = host.endsWith('discordapp.com') || host.endsWith('discordapp.net')
  if (!isDiscordCdn) return false
  const hasSignature = parsed.searchParams.has('hm') || parsed.searchParams.has('ex')
  const isAttachment = /\/(ephemeral-)?attachments\//.test(parsed.pathname)
  return hasSignature || isAttachment
}

/** 外部 URL を取得して data URI に変換する。CORS 非対応ホストでは失敗しうる。 */
export async function urlToDataUri(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30_000)
  let blob: Blob
  try {
    const res = await fetch(url, { mode: 'cors', signal: controller.signal })
    if (!res.ok) throw new Error(`画像の取得に失敗しました (HTTP ${res.status})`)
    blob = await res.blob()
  } finally {
    clearTimeout(timer)
  }
  if (!blob.type.startsWith('image/')) {
    throw new Error('画像として取得できませんでした')
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('変換に失敗しました'))
    reader.readAsDataURL(blob)
  })
}

/** 解決結果。`imageUrl` が実際に CSS へ載る値、`note` は UI 表示用の説明。 */
export interface ResolvedImageSource {
  imageUrl: string
  /** 実際にどう載ったか。 */
  applied: 'url' | 'dataUri'
  /** ユーザー向けの一言(空なら特記なし)。 */
  note: string
  /** 想定通りにできなかった場合の警告(空なら問題なし)。 */
  warning: string
}

/**
 * モードに従って入力 URL を解決する。
 * - `url`    : そのまま使う（リモート URL は触れないので `maxWidth` リサイズは非対象）。
 * - `dataUri`: data URI 化(失敗したら URL のままにして警告)。変換後、`maxWidth` があれば縮小して埋め込む。
 * - `auto`   : 許可ホストなら URL のまま、そうでなければ data URI 化を試み、失敗したら URL のまま＋警告。
 *              data URI 化した場合のみ `maxWidth` リサイズを適用。
 *
 * `maxWidth`（px, 0/未指定でリサイズなし）は「URL→dataURI 変換して埋め込む」ときだけ効く。
 */
export async function resolveImageSource(
  input: string,
  mode: ImageSourceMode = 'auto',
  maxWidth?: number,
): Promise<ResolvedImageSource> {
  const url = input.trim()

  if (isDataUri(url)) {
    return { imageUrl: url, applied: 'dataUri', note: 'data URI（埋め込み済み）', warning: '' }
  }

  if (mode === 'url') {
    let warning = ''
    if (isExpiringImageUrl(url)) {
      warning =
        'Discord のリンクは約24時間で失効します。恒久運用は「data URI に変換」かアップロードを推奨。'
    } else if (!isStreamkitAllowedImageUrl(url)) {
      warning = 'このホストは Streamkit の CSP で弾かれる可能性があります（表示されないかも）。'
    }
    return { imageUrl: url, applied: 'url', note: 'URL のまま使用', warning }
  }

  if (mode === 'dataUri') {
    try {
      const dataUri = await resizeDataUri(await urlToDataUri(url), { maxWidth })
      return { imageUrl: dataUri, applied: 'dataUri', note: 'data URI に変換して埋め込み', warning: '' }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      return {
        imageUrl: url,
        applied: 'url',
        note: 'URL のまま使用',
        warning:
          'data URI に変換できませんでした（CORS 等）。画像をダウンロードしてアップロードしてください。',
      }
    }
  }

  // auto
  const expiring = isExpiringImageUrl(url)
  // 許可ホスト かつ 失効しない（imgur 等）→ URL のまま。Discord 添付は失効するので下で埋め込む。
  if (isStreamkitAllowedImageUrl(url) && !expiring) {
    return {
      imageUrl: url,
      applied: 'url',
      note: '許可ホストなので URL のまま使用',
      warning: '',
    }
  }
  try {
    const dataUri = await resizeDataUri(await urlToDataUri(url), { maxWidth })
    return {
      imageUrl: dataUri,
      applied: 'dataUri',
      note: expiring
        ? 'Discord のリンクは失効するため data URI に変換して埋め込み'
        : '非許可ホストのため data URI に変換して埋め込み',
      warning: '',
    }
  } catch (error) {
    // 応答が止まった URL で元の画像を上書きせず、取り込み失敗として扱う。
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    return {
      imageUrl: url,
      applied: 'url',
      note: 'URL のまま使用',
      warning: expiring
        ? 'Discord のリンクは約24時間で失効しますが、変換にも失敗しました。ダウンロードしてアップロードしてください。'
        : '非許可ホストですが data URI 変換に失敗しました（CORS 等）。ダウンロードしてアップロード推奨。',
    }
  }
}
