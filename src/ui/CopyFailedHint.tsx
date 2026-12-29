export default function CopyFailedHint() {
  return (
    <p className="hint" style={{ color: 'var(--danger)' }} role="alert">
      コピーできませんでした。下の CSS を選択してあるので、Ctrl+C（Mac は ⌘+C）でコピーしてください。
      選択が外れたときは、CSS の欄を押して Ctrl+A（Mac は ⌘+A）で選び直せます。
    </p>
  )
}
