import { useRef, useState } from 'react'
import { copyText } from '../lib/download'

/** CSS のコピー。失敗したら欄の中身を選択し、手でコピーできるようにする。 */
export function useCopyCss(css: string | null | undefined) {
  const [copied, setCopied] = useState(false)
  // 失敗したときの CSS。別のユーザーや席の CSS に変わったら、選択も外れるので案内を消す。
  const [failedCss, setFailedCss] = useState<string | null>(null)
  if (failedCss !== null && failedCss !== css) setFailedCss(null)
  const cssRef = useRef<HTMLTextAreaElement>(null)

  async function onCopy() {
    if (!css) return
    const ok = await copyText(css)
    setCopied(ok)
    setFailedCss(ok ? null : css)
    if (ok) {
      window.setTimeout(() => setCopied(false), 1500)
    } else {
      cssRef.current?.focus()
      cssRef.current?.select()
    }
  }

  return { copied, failed: failedCss !== null && failedCss === css, cssRef, onCopy }
}
