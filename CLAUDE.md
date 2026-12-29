# Học Tiếng Hàn

App học tiếng Hàn cho người Việt. Một mã nguồn web (Vite, Preact + Signals, TypeScript, sql.js) chạy ở hai nơi: PWA trên GitHub Pages (iPhone) và APK Android qua Capacitor. Giao diện, chú thích mã và tài liệu đều bằng tiếng Việt.

## Lệnh
- `npm run dev`, `npm test`, `npm run build` (gồm cả kiểm tra kiểu)
- `npm run data`: tạo lại `data/content.db` từ `tools/.cache/` (không có trong git, xem README) và `tools/curated/`
- `CANDIDATES=<n> npm run data`: chọn câu từ điển nên dịch tiếp; dịch xong gộp bằng `node tools/merge-dict-vi.mjs <file Hàn> <file Việt…>`
- `npm run audio`: gộp âm thanh đã tạo vào `public/audio/`; các bước tạo âm thanh ghi ở đầu `tools/audio/README.md`
- `npm run icons`: vẽ lại icon web và Android từ dữ liệu nét viết
- APK: `npm run build && npx cap sync android && cd android && ./gradlew assembleRelease`, với JAVA_HOME trỏ tới JDK 21

## Quy ước
- `src/data/hangul.ts` là nơi duy nhất xử lý âm tiết: tách/ghép jamo, quy tắc đọc, phiên âm. Script trong `tools/` cũng dùng file này. Sửa quy tắc đọc thì chạy test rồi `npm run data`, vì cách đọc được lưu sẵn trong CSDL.
- Khoá tiến độ: `w:<từ>`, `c:<id>` cho thẻ ôn; cờ `g:<id>`, `r:<id>`, `p:<id>` (tình huống giao tiếp), `dl:<id>` (đóng vai), `wr:<chữ>`, `exam:<cấp>` (% cao nhất, từ 60 là đạt cấp), `topik:<đề>:<dạng>` và `topik:speaking` (điểm cao nhất), `course` và `course_gap` (chuyển giáo trình), `hangul_done`, `gb:<id>` và `gp:<id>` (hộp và hạn ôn ngữ pháp), `<mục>:<cấp>-<cách chia><nhóm>-<số bài>` (% cao nhất của bài luyện cố định; mục là `tv` trắc nghiệm, `lc` luyện câu, `vc` viết câu, `nc` nghe chép, `ln` luyện nói, `np` ngữ pháp), `nd:<id bài đọc>` (nghe đoạn văn), `cf:<id>` (từ dễ nhầm), `er:<id>` (tìm chỗ sai), `day:<yyyy-mm-dd>` (ngày có học, tính chuỗi ngày). Không đổi id của bài ngữ pháp, bài đọc và tình huống đã phát hành.
- Từ và cấp của từ theo `tools/data/nikl_vocab.tsv`, ngữ pháp theo `nikl_grammar.tsv` (danh mục 국제 통용 한국어 표준 교육과정, bản 17/11/2020). `tools/curated/grammar_map.txt` nối bài ngữ pháp với mục trong danh mục. Từ ngoài danh mục thêm vào `new_2026.txt`, nghĩa cần sửa ghi vào `gloss.txt`. Mục có "(bổ sung" trong `sentences.txt` là câu soạn riêng cho từ chưa có ví dụ dịch.
- Đổi số thứ tự hoặc từ của bài đã phát hành thì phải tăng `COURSE` trong `src/data/migrate.ts`, để app tính lại các bài đã xong từ những thẻ đã học.
- Đề thi thử: `src/data/exam.ts` giữ cấu trúc, mốc điểm (theo NIIED) và cách ra đề, có test; câu hỏi nằm trong `tools/curated/exam.txt` (định dạng ghi ở đầu file). Chỉ soạn câu mới, không chép đề đã thi. Hai chữ số đầu của id quyết định phần thi.
- Bài luyện cố định: `src/data/sets.ts` chia nhóm và chia bài (có test), `src/screens/SentenceSets.tsx` là khung chung (chọn cấp, chọn nhóm, danh sách bài, kết quả). Từ 70% là đạt (`PASS`). Đổi cách chia thì điểm đã lưu lệch bài, nên chỉ đổi khi thật cần.
- Từ dễ nhầm và câu sai hay mắc: `tools/curated/confuse.txt`, `mistakes.txt` (định dạng ghi ở đầu file, `npm run data` kiểm tra lỗi). id = cấp × 100 + số thứ tự, không đánh lại.
- Danh sách dài thì gom nhóm bằng `FoldGroups`/`FoldCard` (`src/ui/groups.tsx`, cách gom trong `src/data/folds.ts`), chọn cấp bằng `LevelChips` + `useLevel` (`src/ui/level.tsx`, nhớ cấp chung cho mọi mục). Ghép câu luôn dùng `WordTiles` (`src/ui/tiles.tsx`).
- Hướng dẫn sử dụng nằm trong `src/data/guide.ts` (có test đường dẫn); đổi tên mục hoặc nút thì sửa cả ở đó.
- Bản web dùng khi mất mạng: `src/data/offline.ts` và `swContent` trong `vite.config.ts`. Service worker chỉ cài xong khi file dữ liệu đã nằm trong máy.
- Nhóm loại từ và mức của màn Tra từ nằm trong `src/data/wordGroups.ts` (có test); nhãn loại từ mới trong dữ liệu phải thêm vào `POS_GROUPS`. Chủ đề và nhóm nhỏ nằm trong `src/data/topics.ts`; `npm run data` ghi nhóm của từng từ theo từ điển, từ chưa có phân loại thì xếp tay trong `tools/curated/topics.txt`. Đổi `data/content.db` thì khởi động lại `npm run dev`.
- `src/data/conjugate.ts` là nơi duy nhất chia động từ. Bài luyện ngắn (chia động từ, số đếm, ôn ngữ pháp) dùng chung khung `src/screens/Drill.tsx`; phần sinh câu hỏi nằm trong `src/data/` để test được.
- `src/screens/lessonSteps.ts` quyết định trình tự một bài học (thuần logic, có test); `Lesson.tsx` chỉ hiển thị. Chỉ câu ở phần tổng hợp (`final`) mới tính điểm và vào lịch ôn.
- Giao diện: mọi màu là biến trong `src/styles.css`, nền tối chỉ có một khối `[data-theme="dark"]`. Màu theo nghĩa: `--primary` chàm (chính, từ vựng), `--secondary` men ngọc (đúng, đã xong, bài đọc), `--tertiary` tím (ngữ pháp, Hán gốc), `--gold` (việc nên làm ngay, phần thưởng; mỗi màn tối đa một nút), đỏ chỉ dành cho lỗi. Chữ phải đạt tương phản 4,5:1 ở cả hai nền.
- Màn làm bài dùng `Page progress={{ at, of }}` (ẩn mọi thứ ngoài nút thoát và thanh tiến độ), `AnswerBar` cho phản hồi, `ResultHero` cho kết quả, `WordFace` cho từ trong ô 원고지, `Modal`/`Collapse` cho phần mở ra.
- Không dùng emoji ở bất cứ đâu, kể cả trong nội dung: chỉ dùng icon lucide, đặt trong ô `icon-circle` như trang chủ. Icon của tình huống giao tiếp và chủ đề từ vựng ghi bằng tên, khai báo trong `src/ui/icons.tsx` (có test).
- Phát âm: `speak`/`speakDialogue` (`src/data/tts.ts`) tự chọn kho âm thanh của app (`src/data/audio.ts`, file trong `public/audio/`) rồi mới tới giọng của máy. Màn nào chỉ dùng được khi nghe được thì hỏi `canSpeak(<câu>)` trước. Đổi hoặc thêm câu tiếng Hàn trong nội dung thì tạo lại âm thanh, nếu không câu đó chỉ còn giọng của máy. Gói `base`, `words` nằm trong APK; gói câu `s1`…`s6` app Android tải từ GitHub Pages. Không xoá các file `s*.bin` đã phát hành, vì app Android bản cũ tải chúng theo đúng tên.
- Chuyển động dùng `--t1/--t2/--t3` và phải tắt được: CSS theo `[data-motion="off"]`, mã JS hỏi `motionOn()` trước khi chờ hiệu ứng.
- Tên kho lưu trữ bắt đầu bằng `hoctienghan` vì GitHub Pages dùng chung origin với app tiếng Trung.
- Mã chỉ chạy trên Android nằm sau `isNative` (`src/data/platform.ts`) và nạp plugin Capacitor bằng `import()`.
- `vite.config.ts` nén `data/content.db` vào `public/data/` theo hash; không đưa thư mục này vào git.

## Phát hành
Tăng `version` trong `package.json` (versionCode Android tính từ đó), push `main` để cập nhật bản web, build APK trên máy có debug key cũ rồi tạo GitHub Release kèm `HocTiengHan-v<x.y>.apk`. Ký bằng khoá khác thì người dùng không cài đè được.
