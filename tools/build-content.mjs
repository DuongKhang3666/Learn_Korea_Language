/**
 * Bước 2: dựng data/content.db từ krdict.json (bước 1) và nội dung biên soạn trong tools/curated/.
 *   node tools/build-content.mjs [file tần suất phụ đề, mặc định tools/.cache/ko_50k.txt]
 * VERBOSE=1 để liệt kê từ TOPIK 1 chưa có câu dịch.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { initials, pronounce, romanize, syllables } from '../src/data/hangul.ts'
import { subTopic, topicOfCat } from '../src/data/topics.ts'
import { Matcher } from './matcher.mjs'

const here = import.meta.dirname
/** Từ mà từ điển không có nghĩa tiếng Việt. */
const EXTRA_VI = {
  양식집: 'quán món Âu', 미국인: 'người Mỹ', 일본인: 'người Nhật', 중국인: 'người Trung Quốc', 윗글: 'đoạn văn trên', 사이버: 'không gian mạng (cyber)',
  멜로: 'thể loại tình cảm (phim, kịch)', 법대: 'trường đại học luật', 비상약: 'thuốc dự phòng', 우선시: 'sự ưu tiên, coi trọng trước hết', 인출기: 'máy rút tiền',
  재택: 'ở nhà, tại gia', 통계청: 'Tổng cục Thống kê', 로맨틱: 'sự lãng mạn', 명실상부: 'danh xứng với thực', 순환기: 'hệ tuần hoàn', 여성상: 'hình mẫu người phụ nữ',
  외무부: 'Bộ Ngoại giao', 웰빙: 'lối sống khỏe mạnh (well-being)', 애기: 'em bé (cách nói thân mật của 아기)', 스토리: 'câu chuyện, cốt truyện', 마저: 'nốt, luôn; cho hết phần còn lại' }
const read = (p) => readFileSync(join(here, p), 'utf8')
const lines = (p) => read(p).split(/\r?\n/)

// ================================================================ nguồn

const krdict = JSON.parse(read('.cache/krdict.json'))
const words = krdict.filter((e) => e.unit === '단어' && /^[-\uac00-\ud7a3 ]+$/.test(e.word))
const BOUND = new Set(['접사', '어미', '조사', '보조 동사', '보조 형용사'])
const LEVELS = ['초급', '중급', '고급']

const hanja = new Map(lines('data/hanja.tsv').filter(Boolean).map((l) => {
  const [ch, hv, vi] = l.split('\t')
  return [ch, { hv, vi: vi ?? '' }]
}))
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/
const hanViet = (origin) => {
  // Từ lai (노래房, 빵店): âm Hán Việt của riêng phần chữ Hán dễ gây hiểu nhầm nên bỏ.
  if (/[\uac00-\ud7a3]/.test((origin ?? '').replace(/(하다|되다|스럽다|롭다|히|이)$/, ''))) return ''
  const list = [...(origin ?? '')].filter((c) => HAN.test(c))
  const out = list.map((c) => hanja.get(c)?.hv)
  return list.length && out.every(Boolean) ? out.join(' ') : ''
}

/** 降伏/降服: cùng một từ, hai cách viết – lấy cách đầu. */
const cleanOrigin = (o) => (o && HAN.test(o) ? o.split('/')[0].trim() : '')

const tidy = (s) => (s ?? '').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const NO_VI = /không có từ tương ứng/i

/** Nghĩa ngắn: tối đa 4 nghĩa, mỗi nghĩa 2 từ tương đương. */
function shortGloss(entries) {
  const out = []
  const seen = new Set()
  for (const e of entries) {
    for (const s of e.senses.slice(0, entries.length > 1 ? 2 : 3)) {
      let parts = tidy(s.vi).split(/[,;،]/).map((x) => x.trim()).filter((x) => x && !NO_VI.test(x))
      if (!parts.length && !out.length && s.viDef) {
        const d = tidy(s.viDef).replace(/\.$/, '')
        parts = [d.length > 90 ? d.slice(0, 88) + '…' : d]
      }
      const fresh = parts.filter((x) => !seen.has(x.toLowerCase())).slice(0, 2)
      fresh.forEach((x) => seen.add(x.toLowerCase()))
      if (fresh.length) out.push(fresh.join(', '))
    }
  }
  return out.slice(0, 4).join('; ')
}

// ================================================================ nội dung biên soạn

const lessons1 = []
for (const l of lines('curated/level1.txt')) {
  if (l.startsWith('# ')) lessons1.push({ title: l.slice(2).trim(), words: [] })
  else if (l.trim()) {
    for (const it of l.split(/;\s*(?=[\uac00-\ud7a3 ]+=)/)) {
      const i = it.indexOf('=')
      lessons1.at(-1).words.push({ word: it.slice(0, i).trim(), vi: it.slice(i + 1).trim() })
    }
  }
}
const gloss1 = new Map([
  ...lines('curated/gloss.txt').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
  ...lessons1.flatMap((l) => l.words).map((w) => [w.word, w.vi]),
])

const sentences = [] // { ko, vi, level }
function splitPair(l, where) {
  const i = l.indexOf(' = ')
  if (i < 0) throw new Error(`Thiếu " = " ở ${where}: ${l}`)
  return [l.slice(0, i).trim(), l.slice(i + 3).trim()]
}

const grammar = []
for (let level = 1; level <= 6; level++) {
  let g = null
  for (const l of lines(`curated/grammar_${level}.txt`)) {
    if (l.startsWith('## ')) {
      const [id, title, pattern] = l.slice(3).split(' | ').map((x) => x.trim())
      g = { id: Number(id), level, title, pattern, body: [], examples: [] }
      if (!pattern || g.id < level * 100 || g.id >= level * 100 + 100) throw new Error(`Ngữ pháp sai đầu mục: ${l}`)
      grammar.push(g)
    } else if (l.startsWith('- ')) {
      const [ko, vi] = splitPair(l.slice(2), g.id)
      g.examples.push({ ko, vi })
      sentences.push({ ko, vi, level })
    } else if (l.trim()) g.body.push(l.trim())
  }
}

// Cấp của bài ngữ pháp theo danh mục chính thức; mã bài giữ nguyên để không mất tiến độ.
{
  const level = new Map(lines('data/nikl_grammar.tsv').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')).map(([n, lv]) => [n, Number(lv)]))
  const map = new Map(lines('curated/grammar_map.txt').filter((l) => l && !l.startsWith('#')).map((l) => l.split(' ')).map(([id, ...n]) => [Number(id), n]))
  const covered = new Set([...map.values()].flat())
  const missing = [...level.keys()].filter((n) => !covered.has(n))
  if (missing.length) throw new Error(`Chưa có bài cho mẫu ngữ pháp chính thức số ${missing.join(', ')}`)
  for (const g of grammar) if (map.has(g.id)) g.level = level.get(map.get(g.id)[0])
  grammar.sort((a, b) => a.level - b.level || a.id - b.id)
}

const readings = []
{
  let r = null
  for (const l of lines('curated/readings.txt')) {
    if (l.startsWith('## ')) {
      const [id, titleKo, title] = l.slice(3).split(' | ').map((x) => x.trim())
      r = { id: Number(id), level: Math.floor(Number(id) / 100), titleKo, title, body: [], questions: [] }
      readings.push(r)
    } else if (l.startsWith('? ')) r.questions.push({ q: l.slice(2).trim(), right: '', wrong: [] })
    else if (l.startsWith('* ')) r.questions.at(-1).right = l.slice(2).trim()
    else if (l.startsWith('- ')) r.questions.at(-1).wrong.push(l.slice(2).trim())
    else if (l.trim()) {
      const [ko, vi] = splitPair(l, r.id)
      const m = /^([\uac00-\ud7a3]{1,5}): /.exec(ko)
      r.body.push({ sp: m?.[1], ko: m ? ko.slice(m[0].length) : ko, vi })
    }
  }
}

/** Mẫu câu giao tiếp theo tình huống. */
const situations = []
{
  let group = ''
  for (const l of lines('curated/phrases.txt')) {
    const head = /^# -+ (.+)/.exec(l)
    if (head) group = head[1].trim()
    else if (l.startsWith('## ')) {
      const [id, icon, title, titleKo] = l.slice(3).split(' | ').map((x) => x.trim())
      if (!titleKo || situations.some((s) => s.id === Number(id))) throw new Error(`Tình huống sai đầu mục: ${l}`)
      situations.push({ id: Number(id), group, icon, title, titleKo, tip: '', items: [], dialogue: [] })
    } else if (l.startsWith('! ')) situations.at(-1).tip = l.slice(2).trim()
    else if (l.trim() && !l.startsWith('#')) {
      const [ko, vi] = splitPair(l, 'phrases')
      situations.at(-1).items.push({ ko, vi })
    }
  }
}

/** Hội thoại đóng vai: mỗi tình huống một đoạn, vai "나" là người học. */
{
  let s = null
  for (const l of lines('curated/dialogues.txt')) {
    if (l.startsWith('## ')) {
      s = situations.find((x) => x.id === Number(l.slice(3)))
      if (!s || s.dialogue.length) throw new Error(`Hội thoại sai tình huống: ${l}`)
    } else if (l.trim() && !l.startsWith('#')) {
      const [ko, vi] = splitPair(l, 'dialogues')
      const m = /^([\uac00-\ud7a3]{1,5}): (.+)/.exec(ko)
      if (!m) throw new Error(`Hội thoại thiếu tên người nói: ${l}`)
      s.dialogue.push({ sp: m[1], ko: m[2], vi })
    }
  }
  const missing = situations.filter((x) => !x.dialogue.some((d) => d.sp === '나'))
  if (missing.length) throw new Error(`Thiếu hội thoại cho tình huống ${missing.map((x) => x.id).join(', ')}`)
}

let section = 1
let written = false // phần "(bổ sung…)": câu soạn riêng cho những từ mà từ điển không có câu dùng được
for (const l of lines('curated/sentences.txt')) {
  const head = /^# -+ TOPIK (\d)/.exec(l)
  if (head) { section = Number(head[1]); written = l.includes('bổ sung') }
  if (!l.trim() || l.startsWith('#')) continue
  const [ko, vi] = splitPair(l, 'sentences')
  sentences.push({ ko, vi, level: section, written })
}

/** Bản dịch cho câu ví dụ của từ điển (chọn bằng CANDIDATES=1); cấp tính theo từ khó nhất trong câu. */
const dictVi = existsSync(join(here, 'curated/dict_vi.txt'))
  ? lines('curated/dict_vi.txt').filter((l) => l.trim() && !l.startsWith('#')).map((l) => splitPair(l, 'dict_vi'))
  : []

// ================================================================ xếp hạng từ theo tần suất

/** Cách nói có trong giáo trình nhưng không phải mục từ của từ điển. */
const PHRASES = ['안녕하세요', '안녕히 가세요', '안녕히 계세요', '감사합니다', '죄송합니다', '어떻게', '늦게']
const matcher = new Matcher(
  [...words.filter((e) => !['접사', '어미', '조사'].includes(e.pos)), ...PHRASES.map((word) => ({ word, pos: '부사', level: '초급', forms: [] }))],
  new Set(gloss1.keys()),
)
const corpus = new Map()
for (const e of words) for (const s of e.senses) for (const x of s.ex) for (const t of x.slice(1)) for (const w of t.split(' ')) {
  const m = matcher.match(w)
  if (m) corpus.set(m.word, (corpus.get(m.word) ?? 0) + 1)
}
const spoken = new Map()
const freqFile = process.argv[2] ?? join(here, '.cache/ko_50k.txt')
if (existsSync(freqFile)) {
  for (const l of readFileSync(freqFile, 'utf8').split('\n')) {
    const [w, n] = l.split(' ')
    const m = matcher.match(w ?? '')
    if (m) spoken.set(m.word, (spoken.get(m.word) ?? 0) + Number(n))
  }
} else console.warn('Không có file tần suất phụ đề, chỉ dùng câu ví dụ của từ điển')
const score = (w) => Math.log(1 + (corpus.get(w) ?? 0)) + 0.9 * Math.log(1 + (spoken.get(w) ?? 0))

// ================================================================ chọn từ cho từng cấp

const byWord = new Map()
for (const e of words) {
  const l = byWord.get(e.word)
  if (l) l.push(e)
  else byWord.set(e.word, [e])
}
const graded = (w) => (byWord.get(w) ?? []).filter((e) => LEVELS.includes(e.level) && !BOUND.has(e.pos) && !w.startsWith('-') && !w.endsWith('-'))
const gradeOf = (w) => Math.min(...graded(w).map((e) => LEVELS.indexOf(e.level)))

const course = new Map() // từ → { level, vi, related, unit }
for (const l of lessons1) for (const w of l.words) course.set(w.word, { level: 1, vi: w.vi, related: [] })

/** N하다 / N되다… để tra danh từ gốc. */
const DERIVED = /(하다|되다|시키다|당하다|받다|스럽다|거리다|대다)$/
const baseOf = (w) => {
  const m = DERIVED.exec(w)
  return m && m.index > 0 ? w.slice(0, m.index) : ''
}

/**
 * Cấp của từ lấy đúng theo danh mục chính thức của Viện Quốc ngữ Hàn Quốc (tools/data/nikl_vocab.tsv).
 * TOPIK 1 soạn tay trong level1.txt, có kiểm tra đủ từ. Danh từ đã dạy ở dạng N하다 (공부 → 공부하다) thì không dạy lại.
 */
const official = lines('data/nikl_vocab.tsv').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'))
{
  const missing = []
  for (const [lv, w] of official) {
    if (course.has(w) || course.has(w + '하다')) continue
    if (lv === '1') { missing.push(w); continue }
    // Từ điển chỉ có dạng tính từ, động từ: 다양 → 다양하다.
    const form = byWord.has(w) ? w : ['하다', '되다'].map((x) => w + x).find((x) => byWord.has(x)) ?? w
    if (!course.has(form)) course.set(form, { level: Number(lv), vi: gloss1.get(form) ?? '', related: [] })
  }
  if (missing.length) throw new Error(`level1.txt thiếu từ chính thức: ${missing.join(' ')}`)
}
/** Các bài "Từ mới 2026" nối vào cuối cấp. */
const newLessons = []
for (const e of krdict) if (e.unit === '구' && !byWord.has(e.word)) byWord.set(e.word, [{ ...e, pos: '구' }])
for (const l of lines('curated/new_2026.txt')) {
  if (l.startsWith('## ')) {
    const [level, title] = l.slice(3).split(' | ')
    newLessons.push({ level: Number(level), title: title.trim(), words: [] })
  } else if (l.trim() && !l.startsWith('#')) for (const w of l.split(';').map((x) => x.trim())) {
    if (!byWord.has(w)) throw new Error(`Từ mới không có trong từ điển: ${w}`)
    if (course.has(w)) { console.warn('Từ mới đã có trong danh mục:', w); continue }
    course.set(w, { level: newLessons.at(-1).level, vi: '', related: [], fresh: true })
    newLessons.at(-1).words.push(w)
  }
}
for (const w of byWord.keys()) {
  const base = baseOf(w)
  if (base && course.has(base) && !course.has(w) && syllables(base).length >= 2 && graded(w).length) course.get(base).related.push(w)
}

// ================================================================ xếp bài

const CAT_VI = {
  인간: 'Con người', 삶: 'Đời sống', 식생활: 'Ăn uống', 의생활: 'Quần áo, trang phục', 주생활: 'Nhà cửa', '사회 생활': 'Xã hội',
  '경제 생활': 'Kinh tế, mua bán', 교육: 'Giáo dục', 종교: 'Tôn giáo', 문화: 'Văn hóa', '정치와 행정': 'Chính trị, hành chính',
  자연: 'Tự nhiên', 동식물: 'Động thực vật', 과학: 'Khoa học',
}
const SUB_VI = {
  '인간 > 감정': 'Cảm xúc', '인간 > 성격': 'Tính cách', '인간 > 태도': 'Thái độ', '인간 > 신체 부위': 'Cơ thể', '인간 > 신체 행위': 'Cử động',
  '인간 > 인지 행위': 'Suy nghĩ, nhận thức', '인간 > 능력': 'Năng lực', '인간 > 사람의 종류': 'Các kiểu người',
  '삶 > 친족 관계': 'Họ hàng', '삶 > 병과 증상': 'Bệnh và triệu chứng', '삶 > 치료 행위': 'Chữa bệnh', '삶 > 여가 활동': 'Giải trí',
  '삶 > 일상 행위': 'Việc hằng ngày', '삶 > 삶의 상태': 'Hoàn cảnh sống', '삶 > 삶의 행위': 'Cuộc đời',
  '사회 생활 > 직업': 'Nghề nghiệp', '사회 생활 > 직장 생활': 'Công sở', '사회 생활 > 교통 이용 행위': 'Đi lại', '사회 생활 > 교통 수단': 'Phương tiện',
  '사회 생활 > 언어 행위': 'Nói năng', '사회 생활 > 통신 행위': 'Liên lạc', '사회 생활 > 매체': 'Truyền thông', '사회 생활 > 인간관계': 'Quan hệ xã hội',
  '사회 생활 > 사회 활동': 'Hoạt động xã hội', '사회 생활 > 사회 행사': 'Sự kiện xã hội',
  '개념 > 시간': 'Thời gian', '개념 > 위치 및 방향': 'Vị trí, phương hướng', '개념 > 모양': 'Hình dáng', '개념 > 성질': 'Tính chất', '개념 > 정도': 'Mức độ',
  '개념 > 양': 'Số lượng', '개념 > 수': 'Con số', '개념 > 순서': 'Thứ tự', '개념 > 색깔': 'Màu sắc', '개념 > 지시': 'Từ chỉ định', '개념 > 접속': 'Từ nối',
  '개념 > 세는 말': 'Đơn vị đếm', '개념 > 빈도': 'Tần suất', '개념 > 속도': 'Tốc độ',
  '자연 > 기상 및 기후': 'Thời tiết', '교육 > 교수 학습 행위': 'Dạy và học', '주생활 > 생활 용품': 'Đồ dùng trong nhà', '식생활 > 음식': 'Món ăn', '경제 생활 > 경제 행위': 'Giao dịch',
}

const lessonsOut = [] // { level, lesson, title, words }
lessons1.forEach((l, i) => lessonsOut.push({ level: 1, lesson: i + 1, title: l.title, words: l.words.map((w) => w.word) }))
const mainEntry = (w) => graded(w).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.hom - b.hom)[0]
const tally = (list) => {
  const m = new Map()
  for (const x of list) m.set(x, (m.get(x) ?? 0) + 1)
  return m
}
for (let level = 2; level <= 6; level++) {
  const bands = []
  const list = [...course].filter(([, c]) => c.level === level && !c.fresh).map(([w]) => w).sort((a, b) => score(b) - score(a) || (a < b ? -1 : 1))
  for (let i = 0; i < list.length; i += 120) bands.push(list.slice(i, i + 120))
  let lesson = 0
  // Trong mỗi nhóm 120 từ cùng độ thông dụng, gom từ cùng chủ đề vào một bài.
  for (const band of bands) {
    const cat = (w) => mainEntry(w)?.cat ?? ''
    const top = (w) => cat(w).split(' > ')[0]
    const count = tally(band.map(cat))
    band.sort((a, b) => top(a).localeCompare(top(b)) || count.get(cat(b)) - count.get(cat(a)) || cat(a).localeCompare(cat(b)) || score(b) - score(a))
    const groups = []
    for (let j = 0; j < band.length; j += 10) groups.push(band.slice(j, j + 10))
    if (groups.length > 1 && groups.at(-1).length < 5) groups.at(-2).push(...groups.pop())
    for (const g of groups) {
      const best = (f) => [...tally(g.map(f))].sort((a, b) => b[1] - a[1])[0]
      const [s, sn] = best(cat)
      const [t, tn] = best(top)
      lessonsOut.push({ level, lesson: ++lesson, title: (sn >= 5 && SUB_VI[s]) || (tn >= 6 && CAT_VI[t]) || '', words: g })
    }
  }
  for (const l of newLessons.filter((x) => x.level === level)) lessonsOut.push({ ...l, lesson: ++lesson })
}

// ================================================================ câu ví dụ

function courseMatch(tok) {
  const m = matcher.match(tok)
  if (!m) return null
  if (course.has(m.word)) return m
  const base = baseOf(m.word)
  return base && course.has(base) ? { word: base, noun: false } : { ...m, outside: true }
}
const headOf = (tok) => tok.search(/[\uac00-\ud7a3]/)

const multiWord = [...course.keys()].filter((w) => w.includes(' '))

/** Các từ của giáo trình trong câu; pos ≥ 0 khi từ đứng nguyên dạng ở đầu cụm (khoét được chỗ trống). */
function targets(ko) {
  const out = []
  let at = 0
  for (const tok of ko.split(' ')) {
    const lead = headOf(tok)
    const m = lead >= 0 ? courseMatch(tok) : null
    if (m && !m.outside) out.push({ word: m.word, pos: m.noun ? at + lead : -1 })
    at += tok.length + 1
  }
  for (const w of multiWord) if (ko.includes(w)) out.push({ word: w, pos: PHRASES.includes(w) ? -1 : ko.indexOf(w) })
  return out
}

const hardest = (ko) => Math.max(1, ...targets(ko).map((t) => course.get(t.word).level))
for (const [ko, vi] of dictVi) sentences.push({ ko, vi, level: hardest(ko) })
// Bỏ câu một từ và câu có chú thích trong ngoặc: không hợp với bài sắp xếp, nghe hiểu.
for (const s of situations) for (const { ko, vi } of [...s.items, ...s.dialogue]) if (ko.includes(' ') && !vi.includes('(')) sentences.push({ ko, vi, level: hardest(ko) })

const exOf = new Map() // từ → [{ ko, vi, pos }]
for (const s of [...sentences].sort((a, b) => a.ko.length - b.ko.length)) {
  for (const t of targets(s.ko)) {
    const l = exOf.get(t.word) ?? []
    if (l.length < 4 && !l.some((y) => y.ko === s.ko)) l.push({ ko: s.ko, vi: s.vi, pos: t.pos })
    exOf.set(t.word, l)
  }
}

// Từ mà bộ nhận diện không nối được với câu soạn riêng (rút gọn, dễ lẫn với từ khác): so thẳng theo mặt chữ.
for (const w of course.keys()) if (!exOf.has(w)) {
  const stem = w.endsWith('다') ? w.slice(0, -1) : ''
  const heads = !stem ? [w] : [stem, ...(w === '줄짓다' ? ['줄지'] : [...stem].length > 2 ? [stem.slice(0, -1)] : [])]
  for (const h of heads) {
    const fits = (tok) => (stem ? tok.startsWith(h) : tok === h || (tok.startsWith(h) && /^(은|는|이|가|을|를|의|에|에서|으로|로|도|과|와|이다|입니다|이에요)$/.test(tok.slice(h.length).replace(/[^가-힣]/g, ''))))
    const s = sentences.find((x) => x.written && x.ko.split(' ').some((t) => fits(t.replace(/^[^가-힣]+/, ''))))
    if (!s) continue
    exOf.set(w, [{ ko: s.ko, vi: s.vi, pos: stem ? -1 : s.ko.search(new RegExp(`(?<![가-힣])${h}`)) }])
    break
  }
}

/** Các mục từ điển cùng cách viết, chọn mục hợp với nghĩa biên soạn. */
function pickEntries(w) {
  const all = graded(w)
  if (!all.length) return (byWord.get(w) ?? []).filter((e) => !BOUND.has(e.pos))
  const vi = gloss1.get(w)
  if (vi) {
    const keys = vi.toLowerCase().split(/[;,(]/).map((x) => x.replace(/\)/g, '').trim()).filter(Boolean)
    const hit = all.filter((e) => e.senses.some((s) => {
      const gs = tidy(s.vi).toLowerCase().split(/[,;] ?/)
      return keys.some((k) => gs.some((g) => g === k || (k.length > 3 && g.includes(k))))
    }))
    if (hit.length) return hit
  }
  const g = gradeOf(w)
  const late = (e) => (e.pos === '감탄사' ? 1 : 0)
  return all.filter((e) => LEVELS.indexOf(e.level) === g).sort((a, b) => late(a) - late(b) || a.hom - b.hom)
}

/** Câu ví dụ tiếng Hàn của từ điển (không có bản dịch). */
function dictExamples(w, entries, max, wantPhrase) {
  const pool = []
  entries.forEach((e, ei) => e.senses.slice(0, 2).forEach((s, si) => s.ex.forEach((x) => {
    if (x[0] === 'd') return
    const t = tidy(x[1])
    if (x[0] === 'p' ? !wantPhrase : t.length < 10 || t.length > 42) return
    let at = 0
    let pos = -2
    let hard = 0
    if (w.includes(' ') && t.includes(w)) pos = t.indexOf(w)
    for (const tok of t.split(' ')) {
      const lead = headOf(tok)
      const m = lead < 0 ? null : matcher.match(tok)
      if (m) {
        if (m.word === w || baseOf(m.word) === w) {
          if (pos < 0) pos = m.noun && m.word === w ? at + lead : -1
        } else if (!course.has(m.word) && !course.has(baseOf(m.word))) hard++
      }
      at += tok.length + 1
    }
    if (pos === -2) return
    // Ưu tiên câu ngắn, ít từ ngoài giáo trình, thuộc nghĩa đầu tiên.
    pool.push({ t, pos, phrase: x[0] === 'p', cost: t.length * 0.5 + hard * 6 + si * 5 + ei * 4 })
  })))
  pool.sort((a, b) => a.cost - b.cost)
  const out = []
  const phrase = pool.find((x) => x.phrase)
  if (phrase) out.push(phrase)
  for (const x of pool) {
    if (out.length >= max) break
    if (!x.phrase) out.push(x)
  }
  return out
}

// ================================================================ ghi CSDL

const outDir = resolve(here, '../data')
mkdirSync(outDir, { recursive: true })
const file = join(outDir, 'content.db')
rmSync(file, { force: true })
const db = new DatabaseSync(file)
db.exec(`
PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA page_size=4096;
CREATE TABLE words(id INTEGER PRIMARY KEY, word TEXT NOT NULL UNIQUE, pron TEXT NOT NULL, rom TEXT NOT NULL, ini TEXT NOT NULL, hanja TEXT NOT NULL, hanViet TEXT NOT NULL,
  meaningVi TEXT NOT NULL, pos TEXT NOT NULL, related TEXT NOT NULL, defKo TEXT NOT NULL, defVi TEXT NOT NULL, level INTEGER NOT NULL, lesson INTEGER NOT NULL, orderInLevel INTEGER NOT NULL, topic TEXT NOT NULL);
CREATE TABLE lessons(level INTEGER NOT NULL, lesson INTEGER NOT NULL, title TEXT NOT NULL, preview TEXT NOT NULL, wordCount INTEGER NOT NULL, PRIMARY KEY(level, lesson)) WITHOUT ROWID;
CREATE TABLE examples(id INTEGER PRIMARY KEY, wordId INTEGER NOT NULL, ko TEXT NOT NULL, vi TEXT NOT NULL, pos INTEGER NOT NULL);
CREATE TABLE sentences(id INTEGER PRIMARY KEY, level INTEGER NOT NULL, ko TEXT NOT NULL, vi TEXT NOT NULL, words TEXT NOT NULL);
CREATE TABLE chars(ch TEXT PRIMARY KEY, hanViet TEXT NOT NULL, eum TEXT NOT NULL, meaningVi TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE dict(id INTEGER PRIMARY KEY, word TEXT NOT NULL, hom INTEGER NOT NULL, pos TEXT NOT NULL, pron TEXT NOT NULL, rom TEXT NOT NULL, ini TEXT NOT NULL, hanja TEXT NOT NULL, hanViet TEXT NOT NULL, meaningVi TEXT NOT NULL, senses TEXT NOT NULL);
CREATE TABLE grammar(id INTEGER PRIMARY KEY, level INTEGER NOT NULL, afterLesson INTEGER NOT NULL, orderNo INTEGER NOT NULL, title TEXT NOT NULL, pattern TEXT NOT NULL, body TEXT NOT NULL, examples TEXT NOT NULL);
CREATE TABLE readings(id INTEGER PRIMARY KEY, level INTEGER NOT NULL, afterLesson INTEGER NOT NULL, orderNo INTEGER NOT NULL, title TEXT NOT NULL, titleKo TEXT NOT NULL, body TEXT NOT NULL, questions TEXT NOT NULL);
CREATE TABLE exam(id INTEGER PRIMARY KEY, type TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE extras(kind TEXT NOT NULL, id INTEGER NOT NULL, level INTEGER NOT NULL, topic TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(kind, id)) WITHOUT ROWID;
CREATE TABLE phrases(id INTEGER PRIMARY KEY, grp TEXT NOT NULL, icon TEXT NOT NULL, title TEXT NOT NULL, titleKo TEXT NOT NULL, tip TEXT NOT NULL, body TEXT NOT NULL, dialogue TEXT NOT NULL);
BEGIN;`)

const POS_VI = {
  명사: 'danh từ', 동사: 'động từ', 형용사: 'tính từ', 부사: 'trạng từ', 관형사: 'định từ', 감탄사: 'thán từ', 대명사: 'đại từ', 수사: 'số từ', '의존 명사': 'danh từ phụ thuộc',
  조사: 'trợ từ', 어미: 'đuôi câu', 접사: 'phụ tố', '보조 동사': 'trợ động từ', '보조 형용사': 'trợ tính từ', 관용구: 'quán ngữ', 속담: 'tục ngữ', 구: 'cụm từ', '문법‧표현': 'ngữ pháp',
}
const plain = (s) => s.toLowerCase().replace(/[^a-z]/g, '')
const cleanPron = (p) => (p && /^[\uac00-\ud7a3 ]+$/.test(p) ? p : '')

/** Chủ đề: ưu tiên bảng xếp tay, rồi tới phân loại nghĩa của đúng mục từ đang dùng. */
const topicMap = new Map(lines('curated/topics.txt').filter((l) => l.includes(':') && !l.startsWith('#')).flatMap((l) => {
  const [id, list] = l.split(':')
  if (!subTopic(id)) throw new Error(`topics.txt: không có nhóm "${id}"`)
  return list.split(',').map((w) => [w.trim(), id])
}))
for (const w of topicMap.keys()) if (!course.has(w)) console.warn(`topics.txt: "${w}" không có trong giáo trình`)
const noTopic = []
function topicOf(w, entries) {
  const cat = [...entries, ...graded(w), ...(byWord.get(w) ?? [])].find((e) => e.cat)?.cat ?? ''
  const id = topicMap.get(w) ?? topicOfCat(cat)
  if (!id) noTopic.push(cat ? `${w} (${cat})` : w)
  return id
}

const insW = db.prepare('INSERT INTO words VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
const insL = db.prepare('INSERT INTO lessons VALUES(?,?,?,?,?)')
const insE = db.prepare('INSERT INTO examples(wordId, ko, vi, pos) VALUES(?,?,?,?)')
const usedChars = new Map()
let wid = 0
const stat = { noEx: [], noVi: [], translated: [0, 0, 0, 0, 0, 0, 0], total: [0, 0, 0, 0, 0, 0, 0], examples: 0 }
for (let level = 1; level <= 6; level++) {
  let order = 0
  for (const l of lessonsOut.filter((x) => x.level === level)) {
    insL.run(level, l.lesson, l.title, l.words.slice(0, 4).join(' · '), l.words.length)
    for (const w of l.words) {
      const c = course.get(w)
      const entries = pickEntries(w)
      const main = entries[0]
      const origin = [...new Set(entries.map((e) => cleanOrigin(e.origin)).filter(Boolean))].slice(0, 2)
      const hv = [...new Set(origin.map(hanViet).filter(Boolean))].join(' / ')
      const vi = c.vi || shortGloss(entries) || EXTRA_VI[w] || ''
      if (!vi) stat.noVi.push(w)
      const pron = cleanPron(main?.pron) || pronounce(w)
      insW.run(++wid, w, pron === w ? '' : pron, plain(romanize(w, pron)), initials(w), origin.join(' / '), hv, vi, [...new Set(entries.map((e) => POS_VI[e.pos]).filter(Boolean))].slice(0, 2).join(', '),
        c.related.join(', '), tidy(main?.senses[0]?.def), tidy(main?.senses[0]?.viDef), level, l.lesson, ++order, topicOf(w, entries))
      for (const o of origin) {
        const chars = [...o]
        // Âm Hàn của từng chữ Hán, khi số chữ khớp số âm tiết.
        const aligned = chars.every((x) => HAN.test(x)) && chars.length === [...w].length
        chars.forEach((ch, i) => { if (HAN.test(ch) && !usedChars.get(ch)) usedChars.set(ch, aligned ? [...w][i] : '') })
      }
      const cur = (exOf.get(w) ?? []).slice(0, 3)
      const extra = main ? dictExamples(w, entries, cur.length >= 2 ? 1 : 3 - cur.length, level <= 2 && cur.length < 3) : []
      stat.total[level]++
      if (cur.length) stat.translated[level]++
      if (!cur.length && !extra.length) stat.noEx.push(w)
      for (const x of cur) { insE.run(wid, x.ko, x.vi, x.pos); stat.examples++ }
      for (const x of extra) if (!cur.some((y) => y.ko === x.t)) { insE.run(wid, x.t, '', x.pos); stat.examples++ }
    }
  }
}
// Câu có bản dịch, xếp theo cấp; words = các từ giáo trình trong câu, cách nhau bằng "|".
const insS = db.prepare('INSERT INTO sentences(level, ko, vi, words) VALUES(?,?,?,?)')
for (const s of new Map(sentences.map((x) => [x.ko, x])).values()) insS.run(s.level, s.ko, s.vi, [...new Set(targets(s.ko).map((t) => t.word))].join('|'))

// Nghĩa từng chữ Hán: ưu tiên bảng soạn tay; nghĩa tự động chỉ giữ khi đủ rõ (bỏ "họ…", "viết tắt…", chú thích trong ngoặc).
const charVi = new Map(readFileSync('tools/curated/hanja_vi.txt', 'utf8').split('\n').filter((l) => !l.startsWith('#')).flatMap((l) => l.trim().split('|')).filter(Boolean).map((x) => x.split('=')))
const autoVi = (vi) => {
  const m = vi.replace(/\([^)]*\)?/g, '').trim()
  return /^(họ|viết tắt|dùng trong|xem|biến thể|hình th|tên gọi|dân tộc|trợ từ)(\s|$)/i.test(m) || m.length > 30 ? '' : m
}
const insC = db.prepare('INSERT INTO chars VALUES(?,?,?,?)')
for (const [ch, eum] of usedChars) if (hanja.has(ch)) insC.run(ch, hanja.get(ch).hv, eum, charVi.get(ch) ?? autoVi(hanja.get(ch).vi))

// Từ điển: toàn bộ mục, kể cả quán ngữ, tục ngữ, ngữ pháp.
const insD = db.prepare('INSERT INTO dict VALUES(?,?,?,?,?,?,?,?,?,?,?)')
let nd = 0
for (const e of krdict) {
  const senses = e.senses.map((s) => [NO_VI.test(s.vi) ? '' : tidy(s.vi), tidy(s.viDef)]).filter(([a, b]) => a || b)
  if (!senses.length || !e.word) continue
  const pron = cleanPron(e.pron)
  const hj = cleanOrigin(e.origin)
  const ko = e.word.replace(/[^\uac00-\ud7a3 ]/g, '')
  insD.run(++nd, e.word, e.hom ?? 0, POS_VI[e.pos] ?? POS_VI[e.unit] ?? '', pron === e.word ? '' : pron, plain(romanize(ko, pron || pronounce(ko))), initials(ko.replace(/ /g, '')), hj, hanViet(hj),
    senses.map(([a, b]) => a || b).join('; ').slice(0, 300), JSON.stringify(senses))
}

/** Rải n mục đều trên các bài của cấp. */
const spread = (i, n, total) => Math.max(1, Math.min(total, Math.round(((i + 1) * total) / (n + 0.5))))
const lessonCount = (level) => lessonsOut.filter((x) => x.level === level).length
const insG = db.prepare('INSERT INTO grammar VALUES(?,?,?,?,?,?,?,?)')
const insP = db.prepare('INSERT INTO phrases VALUES(?,?,?,?,?,?,?,?)')
for (const s of situations) insP.run(s.id, s.group, s.icon, s.title, s.titleKo, s.tip, JSON.stringify(s.items), JSON.stringify(s.dialogue))
{
  // Ngân hàng đề thi thử: body = { lines: [[người nói, lời]], qs: [{ q, o: [đúng, sai, sai, sai] }], note, answer?, ins? }.
  const insX = db.prepare('INSERT INTO exam VALUES(?,?,?)')
  let u = null
  const units = []
  for (const raw of lines('curated/exam.txt')) {
    const l = raw.trim()
    if (l.startsWith('## ')) { const [id, type] = l.slice(3).split('|').map((x) => x.trim()); units.push(u = { id: Number(id), type, lines: [], qs: [], note: '' }); continue }
    if (!l || !u || l.startsWith('#')) continue
    const rest = l.slice(1).trim()
    if (l[0] === '?') u.qs.push({ q: rest, o: [] })
    else if (l[0] === '*') { if (!u.qs.length) u.qs.push({ q: '', o: [] }); u.qs.at(-1).o.unshift(rest) }
    else if (l[0] === '-') u.qs.at(-1).o.push(rest)
    else if (l[0] === '>') u.note = rest
    else if (l[0] === '+') u.ins = rest
    else if (l[0] === '=') u.answer = rest
    else if (u.answer !== undefined) u.answer += '\n' + l
    else { const m = /^([가-힣]{1,4}): (.+)$/.exec(l); const sp = m && !['날짜', '장소', '신청', '상품', '시간', '요금', '제목'].includes(m[1]) ? m : null; u.lines.push(sp ? [sp[1], sp[2]] : ['', l]) }
  }
  const seen = new Set()
  for (const { id, type, ...b } of units) {
    const bad = seen.has(id) ? 'trùng id' : !b.note ? 'thiếu giải thích' : b.qs.some((q) => q.o.length !== 4 || new Set(q.o).size !== 4) ? 'mỗi câu cần 1 đúng, 3 sai khác nhau'
      : type === 'order' && b.lines.length !== 4 ? 'cần đúng 4 câu' : type === 'insert' && !(b.ins && b.lines[0][1].includes('[ ]')) ? 'thiếu [ ] hoặc câu cần chèn'
        : /^(write|speak)/.test(type) ? (b.answer ? '' : 'thiếu bài mẫu') : !b.qs.length && !['order', 'insert'].includes(type) ? 'thiếu câu hỏi' : ''
    if (bad) throw new Error(`exam.txt ${id}: ${bad}`)
    seen.add(id)
    insX.run(id, type, JSON.stringify(b))
  }
  console.log('Ngân hàng đề:', units.length, 'mục,', units.reduce((n, x) => n + (x.qs.length || 1), 0), 'câu')
}
{
  // Từ dễ nhầm (cf) và câu sai (er); định dạng ghi ở đầu hai file nguồn. Kiểu dữ liệu: src/data/extras.ts.
  const insE = db.prepare('INSERT INTO extras VALUES(?,?,?,?,?,?)')
  const cut = (l) => l.split('|').map((x) => x.trim())
  const fail = (file, id, why) => { throw new Error(`${file} ${id}: ${why}`) }
  const source = (file) => lines(`curated/${file}`).map((l) => l.trim()).filter((l) => l && !l.startsWith('//'))
  const groups = []
  for (const l of source('confuse.txt')) {
    const rest = l.slice(1).trim()
    if (l[0] === '#') { const [id, names, tip] = cut(rest); groups.push({ id: Number(id), names: names.split(' / '), tip, w: [], n: [], q: [], g: [] }); continue }
    const c = groups.at(-1)
    if (l[0] === '=') { const [w, d] = cut(rest); c.w.push({ w, d, ex: [] }) }
    else if (l[0] === '-') c.w.at(-1).ex.push(cut(rest))
    else if (l[0] === '!') c.n.push(rest)
    else if (l[0] === '>') c.g = rest.split(' ').map(Number)
    else if (l[0] === '?') {
      const [s, opts, vi] = cut(rest)
      const o = opts.split(' / ')
      const all = o.length > 1 ? o : [o[0], ...c.names.filter((n) => n !== o[0])]
      c.q.push({ s, a: o[0], o: all, vi })
    } else fail('confuse.txt', c?.id, `dòng lạ "${l}"`)
  }
  const ids = new Set(grammar.map((g) => g.id))
  for (const c of groups) {
    const bad = !c.tip ? 'thiếu giải thích' : c.w.some((w) => !w.d || !w.ex.length || w.ex.some((e) => e.length !== 2 || !e[1])) ? 'mỗi từ cần giải thích và ví dụ có nghĩa' : c.q.length < 3 ? 'cần ít nhất 3 câu điền từ'
      : c.q.some((q) => q.s.split('___').length !== 2 || !q.vi || q.o.length < 2 || new Set(q.o).size !== q.o.length) ? 'câu điền từ cần một chỗ trống, các đáp án khác nhau và nghĩa' : c.g.some((g) => !ids.has(g)) ? 'bài ngữ pháp không có' : ''
    if (bad) fail('confuse.txt', c.id, bad)
    insE.run('cf', c.id, Math.floor(c.id / 100), '', c.names.join(' / '), JSON.stringify({ tip: c.tip, w: c.w, n: c.n, q: c.q, g: c.g }))
  }
  let topic = null
  let count = 0
  for (const l of source('mistakes.txt')) {
    if (l[0] === '@') { topic = cut(l.slice(1)); continue }
    const [id, wrong, ko, vi, why] = cut(l)
    const w = []
    const b = []
    // Cả cụm trong [ ] là chỗ sai, có thể gồm nhiều từ.
    for (const part of wrong.match(/\[[^\]]+\]|[^\s[\]]+/g)) { if (part[0] === '[') { b.push(w.length); w.push(part.slice(1, -1)) } else w.push(part) }
    const left = ko.split(' ')
    const bad = !why ? 'thiếu cột' : !b.length || b.length === w.length ? 'chưa đánh dấu chỗ sai' : wrong.replace(/\[|\]/g, '') === ko ? 'câu sai giống câu đúng'
      : w.find((t, i) => !b.includes(i) && !t.split(' ').every((x) => left.includes(x)))
    if (bad) fail('mistakes.txt', id, bad)
    insE.run('er', Number(id), Math.floor(Number(id) / 100), topic[0], topic[1], JSON.stringify({ w, b, ko, vi, n: why }))
    count++
  }
  console.log('Từ dễ nhầm:', groups.length, 'nhóm,', groups.reduce((n, c) => n + c.q.length, 0), 'câu · câu sai:', count)
}
const insR = db.prepare('INSERT INTO readings VALUES(?,?,?,?,?,?,?,?)')
for (let level = 1; level <= 6; level++) {
  const gs = grammar.filter((g) => g.level === level)
  gs.forEach((g, i) => insG.run(g.id, level, spread(i, gs.length, lessonCount(level)), i, g.title, g.pattern, g.body.join('\n'), JSON.stringify(g.examples)))
  const rs = readings.filter((r) => r.level === level)
  rs.forEach((r, i) => {
    const body = r.body.map((p) => ({
      ...(p.sp ? { sp: p.sp } : {}),
      vi: p.vi,
      t: p.ko.split(' ').map((tok) => [tok, headOf(tok) < 0 ? '' : courseMatch(tok)?.word ?? '']),
    }))
    const qs = r.questions.map((q, qi) => {
      if (!q.right || q.wrong.length !== 3) throw new Error(`Bài đọc ${r.id}: câu hỏi ${qi + 1} phải có 1 đúng, 3 sai`)
      const a = (r.id + qi * 3) % 4
      const o = [...q.wrong]
      o.splice(a, 0, q.right)
      return { q: q.q, o, a }
    })
    insR.run(r.id, level, spread(i, rs.length, lessonCount(level)), i, r.title, r.titleKo, JSON.stringify(body), JSON.stringify(qs))
  })
}
db.exec(`COMMIT;
CREATE INDEX i_words_lesson ON words(level, lesson);
CREATE INDEX i_ex_word ON examples(wordId);
CREATE INDEX i_dict_word ON dict(word);
VACUUM;`)
db.close()

console.log('Từ:', wid, stat.total.slice(1).join('/'), '· bài:', [1, 2, 3, 4, 5, 6].map(lessonCount).join('/'))
console.log('Từ có câu dịch:', stat.translated.slice(1).join('/'), '· câu ví dụ:', stat.examples, '· từ điển:', nd, '· chữ Hán:', usedChars.size)
console.log('Ngữ pháp:', grammar.length, '· bài đọc:', readings.length, '· tình huống giao tiếp:', situations.length, '· câu có bản dịch:', new Set(sentences.map((s) => s.ko)).size)
console.log('Không có ví dụ:', stat.noEx.length, stat.noEx.slice(0, 60).join(' '))
console.log('Không có chủ đề:', noTopic.length, noTopic.slice(0, 40).join(', '))
console.log('Không có nghĩa:', stat.noVi.length, stat.noVi.slice(0, 40).join(' '))
if (process.env.VERBOSE) {
  for (const lv of [1, 2]) {
    const missing = lessonsOut.filter((l) => l.level === lv).flatMap((l) => l.words).filter((w) => !exOf.has(w))
    console.log(`TOPIK ${lv} chưa có câu dịch:`, missing.length, missing.join(' '))
  }
}

// Chọn ít câu từ điển nhất mà phủ được các từ chưa có câu dịch: CANDIDATES=<cấp cao nhất> → tools/.cache/candidates.txt
if (process.env.CANDIDATES) {
  const top = Number(process.env.CANDIDATES)
  const need = new Set([...course].filter(([w, c]) => c.level <= top && !exOf.has(w)).map(([w]) => w))
  const all = need.size
  const pool = new Map()
  for (const w of need) for (const e of pickEntries(w)) for (const s of e.senses.slice(0, 2)) for (const x of s.ex) {
    const t = x[0] === 's' ? tidy(x[1]) : ''
    if (t.length < 9 || t.length > 36 || t.includes(' = ') || pool.has(t)) continue
    const toks = t.split(' ').filter((k) => headOf(k) >= 0).map((k) => matcher.match(k)).filter(Boolean)
    const hard = toks.filter((m) => (course.get(m.word)?.level ?? course.get(baseOf(m.word))?.level ?? 9) > top).length
    if (hard <= 1) pool.set(t, { cover: [...new Set(targets(t).map((k) => k.word))], hard })
  }
  // Tham lam lười: điểm chỉ giảm dần nên chỉ tính lại câu đang đứng đầu.
  const scoreOf = ([t, c]) => {
    const n = c.cover.filter((w) => need.has(w)).length
    return n ? n - t.length * 0.012 - c.hard * 0.3 : -Infinity
  }
  const heap = [...pool].map((e) => ({ e, v: scoreOf(e) })).filter((x) => x.v > -Infinity).sort((a, b) => a.v - b.v)
  const out = []
  while (need.size && heap.length) {
    const x = heap.pop()
    x.v = scoreOf(x.e)
    if (x.v === -Infinity) continue
    if (heap.length && x.v < heap.at(-1).v) {
      let lo = 0
      let hi = heap.length
      while (lo < hi) { const m = (lo + hi) >> 1; if (heap[m].v < x.v) lo = m + 1; else hi = m }
      heap.splice(lo, 0, x)
      continue
    }
    out.push(x.e[0])
    x.e[1].cover.forEach((w) => need.delete(w))
  }
  writeFileSync(join(here, '.cache/candidates.txt'), out.join('\n'))
  console.log(`Câu cần dịch: ${out.length} cho ${all} từ, còn ${need.size} từ không có câu phù hợp`)
}
