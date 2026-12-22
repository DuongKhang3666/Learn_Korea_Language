import type { ComponentChildren } from 'preact'
import { Dumbbell, House, Layers, Map as MapIcon, Search } from 'lucide-preact'
import * as R from './data/repo'
import { settings } from './data/settings'
import { userVersion } from './data/user'
import { ToastHost } from './ui/components'
import { match, nav, route, TABS } from './ui/router'
import { Course } from './screens/Course'
import { Dict, HanjaPage, WordPage } from './screens/Dict'
import { Grammar } from './screens/Grammar'
import { Home, Onboarding } from './screens/Home'
import { Lesson } from './screens/Lesson'
import { AddWord, MyWords } from './screens/MyWords'
import { Hangul } from './screens/Hangul'
import { Quiz } from './screens/Quiz'
import { Exam, SentencePractice } from './screens/Practice'
import { Reading, ReadingList } from './screens/Reading'
import { SentenceWriting, Speaking } from './screens/Skills'
import { Review } from './screens/Review'
import { Hub } from './screens/Hub'
import { PhraseList, PhrasePage } from './screens/Phrases'
import { applyStartLevel, Placement } from './screens/Placement'
import { Settings } from './screens/Settings'
import { Stats } from './screens/Stats'
import { Leeches } from './screens/Leeches'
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
  ['/grammar/:id', (p) => <Grammar key={p.id} id={Number(p.id)} />],
  ['/reading/:id', (p) => <Reading key={p.id} id={Number(p.id)} />],
  ['/readings', () => <ReadingList />],
  ['/word/:word', (p) => <WordPage key={p.word} word={p.word} />],
  ['/hanja/:ch', (p) => <HanjaPage key={p.ch} ch={p.ch} />],
  ['/writing/:text', (p) => <Writing key={p.text} initial={p.text} />],
  ['/add/:word', (p) => <AddWord key={p.word} initial={p.word} />],
  ['/quiz', () => <Quiz />],
  ['/sentences', () => <SentencePractice />],
  ['/exam', () => <Exam />],
  ['/speaking', () => <Speaking />],
  ['/sentencewriting', () => <SentenceWriting />],
  ['/hangul', () => <Hangul />],
  ['/mywords', () => <MyWords />],
  ['/stats', () => <Stats />],
  ['/leeches', () => <Leeches />],
  ['/settings', () => <Settings />],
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
    </nav>
  )
}

export function App() {
  const path = route.value
  if (!settings.value.onboarded) return <><Onboarding /><ToastHost /></>
  const isTab = TABS.includes(path)
  return (
    <div class={`app ${isTab ? 'has-nav' : ''}`}>
      {current(path)}
      {isTab && <BottomNav active={path} />}
      <ToastHost />
    </div>
  )
}
