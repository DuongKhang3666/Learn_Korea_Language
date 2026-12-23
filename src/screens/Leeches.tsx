import * as R from '../data/repo'
import { userVersion } from '../data/user'
import { EmptyState, Page, Pron } from '../ui/components'
import { nav } from '../ui/router'

/** Từ hay quên: quên từ R.LEECH_LAPSES lần trở lên, cùng các thẻ đang tạm ẩn. */
export function Leeches() {
  userVersion.value
  const list = R.leeches()
  return (
    <Page title="Từ hay quên">
      <p class="small muted">
        Những từ bạn đã quên từ {R.LEECH_LAPSES} lần trở lên. Mẹo: xem gốc Hán Việt và các từ cùng gốc, đọc to câu ví dụ,
        tự đặt một câu với từ, hoặc luyện viết. Từ quá khó có thể tạm ẩn khỏi lịch ôn.
      </p>
      {list.length === 0 && <EmptyState title="Chưa có từ nào hay quên" body="Khi một từ bị quên nhiều lần, nó sẽ hiện ở đây." />}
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
