import { useState } from 'react'

const idle = { busy: false, info: '', error: '' }

/** 取り込み中の表示と結果は、操作したプリセットの欄にだけ出す。 */
export function useImageImport(id: string | null, begin: (id: string) => () => boolean) {
  const [statuses, setStatuses] = useState<Record<string, typeof idle>>({})

  function update(status: Partial<typeof idle>) {
    if (id === null) return
    setStatuses((prev) => ({ ...prev, [id]: { ...idle, ...status } }))
  }

  function clear(error = '') {
    if (id === null) return
    begin(id)
    update({ error })
  }

  async function run(
    load: () => Promise<{ url: string; info: string }>,
    apply: (url: string) => void,
  ) {
    if (id === null) return
    const isCurrent = begin(id)
    update({ busy: true })
    try {
      const { url, info } = await load()
      if (!isCurrent()) return
      apply(url)
      update({ info })
    } catch {
      if (isCurrent()) update({ error: '画像の読み込みに失敗しました。' })
    }
  }

  return { ...(id === null ? idle : statuses[id] ?? idle), run, clear }
}
