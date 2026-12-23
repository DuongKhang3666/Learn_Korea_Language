// @ts-expect-error dự án không cài kiểu của Node, chỉ test này đọc file
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { TOPICS } from '../data/topics'
import { ICONS } from './icons'

it('mọi icon ghi trong dữ liệu đều có thật, nội dung không còn emoji', () => {
  const phrases: string = readFileSync('tools/curated/phrases.txt', 'utf8')
  const names = [...phrases.matchAll(/^## \d+ \| (.+?) \|/gm)].map((m) => m[1])
  expect(names.length).toBeGreaterThan(40)
  for (const n of [...names, ...TOPICS.map((t) => t.icon)]) expect(ICONS, n).toHaveProperty(n)
  for (const f of ['phrases', 'exam', 'readings']) expect(readFileSync(`tools/curated/${f}.txt`, 'utf8')).not.toMatch(/\p{Emoji_Presentation}|\uFE0F/u)
})
