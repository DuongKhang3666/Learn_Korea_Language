/**
 * Bước 1: rút gọn bộ XML của 한국어기초사전 (11 file, ~380 MB) thành tools/.cache/krdict.json.
 * XML nguồn mỗi thẻ một dòng nên đọc theo dòng, không cần nạp cả cây.
 *
 *   node tools/parse-krdict.mjs <thư mục krdict chứa 001.xml…>
 */
import { createReadStream, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'

const dir = process.argv[2]
if (!dir) { console.error('Thiếu thư mục krdict'); process.exit(1) }

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const unescape = (s) => s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m)
const FEAT = /<feat att="(\w+)" val="(.*)" \/>/

async function parseFile(path) {
  const out = []
  let e = null, sense = null, ex = null, eq = null, form = null, related = false
  const stack = []
  for await (const line of createInterface({ input: createReadStream(path, 'utf8') })) {
    const t = line.trim()
    const m = FEAT.exec(t)
    if (m) {
      const [, att, raw] = m
      const val = unescape(raw).trim()
      const top = stack[stack.length - 1]
      if (!e || related) continue
      if (top === 'SenseExample') { if (att === 'type') ex.type = val; else if (att === 'example') ex.text.push(val) }
      else if (top === 'Equivalent') eq[att] = val
      else if (top === 'Sense') { if (att === 'definition') sense.def = val }
      else if (top === 'Lemma') { if (att === 'writtenForm') e.word = val }
      else if (top === 'WordForm') { if (att === 'type') form.type = val; else if (att === 'pronunciation') form.pron = val; else if (att === 'writtenForm') form.written = val }
      else if (top === 'LexicalEntry') {
        if (att === 'homonym_number') e.hom = Number(val)
        else if (att === 'lexicalUnit') e.unit = val
        else if (att === 'partOfSpeech') e.pos = val
        else if (att === 'vocabularyLevel') e.level = val
        else if (att === 'origin') e.origin = val
        else if (att === 'semanticCategory') e.cat = val
      }
      continue
    }
    const open = /^<(\w+)(?: [^>]*)?>$/.exec(t)
    if (open && !t.endsWith('/>')) {
      const tag = open[1]
      stack.push(tag)
      if (tag === 'LexicalEntry') { e = { id: Number(/val="(\d+)"/.exec(t)[1]), word: '', hom: 0, senses: [], forms: [], pron: '' } }
      else if (tag === 'Sense') { sense = { def: '', vi: '', viDef: '', en: '', ex: [] }; e.senses.push(sense) }
      else if (tag === 'SenseExample') ex = { type: '', text: [] }
      else if (tag === 'Equivalent') eq = {}
      else if (tag === 'WordForm') form = {}
      else if (tag === 'RelatedForm' || tag === 'SenseRelation') related = true
      continue
    }
    const close = /^<\/(\w+)>$/.exec(t)
    if (close) {
      const tag = close[1]
      stack.pop()
      if (tag === 'LexicalEntry') { out.push(e); e = null }
      else if (tag === 'SenseExample') {
        if (ex.text.length) sense.ex.push([ex.type === '구' ? 'p' : ex.type === '대화' ? 'd' : 's', ...ex.text])
      } else if (tag === 'Equivalent') {
        if (eq.language === '베트남어') { sense.vi = eq.lemma ?? ''; sense.viDef = eq.definition ?? '' }
        else if (eq.language === '영어') sense.en = eq.lemma ?? ''
      } else if (tag === 'WordForm') {
        if (form.type === '발음' && !e.pron) e.pron = (form.pron ?? '').replace(/ː/g, '')
        else if (form.written) e.forms.push(form.written)
      } else if (tag === 'RelatedForm' || tag === 'SenseRelation') related = false
    }
  }
  return out
}

const files = readdirSync(dir).filter((f) => f.endsWith('.xml')).sort()
const all = []
// Từng cặp file một: đủ nhanh mà không ngốn bộ nhớ.
for (let i = 0; i < files.length; i += 2) {
  const got = await Promise.all(files.slice(i, i + 2).map((f) => parseFile(join(dir, f))))
  got.forEach((g) => all.push(...g))
}
const cache = resolve(import.meta.dirname, '.cache')
mkdirSync(cache, { recursive: true })
writeFileSync(join(cache, 'krdict.json'), JSON.stringify(all))
console.log(`${all.length} mục từ`)
