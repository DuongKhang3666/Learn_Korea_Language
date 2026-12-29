import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { Check, ChevronRight, History, Shuffle } from 'lucide-preact'
import type { SentenceRow } from '../data/content'
import { groupInOrder, topicFamily, unitFamily } from '../data/folds'
import * as R from '../data/repo'
import * as S from '../data/sets'
import type { SetBy, Tool } from '../data/sets'
import { topicById } from '../data/topics'
import { stopSpeaking } from '../data/tts'
import { flags, userVersion } from '../data/user'
import { POS_GROUPS } from '../data/wordGroups'
import { Card, Chip, EmptyState, Page, Progress, ResultHero, Segmented, TtsWarning } from '../ui/components'
import { FoldCard, Tick, useFolds, useJust } from '../ui/groups'
import { IconTile } from '../ui/icons'
import { LevelChips, pick, picked, useLevel } from '../ui/level'
import { nav, useKept } from '../ui/router'
import { DictationRun } from './Dictation'
import { Drill, sentenceDrill, wordDrill, type DrillQ } from './Drill'
import { grammarQuestions } from './GrammarBook'
import { buildQuestions, QTYPES, type QType } from './questions'
import { rowQuestions } from './sentences'
import { SpeakingRun, WritingRun } from './Skills'

/**
 * Khung chung của Trắc nghiệm từ, Luyện câu, Viết câu, Nghe chép, Luyện nói, Bài tập ngữ pháp:
 * cấp TOPIK → nhóm (chủ đề, chặng, loại từ) → từng bài cố định khoảng 10 câu, app nhớ điểm cao nhất.
 */

interface ToolInfo { title: string; intro: string; modes: [id: string, name: string, hint: string][] }
export const TOOLS: Record<Tool, ToolInfo> = {
  tv: { title: 'Trắc nghiệm từ vựng', intro: 'Mọi từ của từng cấp, chia thành các bài khoảng 10 từ.', modes: [
    ['mix', 'Trộn các dạng', 'Mỗi từ một dạng khác nhau.'],
    ['WORD_TO_MEANING', 'Chọn nghĩa', 'Nhìn từ tiếng Hàn, chọn nghĩa đúng.'],
    ['MEANING_TO_WORD', 'Chọn từ', 'Đọc nghĩa, chọn từ tiếng Hàn đúng.'],
    ['LISTEN_TO_WORD', 'Nghe chọn từ', 'Nghe rồi chọn từ vừa nghe.'],
    ['LISTEN_SOUND', 'Nghe chọn chữ viết', 'Phân biệt âm thường, âm căng và âm bật hơi.'],
  ] },
  lc: { title: 'Luyện câu', intro: 'Dùng từ trong câu: sắp xếp, điền từ, đọc hiểu và nghe hiểu.', modes: [
    ['mix', 'Trộn các dạng', 'Mỗi câu một dạng khác nhau.'],
    ['ORDER', 'Sắp xếp câu', 'Xếp các cụm từ thành câu đúng.'],
    ['FILL', 'Điền từ', 'Chọn từ hợp với chỗ trống.'],
    ['MEANING', 'Đọc hiểu', 'Đọc câu rồi chọn nghĩa đúng.'],
    ['LISTEN', 'Nghe hiểu', 'Nghe câu rồi chọn nghĩa đúng.'],
    ['LISTEN_FILL', 'Nghe từ', 'Nghe câu rồi chọn từ nghe thấy.'],
  ] },
  vc: { title: 'Viết câu', intro: 'Dịch từ tiếng Việt sang tiếng Hàn hoặc tự đặt câu, app chấm từng câu.', modes: [
    ['hint', 'Dịch có gợi ý', 'Có sẵn các cụm của câu, chạm hoặc kéo để ghép.'],
    ['translate', 'Dịch Việt → Hàn', 'Tự gõ cả câu, chỉ được gợi ý một từ.'],
    ['compose', 'Đặt câu với từ', 'Tự nghĩ một câu có dùng từ cho sẵn.'],
  ] },
  nc: { title: 'Nghe chép', intro: 'Nghe câu tiếng Hàn rồi viết lại. App đánh dấu âm tiết nào sai hoặc thiếu.', modes: [
    ['tiles', 'Ghép cụm từ', 'Xếp các cụm theo thứ tự nghe được, có vài cụm thừa.'],
    ['type', 'Gõ cả câu', 'Gõ bằng bàn phím tiếng Hàn. Sai dấu cách hay dấu câu không bị trừ điểm.'],
  ] },
  ln: { title: 'Luyện nói', intro: 'Nghe câu mẫu, bấm micro và đọc to. App chấm từng âm tiết theo cách đọc thật.', modes: [] },
  np: { title: 'Bài tập ngữ pháp', intro: 'Câu luyện của mọi bài ngữ pháp trong cấp, xếp theo chặng trên lộ trình.', modes: [
    ['mix', 'Trộn các dạng', 'Mỗi câu một dạng khác nhau.'],
    ['FILL', 'Chọn mẫu', 'Chọn mẫu ngữ pháp đúng cho chỗ trống.'],
    ['ORDER', 'Sắp xếp câu', 'Xếp các cụm từ thành câu đúng.'],
    ['MEANING', 'Đọc hiểu', 'Đọc câu rồi chọn nghĩa đúng.'],
    ['LISTEN', 'Nghe hiểu', 'Nghe câu rồi chọn nghĩa đúng.'],
  ] },
}

const refsOf = (tool: Tool, level: number) => (tool === 'tv' ? R.wordRefs(level) : tool === 'np' ? R.grammarRefs(level) : R.sentenceRefs(level))
const split = (tool: Tool, ids: number[]) => S.splitSets(ids, tool === 'tv' ? S.MAX_WORD_SETS : S.MAX_SETS)
const modeKey = (tool: Tool) => `hoctienghan-pick-${tool}`
const modeOf = (tool: Tool) => {
  const ms = TOOLS[tool].modes
  const m = picked(modeKey(tool))
  return ms.some(([id]) => id === m) ? m : ms[0]?.[0] ?? ''
}
const setsPath = (tool: Tool, level: number, by: string, key: string, no?: number) => `/sets/${tool}/${level}/${by}/${key}${no ? `/${no}` : ''}`
const scoreOf = (tool: Tool, level: number, by: SetBy, key: string, no: number) => flags.get(S.setFlagKey(tool, level, by, key, no)) ?? -1

function groupLabel(tool: Tool, level: number, by: SetBy, key: string): string {
  if (by === 'C') return POS_GROUPS.find((c) => c.id === key)?.label ?? key
  if (by === 'T') return topicById(key)?.label ?? key
  const span = tool === 'np' ? S.grammarSpan(level) : 1
  return span === 1 ? `Chặng ${key}` : `Chặng ${(Number(key) - 1) * span + 1}–${Math.min(Number(key) * span, R.units(level).length)}`
}
/** Dòng phụ của một chặng: vài chủ đề, hoặc vài mẫu ngữ pháp trong đó. */
function unitNote(tool: Tool, level: number, key: string): string {
  if (tool === 'np') return [...new Set(R.grammarSentences().filter((x) => x.g.level === level && S.grammarGroup(level, Math.ceil(x.g.afterLesson / R.UNIT_SIZE)) === Number(key)).map((x) => x.g.pattern))].slice(0, 3).join(', ')
  const u = R.units(level)[Number(key) - 1]
  return u ? `Bài ${u.from}–${u.to}` : ''
}
function GroupMark({ by, k }: { by: SetBy; k: string }) {
  if (by === 'T') return <IconTile name={topicById(k)?.icon ?? ''} />
  return <span class="icon-circle title-s" lang={by === 'C' ? 'ko' : undefined}>{by === 'C' ? POS_GROUPS.find((c) => c.id === k)?.ko.slice(0, 2) : k}</span>
}

// ====================================================================== chọn cấp, dạng bài, nhóm

const passedLabel = (passed: number, sets: number) => (passed > 0 ? `Đạt ${passed}/${sets} bài` : `${sets} bài`)

export function SetHub({ tool }: { tool: Tool }) {
  userVersion.value
  const info = TOOLS[tool]
  const [level, setLevel] = useLevel()
  const [mode, setMode] = useState(() => modeOf(tool))
  const [st, set] = useKept(`sets-${tool}`, () => ({ by: 'T' as SetBy }))
  const by: SetBy = tool === 'np' ? 'U' : st.by
  const groups = useMemo(() => S.groupRefs(refsOf(tool, level), by).map((g) => ({ ...g, name: groupLabel(tool, level, by, g.key), sets: split(tool, g.ids).length })), [tool, level, by])
  const rows = groups.map((g) => ({
    ...g,
    passed: Array.from({ length: g.sets }, (_, i) => scoreOf(tool, level, by, g.key, i + 1)).filter((s) => s >= S.PASS).length,
    family: by === 'T' ? topicFamily(g.key) : by === 'U' && tool !== 'np' ? unitFamily(Number(g.key), R.units(level).length) : '',
  }))
  const families = groupInOrder(rows, (g) => g.family)
  const first = (families.find(([, gs]) => gs.some((g) => g.passed < g.sets)) ?? families[0])?.[0] ?? ''
  const folds = useFolds(`sets-${tool}-${level}-${by}`, () => [first])
  const row = (g: (typeof rows)[number]) => (
    <button type="button" class="list-row" key={by + g.key} onClick={() => nav.go(setsPath(tool, level, by, g.key))}>
      <GroupMark by={by} k={g.key} />
      <span class="grow">
        <span class="title-m block">{g.name}</span>
        {by === 'U' && <span class="small muted clamp2" lang={tool === 'np' ? 'ko' : undefined}>{unitNote(tool, level, g.key)}</span>}
        <span class="small muted block">{passedLabel(g.passed, g.sets)}</span>
        {g.passed > 0 && <Progress value={g.passed / g.sets} />}
      </span>
      <Tick id={`${tool}${level}${by}${g.key}`} done={g.passed === g.sets} label="Đã đạt hết" />
      {g.passed < g.sets && <ChevronRight size={20} class="muted" />}
    </button>
  )
  return (
    <Page title={info.title}>
      <p class="muted">{info.intro} Từ {S.PASS}% là đạt, app nhớ điểm cao nhất của từng bài.</p>
      {(tool === 'nc' || tool === 'ln') && <TtsWarning />}
      <LevelChips value={level} onChange={setLevel} />
      {info.modes.length > 0 && (
        <Card>
          <div class="title-s">{tool === 'vc' || tool === 'nc' ? 'Cách làm' : 'Dạng bài'}</div>
          <div class="chips">{info.modes.map(([id, name]) => <Chip key={id} selected={mode === id} onClick={() => { pick(modeKey(tool), id); setMode(id) }}>{name}</Chip>)}</div>
          <div class="small muted">{info.modes.find(([id]) => id === mode)?.[2]}</div>
        </Card>
      )}
      <Card class="hub fold-card">
        <QuickRow icon={<Shuffle size={20} />} title="Làm nhanh 10 câu" note={`Trộn mọi ${tool === 'np' ? 'mẫu ngữ pháp' : 'chủ đề'} của ${R.levelName(level)}`} to={setsPath(tool, level, 'q', 'mix', 1)} />
        <QuickRow icon={<History size={20} />} tone="tertiary" title={tool === 'np' ? 'Ngữ pháp đã học' : tool === 'tv' ? 'Từ đã học' : 'Câu của từ đã học'} note={tool === 'np' ? 'Câu của các bài đã xong trên lộ trình' : 'Lấy từ những từ có trong lịch ôn'} to={setsPath(tool, 0, 'q', 'learned', 1)} />
      </Card>
      <h2 class="section-title">Bài theo nhóm, {R.levelName(level)}</h2>
      {tool !== 'np' && <Segmented value={by} options={S.SET_BYS.map((id) => ({ id, label: S.SET_BY_LABEL[id] }))} onChange={(b) => set({ by: b })} />}
      {families.length < 2 ? <Card class="hub fold-card">{rows.map(row)}</Card> : families.map(([name, gs]) => {
        const passed = gs.reduce((n, g) => n + g.passed, 0)
        const sets = gs.reduce((n, g) => n + g.sets, 0)
        return (
          <FoldCard key={`${level}${by}${name}`} title={name} sub={`${gs.length} ${by === 'T' ? 'chủ đề' : 'chặng'}, ${passedLabel(passed, sets).toLowerCase()}`} done={passed === sets}
            mark={by === 'T' ? <GroupMark by="T" k={gs[0].key} /> : undefined} on={folds.has(name)} onToggle={() => folds.toggle(name)}>{() => gs.map(row)}</FoldCard>
        )
      })}
    </Page>
  )
}

function QuickRow({ icon, tone = '', title, note, to }: { icon: ComponentChildren; tone?: string; title: string; note: string; to: string }) {
  return (
    <button type="button" class="list-row" onClick={() => nav.go(to)}>
      <span class={`icon-circle ${tone}`}>{icon}</span>
      <span class="grow"><span class="title-m block">{title}</span><span class="small muted block">{note}</span></span>
      <ChevronRight size={20} class="muted" />
    </button>
  )
}

// ====================================================================== các bài của một nhóm

const setsOf = (tool: Tool, level: number, by: SetBy, key: string) => {
  const g = S.groupRefs(refsOf(tool, level), by).find((x) => x.key === key)
  return g ? split(tool, g.ids) : []
}

function SetTile({ id, no, next, score, count, onClick }: { id: string; no: number; next: boolean; score: number; count: string; onClick: () => void }) {
  const done = score >= S.PASS
  const just = useJust(id, done)
  return (
    <button type="button" class={`set-tile ${done ? 'done' : next ? 'next' : ''} ${just ? 'just' : ''}`} onClick={onClick} aria-label={`Bài ${no}, ${count}${score < 0 ? ', chưa làm' : `, cao nhất ${score}%${done ? ', đã đạt' : ''}`}`}>
      {done && <Check size={14} strokeWidth={3} />}
      <span class="title-m">{no}</span>
      <span class="tiny">{score < 0 ? count : `${score}%`}</span>
    </button>
  )
}

export function SetList({ tool, level, by, k }: { tool: Tool; level: number; by: SetBy; k: string }) {
  userVersion.value
  const sets = useMemo(() => setsOf(tool, level, by, k), [tool, level, by, k])
  if (!sets.length) return <Page title={TOOLS[tool].title}><EmptyState title="Không có nhóm này" body="Hãy chọn nhóm khác trong danh sách." /></Page>
  const scores = sets.map((_, i) => scoreOf(tool, level, by, k, i + 1))
  const next = S.nextSet(scores)
  const passed = scores.filter((s) => s >= S.PASS).length
  const mode = TOOLS[tool].modes.find(([id]) => id === modeOf(tool))
  return (
    <Page title={groupLabel(tool, level, by, k)} footer={<button type="button" class="btn filled block lg" onClick={() => nav.go(setsPath(tool, level, by, k, next))}>Làm bài {next}</button>}>
      <Card>
        <div class="row gap">
          <GroupMark by={by} k={k} />
          <div class="grow">
            <div class="title-m">{TOOLS[tool].title}, {R.levelName(level)}</div>
            <div class="small muted">{mode ? `${mode[1]}. ` : ''}Đạt {passed}/{sets.length} bài.</div>
          </div>
        </div>
        <Progress value={passed / sets.length} />
      </Card>
      <div class="set-grid">
        {sets.map((ids, i) => (
          <SetTile key={i} id={S.setFlagKey(tool, level, by, k, i + 1)} no={i + 1} next={i + 1 === next} score={scores[i]} count={`${ids.length} ${tool === 'tv' ? 'từ' : 'câu'}`} onClick={() => nav.go(setsPath(tool, level, by, k, i + 1))} />
        ))}
      </div>
      <p class="small muted">Các bài đầu là từ và câu gặp trước trên lộ trình.</p>
    </Page>
  )
}

// ====================================================================== làm bài

/** Phần chung của một lượt làm: lấy câu, lưu điểm, mở bài sau. */
export interface SetRun {
  id: string
  title: string
  mode: string
  rows: () => SentenceRow[]
  finish: (percent: number) => void
  next?: { label: string; go: () => void }
}

export function SetRunner({ tool, level, by, k, no }: { tool: Tool; level: number; by: string; k: string; no: number }) {
  useEffect(() => stopSpeaking, [])
  const quick = by === 'q'
  const sets = useMemo(() => (quick ? [] : setsOf(tool, level, by as SetBy, k)), [])
  const mode = modeOf(tool)
  const ids = sets[no - 1] ?? []
  const run: SetRun = {
    id: `${tool}-${level}-${by}${k}-${no}-${mode}`,
    title: quick ? TOOLS[tool].title : `${TOOLS[tool].title}, bài ${no}`,
    mode,
    rows: () => (quick ? R.sentences(level, S.SET_SIZE, 3) : R.shuffle(R.sentencesById(ids))),
    finish: (percent) => { if (quick) R.markDay(); else R.saveBest(S.setFlagKey(tool, level, by as SetBy, k, no), percent) },
    next: no < sets.length ? { label: `Làm bài ${no + 1}`, go: () => nav.replace(setsPath(tool, level, by, k, no + 1)) } : undefined,
  }
  if (tool === 'nc') return <DictationRun run={run} />
  if (tool === 'vc') return <WritingRun run={run} />
  if (tool === 'ln') return <SpeakingRun run={run} />

  const make = (): DrillQ[] => {
    if (tool === 'tv') {
      const items = !quick ? R.shuffle(R.wordsById(ids)) : level === 0 ? R.practicePool(S.SET_SIZE).slice(0, S.SET_SIZE) : R.levelWords(level, S.SET_SIZE)
      const top = Math.max(1, ...items.map((x) => x.level))
      return buildQuestions(items, [...items, ...R.distractors(top, 60)], mode === 'mix' ? QTYPES.map((t) => t.id) : [mode as QType]).map(wordDrill)
    }
    if (tool === 'np') {
      const all = R.grammarSentences()
      const items = !quick ? all.filter((x) => ids.includes(x.id)) : level === 0 ? R.learnedGrammarSentences(S.SET_SIZE) : R.shuffle(all.filter((x) => x.g.level === level)).slice(0, S.SET_SIZE)
      return grammarQuestions(R.shuffle(items), mode)
    }
    const rows = run.rows()
    return rowQuestions(rows, mode, [...rows, ...R.sentences(Math.max(1, level), 60, 3)]).map((q) => sentenceDrill(q))
  }
  return <Drill id={run.id} title={run.title} make={make} onDone={run.finish} next={run.next} scored={!quick} />
}

/** Kết quả của bài viết câu, luyện nói, nghe chép: điểm trung bình theo phần trăm. percent = null: lượt này không chấm được. */
export function SetResult({ run, percent, count, onAgain, children }: { run: SetRun; percent: number | null; count: number; onAgain: () => void; children?: ComponentChildren }) {
  return (
    <Page title={run.title}>
      <div class="result">
        {count === 0 ? <EmptyState title="Chưa có câu nào ở phần này" body="Hãy chọn cấp hoặc nhóm khác." />
          : <ResultHero right={percent ?? undefined} total={100} unit="%" title={percent === null ? `Đã luyện ${count} câu` : percent >= S.PASS ? 'Đạt bài này' : `Cần ${S.PASS}% để đạt`} />}
        {children}
        {run.next && <button type="button" class="btn filled block" onClick={run.next.go}>{run.next.label}</button>}
        <button type="button" class={`btn block ${run.next ? 'outlined' : 'filled'}`} onClick={onAgain}>Làm lại</button>
        <button type="button" class="btn text block" onClick={() => nav.back()}>Xong</button>
      </div>
    </Page>
  )
}
