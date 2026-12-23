"""Tạo mp3 cho các câu trong texts.json: clips/<lượt>/<mã>.mp3. Chạy lại thì làm tiếp phần còn thiếu.

    python tools/audio/make.py <lượt> [file json chứa danh sách khoá cần làm]
Mỗi lượt dùng một hạt ngẫu nhiên khác nhau, để câu nào đọc chưa đạt thì có bản khác mà chọn.
"""
import hashlib
import json
import sys
import time

import lameenc
import numpy as np

from engine import CACHE, RATE, Engine, trim

VOICE = json.loads((CACHE.parent.parent / 'audio' / 'voices.json').read_text('utf8'))
# App phát ở tốc độ 0,9 theo mặc định, nên đọc sẵn chậm như vậy thay vì để máy kéo giãn âm thanh.
SPEED = 0.9
name = lambda key: hashlib.sha1(key.encode()).hexdigest()[:20]


def mp3(w):
    rms = np.sqrt(np.mean(w[np.abs(w) > 0.01] ** 2)) if np.any(np.abs(w) > 0.01) else 1
    w = w * min(0.1 / rms, 0.95 / max(1e-6, np.abs(w).max()))  # mọi câu to như nhau
    e = lameenc.Encoder()
    e.silence()
    e.set_channels(1)
    e.set_in_sample_rate(RATE)
    e.set_out_sample_rate(24000)
    e.set_bit_rate(32)
    e.set_quality(2)
    return bytes(e.encode((w * 32767).astype('<i2').tobytes()) + e.flush())


def main():
    turn = sys.argv[1]
    items = [x for p in json.loads((CACHE / 'texts.json').read_text('utf8')).values() for x in p]
    if len(sys.argv) > 2:
        want = set(json.loads(open(sys.argv[2], encoding='utf8').read()))
        items = [x for x in items if x[0] in want]
    out = CACHE / 'clips' / turn
    out.mkdir(parents=True, exist_ok=True)
    have = {p.stem for p in out.iterdir() if p.stat().st_size}
    items = [x for x in items if name(x[0]) not in have]
    e, t0, sec, done = Engine(), time.time(), 0, 0
    for sex in 'FM':
        group = sorted((x for x in items if x[1] == sex), key=lambda x: len(x[2]))
        while group:
            # Lô câu gần dài bằng nhau: câu càng dài lô càng nhỏ để vừa bộ nhớ card.
            n = max(1, min(128, 3000 // max(20, len(group[min(127, len(group) - 1)][2]))))
            batch, group = group[:n], group[n:]
            for x, w in zip(batch, e.speak([x[2] for x in batch], VOICE[sex], seed=int(turn) * 1000 + done % 997, speed=SPEED)):
                sec += len(w) / RATE
                (out / f'{name(x[0])}.mp3').write_bytes(mp3(trim(w)))
            done += len(batch)
            if done % 1024 < len(batch) or not group:
                print(f'{done}/{len(items)} · {sec / 3600:.2f} giờ tiếng · {time.time() - t0:.0f} s', flush=True)
    print(f'Xong lượt {turn}: {done} câu, {sec / 3600:.2f} giờ tiếng, {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
