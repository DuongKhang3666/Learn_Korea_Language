/**
 * Liệt kê mọi câu chữ mà app đọc thành tiếng, chia theo gói âm thanh → tools/.cache/tts/texts.json.
 *   base   Hangul, từ TOPIK 1–2 và câu giao tiếp (có sẵn ngay lần mở đầu)
 *   words  từ TOPIK 3–6, cụm số đếm
 *   s1…s6  câu có bản dịch, bài đọc, ngữ pháp, bài nghe của từng cấp
 * Mỗi mục là [khoá, 'F' | 'M', chữ đưa cho máy đọc]. Mỗi câu chỉ nằm ở gói đầu tiên cần nó.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { audioKey } from '../../src/data/audioKey.ts'
import { compose, decompose } from '../../src/data/hangul.ts'
import { conjugate, kindOf } from '../../src/data/conjugate.ts'
import { native, sino, spellNumbers } from '../../src/data/numbers.ts'

const here = import.meta.dirname
const db = new DatabaseSync(join(here, '../../data/content.db'), { readOnly: true })
const all = (sql) => db.prepare(sql).all()

const packs = {}
const seen = new Set()
/** Chữ đưa cho máy đọc: số và ký hiệu viết thành chữ, nếu không máy dễ đọc sai. */
const say = (t) => spellNumbers(t
  .replace(/(\d+)\.(\d+)/g, (_, a, b) => `${sino(Number(a))} 점 ${[...b].map((d) => '영일이삼사오육칠팔구'[d]).join('')}`)
  .replace(/6월/g, '유월').replace(/10월/g, '시월').replace(/\s*%/g, ' 퍼센트').replace(/(\d)\s*km/g, '$1 킬로미터').replace(/(\d)\s*m(?![a-z])/g, '$1 미터')
  .replace(/(\d)\s*\+\s*(\d)/g, '$1 더하기 $2').replace(/(\d)\s*[-~]\s*(\d)/g, '$1에서 $2'))
/** Từ đọc bằng giọng nữ cho đồng đều; câu lẻ cứ ba câu có một câu giọng nam để quen tai. */
const pick = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 3 ? 'F' : 'M' }
function add(pack, text, sex) {
  const key = audioKey(text)
  if (!/[가-힣]/.test(key) || seen.has(key)) return
  seen.add(key)
  ;packs[pack].push([key, sex ?? pick(key), say(key)])
}
for (const p of ['base', 'words', 's1', 's2', 's3', 's4', 's5', 's6']) packs[p] = []

const SEX = { 남자: 'M', 여자: 'F', 민호: 'M', 지훈: 'M', 민수: 'M', 현우: 'M', 아저씨: 'M', 기사: 'M', 과장: 'M', 부장: 'M', 사장님: 'M', 신랑: 'M', 란: 'F', 지은: 'F', 수진: 'F', 지수: 'F', 유민: 'F', 미용사: 'F', 승무원: 'F' }
/** Hội thoại: vai đã biết thì theo tên, vai còn lại lấy giọng khác người kia. */
function talk(pack, lines) {
  const who = [...new Set(lines.map(([sp]) => sp))]
  const sex = Object.fromEntries(who.map((sp) => [sp, SEX[sp]]))
  who.forEach((sp, i) => { sex[sp] ??= (sex[who[i ? i - 1 : 1]] ?? 'M') === 'M' ? 'F' : 'M' })
  for (const [sp, t] of lines) add(pack, t, who.length > 1 || SEX[sp] ? sex[sp] : pick(lines[0][1]))
}

for (const w of all('SELECT word, level FROM words ORDER BY level, orderInLevel')) add(w.level <= 2 ? 'base' : 'words', w.word, 'F')
// Bảng chữ và phần ghép chữ: mọi âm tiết ghép được từ nút bấm trên màn hình.
const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
for (const l of LEADS) for (const v of VOWELS) for (const t of ['', ...'ㄱㄴㄷㄹㅁㅂㅅㅇ']) {
  const s = compose(l, v, t)
  if (!decompose(s)) throw new Error(`Ghép sai: ${l}${v}${t}`)
  add(t ? 'words' : 'base', s, 'F')
}
const phrases = all('SELECT * FROM phrases ORDER BY id')
for (const s of phrases) talk('base', JSON.parse(s.dialogue).map((l) => [l.sp, l.ko]))
for (const s of phrases) for (const l of JSON.parse(s.body)) add('base', l.ko)
add('base', '안녕하세요. 만나서 반갑습니다!')

for (const r of all('SELECT level, body FROM readings ORDER BY level, id')) talk(`s${r.level}`, JSON.parse(r.body).map((p) => [p.sp ?? '', p.t.map((t) => t[0]).join(' ')]))
// Đề nghe và đề nói: TOPIK I (id 1xxx) đi với cấp 2, còn lại với cấp 4.
for (const x of all('SELECT id, body FROM exam ORDER BY id')) {
  const b = JSON.parse(x.body)
  const pack = x.id < 2000 || (x.id > 3100 && x.id < 3200) ? 's2' : 's4'
  if (x.id < 3000 && String(x.id)[1] === '1') talk(pack, b.lines)
  if (x.id > 3000) { talk(pack, b.lines.map(([sp, t]) => [sp, t.split(' | ').at(-1)])); add(pack, b.answer ?? '') }
}
for (const s of all('SELECT level, ko FROM sentences ORDER BY level, id')) add(`s${s.level}`, s.ko)
for (const e of all("SELECT w.level, e.ko FROM examples e JOIN words w ON w.id = e.wordId WHERE e.vi != '' ORDER BY w.level, e.id")) add(`s${e.level}`, e.ko)
for (const g of all('SELECT level, examples FROM grammar ORDER BY level, id')) for (const e of JSON.parse(g.examples)) add(`s${g.level}`, e.ko)
// Từ dễ nhầm và câu sai: ví dụ, câu điền từ đã điền, câu đúng.
for (const e of all('SELECT kind, level, data FROM extras ORDER BY kind, id')) {
  const d = JSON.parse(e.data)
  if (e.kind === 'er') { add(`s${e.level}`, d.ko); continue }
  for (const w of d.w) { for (const x of w.ex) add(`s${e.level}`, x[0]); if (/^[가-힣 ]+$/.test(w.w)) add(`s${e.level}`, w.w, 'F') }
  for (const q of d.q) add(`s${e.level}`, q.s.replace('___', q.a))
}
// Từng cụm chạm vào nghe được trong bài đọc và bài xếp câu ngữ pháp.
for (const r of all('SELECT level, body FROM readings ORDER BY level, id')) for (const p of JSON.parse(r.body)) for (const [t, w] of p.t) if (w) add(`s${r.level}`, t, 'F')
for (const g of all('SELECT level, examples FROM grammar ORDER BY level, id')) for (const e of JSON.parse(g.examples)) for (const t of e.ko.split(' ')) add(`s${g.level}`, t, 'F')
// Bốn dạng chia hay dùng nhất của động từ, tính từ TOPIK 1–2; các dạng khác dùng giọng của máy.
for (const w of all('SELECT word, pos FROM words WHERE level <= 2 ORDER BY level, orderInLevel')) {
  const kind = kindOf(w.word, w.pos)
  if (kind) for (const f of ['yo', 'past', 'future', 'formal']) add('words', conjugate(w.word, kind, f) ?? '', 'F')
}
// Luyện số: từng cụm lẻ, app ghép lại khi đọc.
for (let n = 1; n <= 99; n++) for (const u of ['개', '명', '마리', '권', '장', '잔', '병', '대', '켤레', '송이', '살']) if (n <= 30 || u === '살' || u === '명') add('words', `${native(n)} ${u}`, 'F')
for (let n = 1; n <= 12; n++) add('words', `${native(n)} 시`, 'F')
for (let n = 1; n <= 59; n++) add('words', `${sino(n)} 분`, 'F')
for (let n = 1; n <= 31; n++) add('words', `${sino(n)} 일`, 'F')
for (const m of ['일', '이', '삼', '사', '오', '유', '칠', '팔', '구', '시', '십일', '십이']) add('words', `${m}월`, 'F')
for (let n = 1; n <= 95; n++) add('words', sino(n * 10000), 'F')
for (let n = 100; n < 10000; n += 100) add('words', `${sino(n)} 원`, 'F')
for (let n = 1; n <= 40; n++) for (const u of ['층', '개월']) add('words', `${sino(n)} ${u}`, 'F')
add('words', '원', 'F')

const out = Object.fromEntries(Object.entries(packs))
mkdirSync(join(here, '../.cache/tts'), { recursive: true })
writeFileSync(join(here, '../.cache/tts/texts.json'), JSON.stringify(out))
for (const [k, v] of Object.entries(out)) console.log(k, v.length, 'mục,', v.reduce((n, t) => n + t[0].length, 0), 'ký tự')
