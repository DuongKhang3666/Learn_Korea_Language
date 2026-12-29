import { Dumbbell, Keyboard, Layers, Map as MapIcon, Save, Search, Smartphone, Volume2 } from 'lucide-preact'
import { GUIDE, type GuideBlock } from '../data/guide'
import { isNative } from '../data/platform'
import { Page } from '../ui/components'
import { FoldCard, useFolds } from '../ui/groups'
import { nav, TABS } from '../ui/router'

export const GUIDE_ICONS: Record<string, typeof Save> = { map: MapIcon, layers: Layers, dumbbell: Dumbbell, keyboard: Keyboard, search: Search, volume: Volume2, phone: Smartphone, save: Save }

function Block({ b }: { b: GuideBlock }) {
  return (
    <>
      {b.p && <p>{b.p}</p>}
      {b.steps && <ol class="defs">{b.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
      {b.list && <dl class="guide-list">{b.list.map(([k, v]) => <div key={k}><dt class="title-s">{k}</dt><dd class="muted">{v}</dd></div>)}</dl>}
      {b.go && <div class="row gap wrap-row">{b.go.map(([label, to]) => <button type="button" key={to} class="btn outlined" onClick={() => (TABS.includes(to) ? nav.tab(to) : nav.go(to))}>{label}</button>)}</div>}
    </>
  )
}

/** Hướng dẫn sử dụng: mỗi phần gập lại, mở phần nào đọc phần đó. */
export function Guide() {
  const folds = useFolds('guide', () => [GUIDE[0].id])
  const here = isNative ? 'android' : 'web'
  return (
    <Page title="Hướng dẫn sử dụng">
      {GUIDE.map((s) => {
        const Icon = GUIDE_ICONS[s.icon]
        return (
          <FoldCard pad key={s.id} title={s.title} sub={s.sub} mark={<span class="icon-circle"><Icon size={20} /></span>} on={folds.has(s.id)} onToggle={() => folds.toggle(s.id)}>
            {() => s.blocks.filter((b) => !b.only || b.only === here).map((b, i) => <Block b={b} key={i} />)}
          </FoldCard>
        )
      })}
    </Page>
  )
}
