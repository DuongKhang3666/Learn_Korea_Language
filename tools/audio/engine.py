"""Giọng đọc Supertonic 3 chạy trên GPU, tạo nhiều câu một lượt."""
import json
import os
from pathlib import Path

import numpy as np
import onnxruntime as ort

CACHE = Path(__file__).resolve().parent.parent / '.cache' / 'tts'
RATE = 44100
STEPS = 8


def _session(name, cpu=False):
    o = ort.SessionOptions()
    o.log_severity_level = 3
    o.intra_op_num_threads = 4
    p = ['CPUExecutionProvider'] if cpu else [('CUDAExecutionProvider', {'cudnn_conv_algo_search': os.environ.get('ALGO', 'DEFAULT'), 'gpu_mem_limit': 4 << 30}), 'CPUExecutionProvider']
    return ort.InferenceSession(str(CACHE / 'model/onnx' / f'{name}.onnx'), sess_options=o, providers=p)


class Engine:
    def __init__(self):
        from supertonic.core import Style, Supertonic, UnicodeProcessor
        ort.preload_dlls()
        m = CACHE / 'model/onnx'
        cfg = json.loads((m / 'tts.json').read_text('utf8'))
        self.model = Supertonic(cfg, UnicodeProcessor(str(m / 'unicode_indexer.json')), _session('duration_predictor', True),
                                _session('text_encoder'), _session('vector_estimator'), _session('vocoder'))
        self.Style = Style
        self.styles = {}

    def style(self, voice, n):
        if voice not in self.styles:
            j = json.loads((CACHE / 'model/voice_styles' / f'{voice}.json').read_text('utf8'))
            self.styles[voice] = [np.array(j[k]['data'], dtype=np.float32).reshape(j[k]['dims']) for k in ('style_ttl', 'style_dp')]
        return self.Style(*[np.repeat(x, n, axis=0) for x in self.styles[voice]])

    def speak(self, texts, voice, seed=0, speed=1.0):
        """Trả về danh sách sóng âm float32 (44,1 kHz), cùng thứ tự với texts."""
        np.random.seed(seed)
        wav, dur = self.model(texts, self.style(voice, len(texts)), STEPS, speed, 'ko')
        return [w[:int(d * RATE)] for w, d in zip(wav, dur.reshape(-1))]


def trim(w, pad=0.06, floor=0.01):
    """Cắt khoảng lặng đầu và cuối, giữ lại một chút cho tự nhiên."""
    n = RATE // 100
    e = np.sqrt(np.mean(w[:len(w) // n * n].reshape(-1, n) ** 2, axis=1))
    on = np.flatnonzero(e > max(floor, e.max() * 0.02))
    if not len(on):
        return w
    p = int(pad * RATE)
    return w[max(0, on[0] * n - p):min(len(w), (on[-1] + 1) * n + p * 2)]
