// Ghép câu ví dụ của từ điển với bản dịch thành tools/curated/dict_vi.txt.
//   node tools/merge-dict-vi.mjs <file câu tiếng Hàn> <file bản dịch "số dòng + bản dịch">...
// Câu đã có trong dict_vi.txt được giữ lại, bản dịch mới ghi đè bản cũ.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const OUT = 'tools/curated/dict_vi.txt';
const [koFile, ...viFiles] = process.argv.slice(2);
const ko = readFileSync(koFile, 'utf8').split(/\r?\n/);
const out = new Map();
if (existsSync(OUT)) {
  for (const line of readFileSync(OUT, 'utf8').split(/\r?\n/)) {
    const i = line.indexOf(' = ');
    if (i > 0 && !line.startsWith('#')) out.set(line.slice(0, i), line.slice(i + 3));
  }
}
let bad = 0;
const seen = new Set();
for (const f of viFiles) {
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = /^(\d+) (.+)$/.exec(line);
    const src = m && ko[Number(m[1]) - 1]?.trim();
    if (!src || src.includes(' = ')) { console.warn('Bỏ qua:', line); bad++; continue; }
    if (seen.has(m[1])) console.warn('Trùng số:', m[1]);
    seen.add(m[1]);
    out.set(src, m[2].trim());
  }
}
const head = '# Bản dịch các câu ví dụ lấy từ từ điển (tạo bằng tools/merge-dict-vi.mjs).\n';
writeFileSync(OUT, head + [...out].map(([k, v]) => `${k} = ${v}`).join('\n') + '\n');
console.log(`${out.size} câu, bỏ ${bad}`);
