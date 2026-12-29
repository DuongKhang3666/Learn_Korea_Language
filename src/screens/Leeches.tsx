import { useState } from 'preact/hooks'
import * as R from '../data/repo'
import { userVersion } from '../data/user'
import { Chip, EmptyState, Page, Pron } from '../ui/components'
import { nav } from '../ui/router'

/** Từ hay quên: quên từ R.LEECH_LAPSES lần trở lên, cùng các thẻ đang tạm ẩn. */
export function Leeches() {
  userVersion.value
  const all = R.leeches()
  const [level, setLevel] = useState(0)
  const levels = R.LEVELS.filter((l) => all.some((x) => x.item.level === l))
  const list = level && levels.includes(level) ? all.filter((x) => x.item.level === level) : all
  return (
    <Page title="Từ hay quên">
      <p class="small muted">
        Những từ bạn đã quên từ {R.LEECH_LAPSES} lần trở lên. Mẹo: xem gốc Hán Việt và các từ cùng gốc, đọc to câu ví dụ,
        tự đặt một câu với từ, hoặc luyện viết. Từ quá khó có thể tạm ẩn khỏi lịch ôn.
      </p>
      {list.length === 0 && <EmptyState title="Chưa có từ nào hay quên" body="Khi một từ bị quên nhiều lần, nó sẽ hiện ở đây." />}
      {levels.length > 1 && (
        <div class="chips scroll-row" role="group" aria-label="Lọc theo cấp">
          <Chip selected={list === all} onClick={() => setLevel(0)}>Mọi cấp <span class="count">{all.length}</span></Chip>
          {levels.map((l) => <Chip key={l} selected={list !== all && level === l} onClick={() => setLevel(l)}>{R.levelName(l)} <span class="count">{all.filter((x) => x.item.level === l).length}</span></Chip>)}
        </div>
      )}
      <div class="list">
        {list.map(({ card, item }) => (
          <div class="list-row" key={card.key}>
            <button type="button" class={`word-col title-l link-like ${item.word.length > 8 ? 'sentence' : ''}`} lang="ko" onClick={() => nav.go(`/word/${item.word}`)}>{item.word}</button>
            <span class="grow">
              <Pron word={item.word} pron={item.pron} />
              <span class="small block clamp2">{item.meaning}</span>
              <span class={`tiny block ${card.suspended ? 'muted' : 'accent-error'}`}>{card.suspended ? 'Đang tạm ẩn · ' : ''}Quên {card.lapses} lần</span>
            </span>
            <span class="col gap-s">
              <button type="button" class="btn outlined" onClick={() => R.reviewNow(card.key)}>Ôn ngay</button>
              <button type="button" class="btn text" onClick={() => R.setSuspended(card.key, !card.suspended)}>{card.suspended ? 'Bỏ ẩn' : 'Tạm ẩn'}</button>
            </span>
          </div>
        ))}
      </div>
    </Page>
  )
}
