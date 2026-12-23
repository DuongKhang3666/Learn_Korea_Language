"""Whisper large-v3-turbo nghe lại âm thanh và chép ra chữ Hàn, để biết máy đọc có đúng không."""
import os
import site
from pathlib import Path

for d in site.getsitepackages():
    for b in Path(d).glob('nvidia/*/bin'):
        os.add_dll_directory(str(b))
        os.environ['PATH'] = f'{b};' + os.environ['PATH']
import ctranslate2
import numpy as np
from faster_whisper import WhisperModel, decode_audio

MODEL = 'mobiuslabsgmbh/faster-whisper-large-v3-turbo'


class Ear:
    def __init__(self):
        self.m = WhisperModel(MODEL, device='cuda', compute_type='float16')
        self.t = self.m.hf_tokenizer
        self.prompt = [self.t.token_to_id(x) for x in ('<|startoftranscript|>', '<|ko|>', '<|transcribe|>', '<|notimestamps|>')]

    def mel(self, path, frames=3000):
        f = self.m.feature_extractor(np.concatenate([np.zeros(3200, np.float32), decode_audio(str(path)), np.zeros(8000, np.float32)]))[:, :frames]
        return np.pad(f, ((0, 0), (0, frames - f.shape[1])), constant_values=f.min())

    def load(self, paths, pool, frames=3000):
        """Phổ mel của một lô, tính trước bằng CPU. 100 khung là 1 giây."""
        return [pool.submit(self.mel, p, frames) for p in paths]

    def __call__(self, mels, texts):
        """[(chữ nghe được, độ khớp với chữ đúng)] cho từng file."""
        f = np.stack([m.result() for m in mels]).astype(np.float32)
        enc = self.m.model.encode(ctranslate2.StorageView.from_array(np.ascontiguousarray(f)))
        ids = [self.t.encode(x, add_special_tokens=False).ids for x in texts]
        r = self.m.model.generate(enc, [self.prompt] * len(f), beam_size=1, max_length=min(440, max(map(len, ids)) * 2 + 12))
        a = self.m.model.align(enc, self.prompt[:3], ids, [f.shape[2] // 2] * len(f))
        return [(self.t.decode(x.sequences_ids[0]).strip(), round(float(np.mean(np.log(np.maximum(y.text_token_probs, 1e-9)))), 2)) for x, y in zip(r, a)]
