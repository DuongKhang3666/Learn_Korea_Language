import { useEffect, useMemo, useState } from 'preact/hooks'
import { Check, Plus, Search, X } from 'lucide-preact'
import { content, type DictEntry } from '../data/content'
import * as R from '../data/repo'
import { userVersion } from '../data/user'
import { Card, EmptyState, HanViet, LevelBadge, Page, Pron, SpeakButton, WordDetails, WordFace } from '../ui/components'
import { nav } from '../ui/router'

let lastQuery = ''

export function Dict() {
  const [query, setQuery] = useState(lastQuery)
  const [results, setResults] = useState<R.SearchHit[]>(() => (lastQuery ? R.search(lastQuery) : []))

  useEffect(() => {
    lastQuery = query
    if (!query.trim()) { setResults([]); return }
    const t = setTimeout(() => setResults(R.search(query)), 200)
    return () => clearTimeout(t)
  }, [query])

  return (
    <div class="page tab-page-full">
      <header class="tab-header column">
        <h1 class="headline">Tra từ</h1>
        <div class="search">
          <Search size={20} />
          <input
            type="search" value={query} enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellcheck={false}
            placeholder="Tiếng Hàn, tiếng Việt, ㅎㄱ, hakgyo…" aria-label="Tìm từ"
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          {query && <button type="button" class="icon-btn sm" aria-label="Xoá" onClick={() => setQuery('')}><X size={18} /></button>}
        </div>
      </header>
      <main class="page-body flush">
        {!query.trim() ? (
          <>
            <EmptyState title="Từ điển Hàn – Việt" body="Hơn 54.000 mục từ của Viện Quốc ngữ Hàn Quốc, dùng được khi không có mạng." />
            <div class="list">
              {([['먹었어요', 'từ đã chia, tự tìm về dạng gốc 먹다'], ['ㅎㄱ', 'chỉ gõ phụ âm đầu: 학교, 한국…'], ['trường học', 'nghĩa tiếng Việt'], ['học sinh', 'âm Hán Việt'], ['hakgyo', 'phiên âm La-tinh']] as const).map(([q, note]) => (
                <button type="button" class="list-row" key={q} onClick={() => setQuery(q)}>
                  <span class="title-m try-q">{q}</span><span class="small muted grow">{note}</span>
                </button>
              ))}
            </div>
          </>
        ) : results.length === 0 ? (
          <EmptyState title="Không tìm thấy" body="Thử gõ ít chữ hơn, hoặc gõ dạng từ điển (kết thúc bằng 다 với động từ, tính từ)." />
        ) : (
          <div class="list">
            {results.map((h) => (
              <button type="button" class="list-row" key={h.word} onClick={() => nav.go(`/word/${h.word}`)}>
                <span class="grow">
                  <span class="row gap-s">
                    <span class="title-l" lang="ko">{h.word}</span>
                    {h.hanja && <span class="small muted" lang="ko-Hani">{h.hanja}</span>}
                    <LevelBadge level={h.level} />
                  </span>
                  <Pron word={h.word} pron={h.pron} class="small" />
                  <span class="small muted clamp2 block">{h.meaning}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

function parseSenses(e: DictEntry): [string, string][] {
  try { return JSON.parse(e.senses) as [string, string][] } catch { return [] }
}

function Entry({ e, many }: { e: DictEntry; many: boolean }) {
  const senses = parseSenses(e)
  return (
    <div class="dict-entry">
      <div class="row gap-s wrap-row">
        <span class="title-m" lang="ko">{e.word}{many && e.hom > 0 && <sup>{e.hom}</sup>}</span>
        <Pron word={e.word} pron={e.pron} class="small" />
        {e.pos && <span class="tag">{e.pos}</span>}
      </div>
      <HanViet hanja={e.hanja} hanViet={e.hanViet} left />
      <ol class="defs">
        {senses.map(([gloss, def], i) => (
          <li key={i}>{gloss ? <b>{gloss}</b> : null}{def && <div class={gloss ? 'small muted' : ''}>{def}</div>}</li>
        ))}
      </ol>
    </div>
  )
}

/** Chi tiết một từ: nghĩa trong giáo trình, mục từ điển, quán ngữ, thêm vào ôn tập. */
export function WordPage({ word }: { word: string }) {
  userVersion.value
  const data = useMemo(() => {
    const w = content.word(word)
    const dict = content.dictExact(word)
    return { item: w ? R.wordToItem(w) : null, dict, idioms: [...word].length >= 1 && dict.length ? content.idioms(word + ' ') : [], forms: dict.length || w ? [] : R.dictionaryForms(word) }
  }, [word])
  const inReview = R.isInReview(R.wordKey(word))
  const it = data.item

  return (
    <Page title={word}>
      {it ? (
        <>
          <Card>
            <div class="row end"><LevelBadge level={it.level} /></div>
            <WordDetails item={it} />
          </Card>
          {inReview ? (
            <button type="button" class="btn outlined block" disabled><Check size={18} /> Đã có trong lịch ôn tập</button>
          ) : (
            <button type="button" class="btn filled block" onClick={() => R.addToReview(it.key)}><Plus size={18} /> Thêm vào ôn tập</button>
          )}
        </>
      ) : (
        <>
          <Card>
            <div class="column center"><WordFace text={word} /><SpeakButton text={word} /></div>
          </Card>
          <button type="button" class="btn filled block" onClick={() => nav.go(`/add/${word}`)}><Plus size={18} /> Thêm vào Từ của tôi</button>
        </>
      )}
      {data.forms.length > 0 && (
        <Card>
          <div class="title-s">Có thể là dạng chia của</div>
          <div class="list">
            {data.forms.map((h) => (
              <button type="button" class="list-row" key={h.word} onClick={() => nav.go(`/word/${h.word}`)}>
                <span class="title-l word-col" lang="ko">{h.word}</span><span class="small grow clamp2">{h.meaning}</span>
              </button>
            ))}
          </div>
        </Card>
      )}
      {data.dict.length > 0 && (
        <>
          <h2 class="section-title">Từ điển</h2>
          <Card>{data.dict.map((d) => <Entry key={d.id} e={d} many={data.dict.length > 1} />)}</Card>
        </>
      )}
      {data.idioms.length > 0 && (
        <>
          <h2 class="section-title">Quán ngữ, tục ngữ</h2>
          <Card>{data.idioms.map((d) => <Entry key={d.id} e={d} many={false} />)}</Card>
        </>
      )}
    </Page>
  )
}

/** Các từ trong giáo trình có chung một chữ Hán gốc: 學 HỌC → 학생, 학교, 대학… */
export function HanjaPage({ ch }: { ch: string }) {
  userVersion.value
  const info = useMemo(() => R.chars(ch)[0], [ch])
  const words = useMemo(() => content.wordsWithHanja(ch), [ch])
  return (
    <Page title={`Từ cùng gốc ${ch}`}>
      <Card>
        <div class="row gap">
          <span class="display-s char-col" lang="ko-Hani">{ch}</span>
          <div class="grow">
            {info?.hanViet && <div class="title-l">{info.hanViet.toUpperCase()}</div>}
            {info?.eum && <div>Âm Hàn: <b lang="ko">{info.eum}</b></div>}
            {info?.meaningVi && <div class="small muted">{info.meaningVi}</div>}
          </div>
        </div>
        <p class="small muted">Hơn nửa từ vựng tiếng Hàn gốc Hán nên biết âm Hán Việt của một chữ là đoán được nhiều từ.</p>
      </Card>
      <div class="label">{words.length} từ trong giáo trình</div>
      <div class="list">
        {words.map((w) => (
          <button type="button" class="list-row" key={w.id} onClick={() => nav.go(`/word/${w.word}`)}>
            <span class="grow">
              <span class="row gap-s">
                <span class="title-l" lang="ko">{w.word}</span>
                <span class="small muted" lang="ko-Hani">{w.hanja}</span>
                {R.isInReview(R.wordKey(w.word)) && <Check size={16} class="accent" aria-label="Đã học" />}
              </span>
              {w.hanViet && <span class="tiny accent-tertiary block">{w.hanViet.toUpperCase()}</span>}
              <span class="small muted clamp2 block">{w.meaningVi}</span>
            </span>
            <LevelBadge level={w.level} />
          </button>
        ))}
      </div>
    </Page>
  )
}
