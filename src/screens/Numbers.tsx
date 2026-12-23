import { NUM_KINDS, numberQuestion, type NumKind } from '../data/numberDrill'
import * as R from '../data/repo'
import { canSpeak } from '../data/tts'
import { Card, Chip, Segmented } from '../ui/components'
import { useKept } from '../ui/router'
import { Drill, type DrillQ } from './Drill'

type Mode = 'mix' | 'read' | 'listen'

function makeQuestions(kinds: NumKind[], mode: Mode): DrillQ[] {
  const seen = new Set<string>()
  const out: DrillQ[] = []
  for (let i = 0; out.length < 12 && i < 100; i++) {
    const kind = kinds[i % kinds.length]
    const wantListen = (mode === 'listen' || (mode === 'mix' && out.length % 2 === 1))
    let q = numberQuestion(kind, wantListen)
    const listen = wantListen && canSpeak(q.say)
    if (wantListen && !listen) q = numberQuestion(kind, false)
    if (seen.has(q.shown)) continue
    seen.add(q.shown)
    out.push({
      label: listen ? 'Nghe và chọn số đúng' : 'Đọc thế nào cho đúng?', options: q.options, answer: q.answer,
      listen: listen ? q.say : undefined, say: listen ? undefined : q.say,
      prompt: listen ? undefined : <><div class="number-face" lang="ko">{q.shown}</div>{kind !== 'PHONE' && <div class="muted">{q.vi}</div>}</>,
      note: <><b lang="ko">{q.shown} → {q.say}</b><br />{NUM_KINDS.find((k) => k.id === kind)!.note}</>,
      recap: { ko: `${q.shown} → ${q.say}`, vi: q.vi },
    })
  }
  return R.shuffle(out)
}

/** Luyện số đếm: đồ vật, giờ, ngày, tiền, số điện thoại. */
export function Numbers() {
  const [st, set] = useKept<{ kinds: NumKind[]; mode: Mode }>('num-setup', () => ({ kinds: ['COUNT', 'TIME', 'DATE', 'MONEY'], mode: 'mix' }))
  const toggle = (k: NumKind) => {
    if (!st.kinds.includes(k)) set({ kinds: [...st.kinds, k] })
    else if (st.kinds.length > 1) set({ kinds: st.kinds.filter((x) => x !== k) })
  }
  return (
    <Drill id="num" title="Số đếm" make={() => makeQuestions(st.kinds, st.mode)} setup={
      <>
        <p class="body-l">Tiếng Hàn có hai hệ số. Luyện để nghe giá tiền, giờ hẹn là hiểu ngay.</p>
        <Card>
          <div class="title-s">Nội dung</div>
          <div class="chips">{NUM_KINDS.map((k) => <Chip key={k.id} selected={st.kinds.includes(k.id)} onClick={() => toggle(k.id)}>{k.title}</Chip>)}</div>
        </Card>
        <Card>
          <div class="title-s">Dạng bài</div>
          <Segmented value={st.mode} options={[{ id: 'mix', label: 'Trộn' }, { id: 'read', label: 'Đọc số' }, { id: 'listen', label: 'Nghe số' }]} onChange={(mode) => set({ mode })} />
        </Card>
        <Card>
          <div class="title-s">Dùng hệ số nào?</div>
          {NUM_KINDS.map((k) => <p class="small" key={k.id}><b>{k.title}.</b> {k.note}</p>)}
        </Card>
      </>
    } />
  )
}
