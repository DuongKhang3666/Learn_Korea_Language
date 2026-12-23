"""Whisper nghe lại các mp3 của một lượt, ghi vào heard/<lượt>.jsonl. Chạy lại thì làm tiếp phần còn thiếu.

    python tools/audio/check.py <lượt> [số giây tối đa]
Mỗi dòng: [mã, chữ nghe được, độ khớp với chữ đúng (log xác suất trung bình, càng gần 0 càng chắc)].
"""
import hashlib
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from hear import Ear

CACHE = Path(__file__).resolve().parent.parent / '.cache' / 'tts'
BYTES = 4000  # mp3 32 kbps: số byte mỗi giây


def letters(t):
    return re.sub('[^가-힣0-9]', '', t)


def once(t):
    """Cửa sổ ngắn hay làm Whisper lặp lại câu: "계절 계절 계절 계" → "계절"."""
    m = re.match(r'(.{2,}?[.?!]?)(?: \1)+', t)
    return m[1] if m and m[1].startswith(t[m.end():].strip()[:len(m[1])]) else t


def main():
    turn, limit = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 1e9
    text = {hashlib.sha1(x[0].encode()).hexdigest()[:20]: x for p in json.loads((CACHE / 'texts.json').read_text('utf8')).values() for x in p}
    log = CACHE / 'heard' / f'{turn}.jsonl'
    log.parent.mkdir(exist_ok=True)
    done = {json.loads(l)[0] for l in log.read_text('utf8').splitlines()} if log.exists() else set()
    files = [p for p in (CACHE / 'clips' / turn).glob('*.mp3') if p.stem in text and p.stem not in done and p.stat().st_size]
    # Câu ngắn trước; mỗi lô các câu dài gần bằng nhau. Bỏ đoạn dài hơn 28 giây (Whisper nghe từng 30 giây).
    files = sorted((p for p in files if p.stat().st_size < 28 * BYTES), key=lambda p: p.stat().st_size)
    short = [p for p in files if p.stat().st_size < 9 * BYTES]
    ear, t0 = Ear(), time.time()

    def listen(files, frames, name, keep):
        """Nghe từng lô 32 câu, trong lúc đó CPU chuẩn bị sẵn hai lô sau. Trả về các câu mà `keep` không nhận."""
        batches, ready, again = [files[i:i + 32] for i in range(0, len(files), 32)], {}, []
        for i, batch in enumerate(batches):
            if time.time() - t0 > limit:
                break
            for k in range(i, min(i + 3, len(batches))):
                if k not in ready:
                    ready[k] = ear.load(batches[k], pool, frames)
            for p, (heard, fit) in zip(batch, ear(ready.pop(i), [text[p.stem][0] for p in batch])):
                heard = once(heard)
                if keep(text[p.stem][0], heard):
                    out.write(json.dumps([p.stem, heard, fit], ensure_ascii=False) + '\n')
                else:
                    again.append(p)
            out.flush()
            if i % 32 == 0:
                print(f'{name} {i * 32}/{len(files)}, nghe lại {len(again)} · {time.time() - t0:.0f} s', flush=True)
        return again

    with ThreadPoolExecutor(6) as pool, log.open('a', encoding='utf8') as out:
        # Vòng nhanh nghe trong cửa sổ 10 giây. Câu chưa khớp hẳn thì nghe lại trong cửa sổ 30 giây, chính xác hơn mà chậm gấp năm.
        # Âm tiết lẻ thì vòng chậm cũng không nghe rõ hơn, nên nhận luôn.
        again = listen(short, 1000, 'Nhanh', lambda want, got: letters(want) == letters(got) or len(letters(want)) == 1)
        again += [p for p in files if p.stat().st_size >= 9 * BYTES]
        listen(again, 3000, 'Kỹ', lambda want, got: True)
    print(f'Xong {len(files)} câu, {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
