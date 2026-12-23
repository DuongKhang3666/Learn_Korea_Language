# Âm thanh

Giọng đọc do mô hình [Supertonic 3](https://huggingface.co/supertone-oss-archive/supertonic-3) tạo ngay trên máy (mã nguồn MIT, mô hình OpenRAIL-M: được dùng và phân phối âm thanh tạo ra, phải ghi rõ là giọng máy). Mọi file trung gian nằm trong `tools/.cache/tts/`, không đưa vào git. Cần card NVIDIA; Python 3.11.

## Chuẩn bị một lần (chạy trong `tools/.cache/tts/`)

```powershell
py -3.11 -m venv venv; venv/Scripts/pip install supertonic lameenc numpy; venv/Scripts/pip uninstall -y onnxruntime; venv/Scripts/pip install "onnxruntime-gpu[cuda,cudnn]" nvidia-cudnn-cu13
py -3.11 -m venv asr; asr/Scripts/pip install faster-whisper nvidia-cudnn-cu12 nvidia-cublas-cu12
venv/Scripts/hf download supertone-oss-archive/supertonic-3 --revision aafc6e32416a594460b32413efc49d7fe4ce6d46 --local-dir model
```

Hai môi trường tách riêng vì cần hai bản thư viện CUDA khác nhau.

## Tạo lại (chạy từ thư mục gốc, đặt `PYTHONUTF8=1`)

1. `node tools/audio/texts.mjs`: liệt kê mọi câu app đọc, chia gói, chọn giọng nam/nữ.
2. `venv python tools/audio/make.py 1`: tạo mp3. Câu đã có thì bỏ qua, nên thêm nội dung mới chỉ tạo phần mới.
3. `asr python tools/audio/check.py 1`: Whisper nghe lại từng câu.
4. `node tools/audio/score.mjs`: so chữ nghe được với cách đọc đúng, chọn bản tốt nhất vào `chosen.json`, ghi câu chưa đạt vào `retry.json`.
5. Còn câu chưa đạt: `make.py 2 tools/.cache/tts/retry.json`, `check.py 2`, rồi chạy lại bước 4.
6. `npm run audio`: gộp vào `public/audio/`.

Giọng ghi trong `voices.json`. Đổi giọng hoặc cách đọc thì xoá `clips/` để tạo lại từ đầu.
