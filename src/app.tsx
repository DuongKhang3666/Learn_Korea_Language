import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { Dumbbell, House, Layers, Map as MapIcon, Search } from 'lucide-preact'
import * as R from './data/repo'
import { settings } from './data/settings'
import { userVersion } from './data/user'
import { ToastHost } from './ui/components'
import { match, nav, route, TABS } from './ui/router'
import { Conjugation } from './screens/Conjugation'
import { Course } from './screens/Course'
import { Dict, HanjaPage, WordPage } from './screens/Dict'
import { Grammar } from './screens/Grammar'
import { GrammarBook, GrammarReview } from './screens/GrammarBook'
import { Home, Onboarding } from './screens/Home'
import { Lesson } from './screens/Lesson'
import { AddWord, MyWords } from './screens/MyWords'
import { Hangul } from './screens/Hangul'
import { Numbers } from './screens/Numbers'
import { HanjaList, HanjaQuiz } from './screens/Hanja'
import { ListenList, ListenRun } from './screens/Listen'
import { Exam } from './screens/Practice'
import { Reading, ReadingList } from './screens/Reading'
import { SetHub, SetList, SetRunner } from './screens/SentenceSets'
import { ConfuseList, ConfusePage, ConfuseQuiz, MistakeDrill, MistakeTopics } from './screens/Traps'
import type { SetBy, Tool } from './data/sets'
import { Roleplay } from './screens/Roleplay'
import { Review } from './screens/Review'
import { Hub } from './screens/Hub'
import { Guide } from './screens/Guide'
import { PhraseList, PhrasePage } from './screens/Phrases'
import { applyStartLevel, Placement } from './screens/Placement'
import { Settings } from './screens/Settings'
import { Stats } from './screens/Stats'
import { Leeches } from './screens/Leeches'
import { TopikExam } from './screens/TopikExam'
import { TopikSpeaking } from './screens/TopikSpeaking'
import { Writing } from './screens/Writing'

type Screen = [string, (p: Record<string, string>) => ComponentChildren]

const SCREENS: Screen[] = [
  ['/', () => <Home />],
  ['/course', () => <Course />],
  ['/review', () => <Review />],
  ['/dict', () => <Dict />],
  ['/practice', () => <Hub />],
  ['/phrases', () => <PhraseList />],
  ['/phrases/:id', (p) => <PhrasePage key={p.id} id={Number(p.id)} />],
  ['/placement', () => <Placement onBack={() => nav.back()} onDone={(level) => { applyStartLevel(level, true); nav.tab('/course') }} />],
  ['/lesson/:level/:lesson', (p) => <Lesson key={`${p.level}/${p.lesson}`} level={Number(p.level)} lesson={Number(p.lesson)} />],
  ['/roleplays', () => <PhraseList roleplay />],
  ['/roleplay/:id', (p) => <Roleplay key={p.id} id={Number(p.id)} />],
  ['/grammar', () => <GrammarBook />],
  ['/grammar-review', () => <GrammarReview />],
  ['/conjugation', () => <Conjugation />],
  ['/numbers', () => <Numbers />],
  ['/grammar/:id', (p) => <Grammar key={p.id} id={Number(p.id)} />],
  ['/reading/:id', (p) => <Reading key={p.id} id={Number(p.id)} />],
  ['/readings', () => <ReadingList />],
  ['/word/:word', (p) => <WordPage key={p.word} word={p.word} />],
  ['/hanja/:ch', (p) => <HanjaPage key={p.ch} ch={p.ch} />],
  ['/writing/:text', (p) => <Writing key={p.text} initial={p.text} />],
  ['/add/:word', (p) => <AddWord key={p.word} initial={p.word} />],
  ['/quiz', () => <SetHub key="tv" tool="tv" />],
  ['/sentences', () => <SetHub key="lc" tool="lc" />],
  ['/dictation', () => <SetHub key="nc" tool="nc" />],
  ['/speaking', () => <SetHub key="ln" tool="ln" />],
  ['/sentencewriting', () => <SetHub key="vc" tool="vc" />],
  ['/grammar-practice', () => <SetHub key="np" tool="np" />],
  ['/sets/:tool/:level/:by/:key', (p) => <SetList key={route.value} tool={p.tool as Tool} level={Number(p.level)} by={p.by as SetBy} k={p.key} />],
  ['/sets/:tool/:level/:by/:key/:no', (p) => <SetRunner key={route.value} tool={p.tool as Tool} level={Number(p.level)} by={p.by} k={p.key} no={Number(p.no)} />],
  ['/listen', () => <ListenList />],
  ['/listen/:id', (p) => <ListenRun key={p.id} id={Number(p.id)} />],
  ['/confuse', () => <ConfuseList />],
  ['/confuse/:id', (p) => <ConfusePage key={p.id} id={Number(p.id)} />],
  ['/confuse-quiz/:mode', (p) => <ConfuseQuiz key={p.mode} mode={p.mode} />],
  ['/mistakes', () => <MistakeTopics />],
  ['/mistakes/:code', (p) => <MistakeDrill key={p.code} code={p.code} />],
  ['/hanja', () => <HanjaList />],
  ['/hanja-quiz/:level', (p) => <HanjaQuiz key={p.level} level={Number(p.level)} />],
  ['/exam', () => <Exam />],
  ['/topik', () => <TopikExam />],
  ['/topik/speaking', () => <TopikSpeaking />],
  ['/hangul', () => <Hangul />],
  ['/mywords', () => <MyWords />],
  ['/stats', () => <Stats />],
  ['/leeches', () => <Leeches />],
  ['/settings', () => <Settings />],
  ['/guide', () => <Guide />],
]

function current(path: string): ComponentChildren {
  for (const [pattern, render] of SCREENS) {
    const p = match(pattern, path)
    if (p) return render(p)
  }
  return <Home />
}

const NAV_ITEMS = [
  { path: '/', label: 'Trang chủ', icon: House },
  { path: '/course', label: 'Lộ trình', icon: MapIcon },
  { path: '/review', label: 'Ôn tập', icon: Layers },
  { path: '/practice', label: 'Luyện tập', icon: Dumbbell },
  { path: '/dict', label: 'Tra từ', icon: Search },
]

function BottomNav({ active }: { active: string }) {
  userVersion.value
  const due = R.dueCount()
  return (
    <nav class="bottom-nav" aria-label="Điều hướng chính">
      <div class="nav-in" style={{ '--i': NAV_ITEMS.findIndex((n) => n.path === active) }}>
      <span class="nav-pill" aria-hidden="true" />
      {NAV_ITEMS.map(({ path, label, icon: Icon }) => (
        <button
          type="button" key={path} class={active === path ? 'on' : ''} aria-current={active === path ? 'page' : undefined}
          onClick={() => nav.tab(path)}
        >
          <span class="nav-icon">
            <Icon size={22} />
            {path === '/review' && due > 0 && <span class="nav-badge">{due > 99 ? '99+' : due}</span>}
          </span>
          <span class="nav-label">{label}</span>
        </button>
      ))}
      </div>
    </nav>
  )
}

/** Máy tính: phím 1–9 chọn đáp án, Enter đi tiếp sau khi đã trả lời. */
function answerKeys(e: KeyboardEvent) {
  const el = e.target as HTMLElement
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.scrim')) return
  if (e.key === 'Enter' && el.tagName !== 'BUTTON') return document.querySelector<HTMLElement>('.answer-bar .btn')?.click()
  const groups = document.querySelectorAll('.options')
  if (/^[1-9]$/.test(e.key) && !/INPUT|TEXTAREA/.test(el.tagName) && groups.length === 1) groups[0].querySelectorAll<HTMLButtonElement>('.option')[Number(e.key) - 1]?.click()
}

export function App() {
  useEffect(() => {
    window.addEventListener('keydown', answerKeys)
    return () => window.removeEventListener('keydown', answerKeys)
  }, [])
  const path = route.value
  if (!settings.value.onboarded) return <><Onboarding /><ToastHost /></>
  // Màn Tra từ ghi nhóm đang xem sau dấu ?, vẫn là một tab.
  const tab = path.split('?')[0]
  const isTab = TABS.includes(tab)
  return (
    <div class={`app ${isTab ? 'has-nav' : ''}`}>
      {current(path)}
      {isTab && <BottomNav active={tab} />}
      <ToastHost />
    </div>
  )
}
