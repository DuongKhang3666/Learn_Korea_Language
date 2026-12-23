import { useEffect, useState } from 'preact/hooks'
import { Plus, Trash2 } from 'lucide-preact'
import * as R from '../data/repo'
import { customs, userVersion, type CustomWord } from '../data/user'
import { Card, Dialog, EmptyState, LevelBadge, Page, Pron, SpeakButton, TextField, toast } from '../ui/components'
import { nav } from '../ui/router'

export function MyWords() {
  userVersion.value
  const words = [...customs.values()].sort((a, b) => b.createdAt - a.createdAt)
  const [toDelete, setToDelete] = useState<CustomWord | null>(null)
  return (
    <Page title="Từ của tôi" footer={<button type="button" class="btn filled block" onClick={() => nav.go('/add/')}><Plus size={18} /> Thêm từ</button>}>
      {words.length === 0 && (
        <EmptyState title="Chưa có từ nào" body="Gặp từ mới khi xem phim, đọc truyện hay đi du lịch? Thêm vào đây, app sẽ đưa vào lịch ôn tập cho bạn. Câu bạn lưu bằng dấu trang ở phần Giao tiếp và Ngữ pháp cũng nằm ở đây." />
      )}
      <div class="list">
        {words.map((w) => (
          <div class="list-row" key={w.id}>
            <span class={`word-col title-l ${w.word.length > 8 ? 'sentence' : ''}`} lang="ko">{w.word}</span>
            <span class="grow">
              <Pron word={w.word} pron={w.pron} />
              <span class="small block clamp2">{w.meaning}</span>
              {w.note && <span class="tiny muted block">{w.note}</span>}
            </span>
            <SpeakButton text={w.word} small />
            <button type="button" class="icon-btn" aria-label={`Xoá ${w.word}`} onClick={() => setToDelete(w)}><Trash2 size={20} /></button>
          </div>
        ))}
      </div>
      {toDelete && (
        <Dialog
          title={`Xoá "${toDelete.word}"?`} body="Mục này và lịch ôn của nó sẽ bị xoá." confirm="Xoá"
          onCancel={() => setToDelete(null)}
          onConfirm={() => { R.deleteCustom(toDelete.id); setToDelete(null) }}
        />
      )}
    </Page>
  )
}

export function AddWord({ initial }: { initial: string }) {
  const [word, setWord] = useState(initial)
  const [pron, setPron] = useState('')
  const [meaning, setMeaning] = useState('')
  const [note, setNote] = useState('')
  const [review, setReview] = useState(true)
  const [suggestion, setSuggestion] = useState<R.SearchHit | null>(null)
  const [suggestions, setSuggestions] = useState<R.SearchHit[]>([])

  useEffect(() => {
    const t = setTimeout(() => {
      const s = R.suggest(word)
      setSuggestion(s)
      setSuggestions(word.trim() ? R.search(word).slice(0, 5) : [])
      if (s) {
        setPron((p) => p || s.pron)
        setMeaning((m) => m || s.meaning)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [word])

  const val = (f: (v: string) => void) => (e: Event) => f((e.target as HTMLInputElement).value)
  const hit = suggestion

  return (
    <Page title="Thêm từ mới">
      <p class="muted">Nhập từ tiếng Hàn. App tự điền cách đọc và nghĩa từ từ điển — bạn có thể sửa lại. Gõ từ đã chia (먹었어요) hoặc nghĩa tiếng Việt cũng tìm được.</p>
      <TextField label="Từ tiếng Hàn *" value={word} onInput={val(setWord)} lang="ko" />
      {suggestions.length > 0 && suggestion?.word !== word.trim() && (
        <Card>
          <div class="label">Có phải bạn muốn tìm?</div>
          <div class="list">
            {suggestions.map((s) => (
              <button type="button" class="list-row" key={s.word} onClick={() => { setWord(s.word); setPron(s.pron); setMeaning(s.meaning) }}>
                <span class="word-col title-l" lang="ko">{s.word}</span>
                <span class="grow"><Pron word={s.word} pron={s.pron} /><span class="small block ellipsis">{s.meaning}</span></span>
                <LevelBadge level={s.level} />
              </button>
            ))}
          </div>
        </Card>
      )}
      <TextField label="Cách đọc (nếu khác chữ viết)" value={pron} onInput={val(setPron)} />
      <TextField label="Nghĩa *" value={meaning} onInput={val(setMeaning)} multiline />
      <TextField label="Ghi chú (gặp ở đâu, câu ví dụ…)" value={note} onInput={val(setNote)} multiline />
      <label class="check-row"><input type="checkbox" checked={review} onChange={(e) => setReview((e.target as HTMLInputElement).checked)} /> Thêm vào lịch ôn tập</label>
      {hit?.level != null && hit.word === word.trim() && (
        <>
          <p class="small accent">Từ này có trong giáo trình TOPIK {hit.level} — bạn có thể thêm thẳng vào ôn tập (kèm ví dụ).</p>
          <button type="button" class="btn tonal block" onClick={() => { R.addToReview(R.wordKey(hit.word)); toast('Đã thêm vào ôn tập'); nav.back() }}>Thêm từ giáo trình vào ôn tập</button>
        </>
      )}
      <button
        type="button" class="btn filled block lg" disabled={!word.trim() || !meaning.trim()}
        onClick={() => { R.addCustom(word, pron, meaning, note, review); toast('Đã lưu vào Từ của tôi'); nav.back() }}
      >Lưu vào Từ của tôi</button>
    </Page>
  )
}
