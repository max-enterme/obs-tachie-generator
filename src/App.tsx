import { useEffect, useRef, useState } from 'react'
import AppUserForm from './ui/AppUserForm'
import AppUserList from './ui/AppUserList'
import PresetPanel from './ui/PresetPanel'
import CombinePanel from './ui/CombinePanel'
import OutputPanel from './ui/OutputPanel'
import SeatPanel from './ui/SeatPanel'
import SeatOutputPanel from './ui/SeatOutputPanel'
import TachiePreview from './ui/TachiePreview'
import Stepper, { type StepDef } from './ui/Stepper'
import { useImageNaturalSize } from './ui/useImageNaturalSize'
import { changedElsewhere, loadState, readSaved, serializeState, STORAGE_KEY, writeSaved } from './lib/state'
import {
  makeDefaultPreset,
  makeDefaultSeat,
  newId,
  resolveDisplayName,
  seatPreset,
  type AppState,
  type AppUser,
  type Pairing,
  type Preset,
  type Selection,
  type Seat,
} from './lib/types'

const STEPS: StepDef[] = [
  { key: 'ユーザー', desc: 'Discord ID・名前' },
  { key: '立ち絵・演出', desc: 'プリセットを用意' },
  { key: '組み合わせ & 出力', desc: '選んで CSS を出す' },
  { key: '席（入れ替わり）', desc: '候補を並べて1ソースに' },
]

export default function App() {
  const [initialRaw] = useState(readSaved)
  const [initial] = useState(() => loadState(initialRaw))
  const [users, setUsers] = useState<AppUser[]>(initial.users)
  const [presets, setPresets] = useState<Preset[]>(initial.presets)
  const [pairings, setPairings] = useState<Pairing[]>(initial.pairings)
  const [selection, setSelection] = useState<Selection>(initial.selection)
  const [seats, setSeats] = useState<Seat[]>(initial.seats)
  const [step, setStep] = useState(0)
  // ②で編集中のプリセット（下段プレビュー用）。未指定なら先頭にフォールバック。
  const [focusPresetId, setFocusPresetId] = useState<string | null>(null)
  const [focusSeatId, setFocusSeatId] = useState<string | null>(null)
  const [seatPreviewUserId, setSeatPreviewUserId] = useState<string | null>(null)

  const lastSaved = useRef(initial)
  const [saveFailed, setSaveFailed] = useState(false)
  // 最後にこのタブで読んだ・書いた内容。保存されている内容がこれと違えば、別のタブが書き換えている。
  const seenRaw = useRef(initialRaw)
  const [conflict, setConflict] = useState(false)
  function persist(next: AppState) {
    // 画像を含む文字列化は時間がかかる。確認と書き込みの間に別のタブが割り込みにくいよう、先に済ませる。
    const raw = serializeState(next)
    if (changedElsewhere(seenRaw.current)) {
      setConflict(true)
      setSaveFailed(false)
      return false
    }
    const ok = writeSaved(raw)
    if (ok) {
      lastSaved.current = next
      seenRaw.current = raw
      setConflict(false)
    }
    setSaveFailed(!ok)
    return ok
  }

  useEffect(() => {
    // 復元直後と、ペアの保存が済んだ直後は画像を含む全設定を書き直さない。
    const saved = lastSaved.current
    if (
      users === saved.users && presets === saved.presets && pairings === saved.pairings &&
      selection === saved.selection && seats === saved.seats
    ) {
      setSaveFailed(false)
      return
    }
    persist({ users, presets, pairings, selection, seats })
  }, [users, presets, pairings, selection, seats])

  // 編集を始める前に気づけるよう、別のタブが保存した時点で知らせる。
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      // 別のタブが元の内容に戻しても、このタブに保存していない変更が残りうるので、案内はここでは消さない。
      if ((e.key === STORAGE_KEY || e.key === null) && changedElsewhere(seenRaw.current)) {
        setConflict(true)
        setSaveFailed(false)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const focusedPreset = presets.find((p) => p.id === focusPresetId) ?? presets[0] ?? null
  const focusedSeat = seats.find((s) => s.id === focusSeatId) ?? seats[0] ?? null
  const seatPreviewCandidate =
    focusedSeat?.candidates.find((c) => c.userId === seatPreviewUserId) ??
    focusedSeat?.candidates[0] ?? null
  const seatPreviewUser = seatPreviewCandidate
    ? users.find((u) => u.id === seatPreviewCandidate.userId) ?? null
    : null
  const seatPreviewPreset = seatPreviewCandidate
    ? presets.find((p) => p.id === seatPreviewCandidate.presetId) ?? null
    : null

  // 作業中選択の有効値（明示選択が無ければ先頭にフォールバック）。
  const effUserId =
    selection.userId && users.some((u) => u.id === selection.userId)
      ? selection.userId
      : users[0]?.id ?? null
  const effPresetId =
    selection.presetId && presets.some((p) => p.id === selection.presetId)
      ? selection.presetId
      : presets[0]?.id ?? null
  const selectedUser = users.find((u) => u.id === effUserId) ?? null
  const selectedPreset = presets.find((p) => p.id === effPresetId) ?? null
  // ②のプレビュー用の名前。プリセット単体は「誰」を持たないので、選択中（無ければ先頭）の
  // ユーザーの名前を仮に当てる（誰も居なければ TachiePreview 側の仮名にフォールバック）。
  const sampleNameText = selectedUser ? resolveDisplayName(selectedUser) : ''
  // 幅が原寸のプリセットでも名前の行揃えや立ち絵の描画サイズを使えるよう、画像の実サイズを測っておく。
  const focusedNatural = useImageNaturalSize(focusedPreset?.imageUrl)
  const selectedNatural = useImageNaturalSize(selectedPreset?.imageUrl)

  // --- users ---
  function addUser(user: AppUser) {
    setUsers((prev) => [...prev.filter((u) => u.id !== user.id), user])
  }
  function changeUser(next: AppUser) {
    setUsers((prev) => prev.map((u) => (u.id === next.id ? next : u)))
  }
  function removeUser(id: string) {
    setUsers((prev) => prev.filter((u) => u.id !== id))
    setPairings((prev) => prev.filter((p) => p.userId !== id))
    setSelection((s) => (s.userId === id ? { ...s, userId: null } : s))
    setSeats((prev) =>
      prev.map((seat) => ({
        ...seat,
        candidates: seat.candidates.filter((c) => c.userId !== id),
      })),
    )
  }

  // --- presets ---
  function addPreset() {
    const p = makeDefaultPreset(newId())
    setPresets((prev) => [...prev, p])
    setFocusPresetId(p.id)
  }
  function changePreset(next: Preset) {
    setPresets((prev) => prev.map((p) => (p.id === next.id ? next : p)))
  }
  // ステップを移動しても、画像ごとに最後に始めた操作だけを有効にする。
  const imageRequests = useRef(new Map<string, symbol>())
  function beginImageChange(id: string, field: 'imageUrl' | 'mouthImageUrl') {
    const key = `${id}:${field}`
    const request = Symbol()
    imageRequests.current.set(key, request)
    return () => imageRequests.current.get(key) === request
  }
  function changePresetImage(id: string, field: 'imageUrl' | 'mouthImageUrl', url: string) {
    // 取り込み中に変わった設定やもう一方の画像はそのまま残す。
    setPresets((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: url } : p)))
  }
  function removePreset(id: string) {
    imageRequests.current.delete(`${id}:imageUrl`)
    imageRequests.current.delete(`${id}:mouthImageUrl`)
    setPresets((prev) => prev.filter((p) => p.id !== id))
    setPairings((prev) => prev.filter((p) => p.presetId !== id))
    setFocusPresetId((cur) => (cur === id ? null : cur))
    setSelection((s) => (s.presetId === id ? { ...s, presetId: null } : s))
    setSeats((prev) =>
      prev.map((seat) => ({
        ...seat,
        candidates: seat.candidates.filter((c) => c.presetId !== id),
      })),
    )
  }

  // --- selection & saved pairings ---
  function selectUser(userId: string) {
    setSelection((s) => ({ ...s, userId }))
  }
  function selectPreset(presetId: string) {
    setSelection((s) => ({ ...s, presetId }))
  }
  function saveSelection() {
    if (effUserId == null || effPresetId == null) return
    const exists = pairings.some((p) => p.userId === effUserId && p.presetId === effPresetId)
    // 容量超過などで失敗したペアは「保存済み」の一覧に載せず、保存をやり直せるようにする。
    const next = {
      users, presets, selection, seats,
      pairings: exists ? pairings : [...pairings, { userId: effUserId, presetId: effPresetId }],
    }
    if (persist(next)) setPairings(next.pairings)
  }
  function recallPairing(pair: Pairing) {
    if (selection.userId === pair.userId && selection.presetId === pair.presetId) return
    setSelection({ userId: pair.userId, presetId: pair.presetId })
  }
  function removePairing(index: number) {
    setPairings((prev) => prev.filter((_, i) => i !== index))
  }

  function addSeat() {
    const seat = makeDefaultSeat(newId())
    setSeats((prev) => [...prev, seat])
    setFocusSeatId(seat.id)
    setSeatPreviewUserId(null)
  }
  function removeSeat(id: string) {
    setSeats((prev) => prev.filter((seat) => seat.id !== id))
    setFocusSeatId((current) => (current === id ? null : current))
    setSeatPreviewUserId(null)
  }
  function selectSeat(id: string) {
    setFocusSeatId(id)
    setSeatPreviewUserId(null)
  }
  function renameSeat(id: string, name: string) {
    setSeats((prev) => prev.map((seat) => (seat.id === id ? { ...seat, name } : seat)))
  }
  function changeSeatPosition(
    id: string,
    patch: Partial<Pick<Seat, 'anchorX' | 'anchorY' | 'left' | 'bottom'>>,
  ) {
    setSeats((prev) => prev.map((seat) => (seat.id === id ? { ...seat, ...patch } : seat)))
  }
  function previewCandidate(userId: string) {
    setSeatPreviewUserId(userId)
  }
  function addCandidate(seatId: string, candidate: Pairing) {
    setSeats((prev) =>
      prev.map((seat) => {
        if (seat.id !== seatId || seat.candidates.some((c) => c.userId === candidate.userId)) {
          return seat
        }
        return {
          ...seat,
          candidates: [...seat.candidates, { userId: candidate.userId, presetId: candidate.presetId }],
        }
      }),
    )
  }
  function moveCandidate(seatId: string, index: number, delta: -1 | 1) {
    setSeats((prev) =>
      prev.map((seat) => {
        if (seat.id !== seatId) return seat
        const target = index + delta
        if (target < 0 || target >= seat.candidates.length) return seat
        const candidates = [...seat.candidates]
        const candidate = candidates[index]
        candidates[index] = candidates[target]
        candidates[target] = candidate
        return { ...seat, candidates }
      }),
    )
  }
  function removeCandidate(seatId: string, index: number) {
    setSeats((prev) =>
      prev.map((seat) =>
        seat.id === seatId
          ? { ...seat, candidates: seat.candidates.filter((_, i) => i !== index) }
          : seat,
      ),
    )
  }

  function goto(next: number) {
    setStep(Math.max(0, Math.min(STEPS.length - 1, next)))
  }

  return (
    <div className="app">
      <header>
        <h1>OBS 立ち絵ジェネレーター</h1>
        <p>
          「誰（Discord ID）」と「見た目（立ち絵プリセット）」を別々に用意して、選んだ1組、または入れ替わりの席を出力します。
        </p>
        <p>
          <a className="guide-link" href={`${import.meta.env.BASE_URL}guide.html`}>
            はじめての方へ：使い方ガイド
          </a>
        </p>
      </header>

      {conflict && (
        <div className="tab-conflict" role="alert">
          <p>
            別のタブで設定が変わったため、このタブの変更は保存していません。
            読み直すと別のタブの内容になり、このタブで保存されていない変更は消えます。
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            読み直す
          </button>
        </div>
      )}

      <Stepper steps={STEPS} current={step} onJump={goto} />

      <div className="work">
        {step === 0 && (
          <section className="step-panel">
            <div className="step-head">
              <span className="step-num">1</span>
              <div>
                <h2>ユーザー登録</h2>
                <p className="lead">
                  立ち絵を出したい人（Discord ユーザーID＋表示名メモ）を登録します。
                  立ち絵画像はここでは持たせません（見た目はステップ②）。
                </p>
              </div>
            </div>
            <AppUserForm onAdd={addUser} />
            <AppUserList users={users} onRemove={removeUser} onChange={changeUser} />
          </section>
        )}

        {step === 1 && (
          <section className="step-panel">
            <div className="step-head">
              <span className="step-num">2</span>
              <div>
                <h2>立ち絵・演出（プリセット）</h2>
                <p className="lead">
                  再利用する見た目を作ります。立ち絵画像（アップロード⇄URLの切替）＋位置/サイズ＋発話演出を
                  1セットに。変更は下のプレビューに即反映されます。
                </p>
              </div>
            </div>
            <PresetPanel
              presets={presets}
              editingId={focusedPreset?.id ?? null}
              onSelect={setFocusPresetId}
              onAdd={addPreset}
              onRemove={removePreset}
              onChange={changePreset}
              beginImageChange={beginImageChange}
              onImageChange={changePresetImage}
              imageNaturalWidth={focusedNatural?.width ?? null}
            />
            <TachiePreview
              preset={focusedPreset}
              nameText={sampleNameText}
              sampleWhenEmpty
              title="プレビュー"
            />
          </section>
        )}

        {step === 2 && (
          <section className="step-panel">
            <div className="step-head">
              <span className="step-num">3</span>
              <div>
                <h2>組み合わせ & 出力</h2>
                <p className="lead">
                  ユーザーとプリセットを選ぶと、その1組の CSS が下に出ます。ユーザーを変えれば
                  IDだけ差し替わり、見た目は据え置き。よく使う組は「保存」で貯めて呼び戻せます。
                </p>
              </div>
            </div>
            <div className="combine-grid">
              <CombinePanel
                users={users}
                presets={presets}
                pairings={pairings}
                userId={effUserId}
                presetId={effPresetId}
                onSelectUser={selectUser}
                onSelectPreset={selectPreset}
                saveFailed={saveFailed}
                conflict={conflict}
                onSave={saveSelection}
                onRecall={recallPairing}
                onRemove={removePairing}
              />
              <TachiePreview
                preset={selectedPreset}
                nameText={selectedUser ? resolveDisplayName(selectedUser) : ''}
                title="プレビュー"
              />
            </div>
            <OutputPanel
              user={selectedUser}
              preset={selectedPreset}
              imageNaturalWidth={selectedNatural?.width ?? null}
              imageNaturalHeight={selectedNatural?.height ?? null}
            />
          </section>
        )}

        {step === 3 && (
          <section className="step-panel">
            <div className="step-head">
              <span className="step-num">4</span>
              <div>
                <h2>席（入れ替わり）</h2>
                <p className="lead">
                  1 つのブラウザソースに候補を並べておくと、通話にいる人の立ち絵がその席に出ます。何人か同時にいるときはリストの上の人を出し、誰もいないときは何も出しません。
                </p>
              </div>
            </div>
            <SeatPanel
              seats={seats}
              seat={focusedSeat}
              users={users}
              presets={presets}
              previewUserId={seatPreviewCandidate?.userId ?? null}
              onAddSeat={addSeat}
              onRemoveSeat={removeSeat}
              onSelectSeat={selectSeat}
              onRenameSeat={renameSeat}
              onChangeSeatPosition={changeSeatPosition}
              onPreviewCandidate={previewCandidate}
              onMoveCandidate={moveCandidate}
              onRemoveCandidate={removeCandidate}
              onAddCandidate={addCandidate}
            />
            <div className="combine-grid">
              <SeatOutputPanel seat={focusedSeat} users={users} presets={presets} />
              <TachiePreview
                preset={
                  seatPreviewPreset && focusedSeat
                    ? { ...seatPreset(seatPreviewPreset, focusedSeat), hideWhenAway: true }
                    : null
                }
                nameText={seatPreviewUser ? resolveDisplayName(seatPreviewUser) : ''}
                title={
                  seatPreviewUser
                    ? `プレビュー（${seatPreviewUser.name || seatPreviewUser.id}）`
                    : 'プレビュー'
                }
              />
            </div>
          </section>
        )}

        <div className="stepnav">
          <button
            className="ghost"
            onClick={() => goto(step - 1)}
            style={{ visibility: step === 0 ? 'hidden' : 'visible' }}
          >
            ← 戻る
          </button>
          <div className="spacer" />
          <span className="label">
            ステップ {step + 1} / {STEPS.length}
          </span>
          <button
            className="primary"
            onClick={() => goto(step + 1)}
            disabled={step === STEPS.length - 1}
          >
            次へ →
          </button>
        </div>
      </div>
    </div>
  )
}
