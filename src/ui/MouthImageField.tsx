import { useEffect, useState } from 'react'
import { useImageImport } from './useImageImport'
import { fileToDataUri, isWithinSizeLimit, measureNaturalSize } from '../lib/image'
import { resolveImageSource } from '../lib/imageSource'
import { mouthAspectNote } from '../lib/mouth'
import { mouthIntervalForPreset, MOUTH_PER_MOVE_CHOICES, resolveMouthPerMove, type Preset } from '../lib/types'

interface Props {
  preset: Preset
  maxWidth: number
  onChange: (preset: Preset) => void
  beginImageChange: () => () => boolean
  onImageChange: (url: string) => void
}

export default function MouthImageField({ preset, maxWidth, onChange, beginImageChange, onImageChange }: Props): JSX.Element {
  const [url, setUrl] = useState('')
  const { busy, info, error, run, clear } = useImageImport(preset.id, beginImageChange)
  const [baseSize, setBaseSize] = useState<{width:number;height:number}|null>(null)
  const [mouthSize, setMouthSize] = useState<{width:number;height:number}|null>(null)
  const base = preset.imageUrl
  const mouth = preset.mouthImageUrl
  useEffect(() => { let live=true; setBaseSize(null); void measureNaturalSize(base).then(v=>{if(live)setBaseSize(v)}); return ()=>{live=false} }, [base])
  useEffect(() => { let live=true; setMouthSize(null); if(mouth) void measureNaturalSize(mouth).then(v=>{if(live)setMouthSize(v)}); return ()=>{live=false} }, [mouth])
  const note = mouthAspectNote(baseSize, mouthSize)
  const enabled = Boolean(base)
  function applyUrl() {
    if (!url.trim()) return clear('画像URLを入力してください。')
    return run(async () => {
      const resolved = await resolveImageSource(url, 'auto', maxWidth > 0 ? maxWidth : undefined)
      return {
        url: resolved.imageUrl,
        info: `口開き絵を設定しました（${resolved.note}）。${resolved.warning ? `／⚠️ ${resolved.warning}` : ''}`,
      }
    }, onImageChange)
  }
  function onFile(file?: File) {
    if (!file) return
    if (!isWithinSizeLimit(file)) return clear('画像が大きすぎます（8MB まで）。')
    return run(async () => ({
      url: await fileToDataUri(file, { maxWidth: maxWidth > 0 ? maxWidth : undefined }),
      info: '口開き絵を設定しました（data URI 埋め込み）。',
    }), onImageChange)
  }
  return <>
    <div className="subhead">口パク（任意）</div>
    <p>話している間だけ、立ち絵と『口開き』の絵を交互に切り替えます。声の大きさには連動しません。</p>
    <small>立ち絵と同じ縦横比・同じ構図で用意してください（立ち絵だけを切り抜くとズレます）</small>
    {!enabled && <p className="hint" style={{ color: 'var(--warn)' }} role="status">先に上の「立ち絵画像」を設定してください。</p>}
    <div className="field"><label htmlFor="pr-mouth-file">口開き絵のアップロード</label><input id="pr-mouth-file" type="file" accept="image/*" disabled={!enabled || busy} onClick={e=>{e.currentTarget.value=''}} onChange={e=>void onFile(e.currentTarget.files?.[0])}/></div>
    <div className="field"><label htmlFor="pr-mouth-url">口開き絵のURL</label><input id="pr-mouth-url" type="url" value={url} disabled={!enabled || busy} onChange={e=>setUrl(e.target.value)}/></div>
    <button type="button" disabled={!enabled || busy} onClick={()=>void applyUrl()}>口開き絵のURLを反映</button>
    {mouth && <div className="preset-image-row"><span className="thumb lg"><img src={mouth} alt="口開き絵"/></span><button type="button" onClick={()=>{clear(); onChange({...preset,mouthImageUrl:undefined,mouthPerMove:undefined})}}>口開き絵を外す</button></div>}
    <div className="field"><label htmlFor="pr-mouth-per-move">口パクの回数（動き1回あたり）</label>{!mouth && enabled && <small>口開き絵を設定すると使えます</small>}<select id="pr-mouth-per-move" disabled={!enabled || !mouth} value={resolveMouthPerMove(preset.mouthPerMove)} onChange={e=>onChange({...preset,mouthPerMove:Number(e.target.value)})}>{MOUTH_PER_MOVE_CHOICES.map(n=><option key={n} value={n}>{n}回</option>)}</select><small>{`「動きの速さ・周期」に合わせて開閉します（いまは ${Math.round(mouthIntervalForPreset(preset) * 10) / 10}ms で 口閉じ→口開き→口閉じ）`}</small></div>
    {note && <p className="hint" style={{color:'var(--danger)'}} role="alert">{note}</p>}{busy && <p className="hint">処理中…</p>}{info && <p className="hint">{info}</p>}{error && <p className="hint" style={{color:'var(--danger)'}} role="alert">{error}</p>}
  </>
}
