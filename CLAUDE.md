# Học Tiếng Hàn

App học tiếng Hàn cho người Việt. Một mã nguồn web (Vite, Preact + Signals, TypeScript, sql.js) chạy ở hai nơi: PWA trên GitHub Pages (iPhone) và APK Android qua Capacitor. Giao diện, chú thích mã và tài liệu đều bằng tiếng Việt.

## Lệnh
- `npm run dev`, `npm test`, `npm run build` (gồm cả kiểm tra kiểu)
- `npm run data`: tạo lại `data/content.db` từ `tools/.cache/` (không có trong git, xem README) và `tools/curated/`
- `CANDIDATES=<n> npm run data`: chọn câu từ điển nên dịch tiếp; dịch xong gộp bằng `node tools/merge-dict-vi.mjs <file Hàn> <file Việt…>`
- `npm run icons`: vẽ lại icon web và Android từ dữ liệu nét viết
- APK: `npm run build && npx cap sync android && cd android && ./gradlew assembleRelease`, với JAVA_HOME trỏ tới JDK 21

## Quy ước
- `src/data/hangul.ts` là nơi duy nhất xử lý âm tiết: tách/ghép jamo, quy tắc đọc, phiên âm. Script trong `tools/` cũng dùng file này. Sửa quy tắc đọc thì chạy test rồi `npm run data`, vì cách đọc được lưu sẵn trong CSDL.
- Khoá tiến độ: `w:<từ>`, `c:<id>` cho thẻ ôn; cờ `g:<id>`, `r:<id>`, `p:<id>` (tình huống giao tiếp), `wr:<chữ>`, `exam:<cấp>`, `hangul_done`. Không đổi id của bài ngữ pháp, bài đọc và tình huống đã phát hành.
- `src/screens/lessonSteps.ts` quyết định trình tự một bài học (thuần logic, có test); `Lesson.tsx` chỉ hiển thị. Chỉ câu ở phần tổng hợp (`final`) mới tính điểm và vào lịch ôn.
- Tên kho lưu trữ bắt đầu bằng `hoctienghan` vì GitHub Pages dùng chung origin với app tiếng Trung.
- Mã chỉ chạy trên Android nằm sau `isNative` (`src/data/platform.ts`) và nạp plugin Capacitor bằng `import()`.
- `vite.config.ts` nén `data/content.db` vào `public/data/` theo hash; không đưa thư mục này vào git.

## Phát hành
Tăng `version` trong `package.json` (versionCode Android tính từ đó), push `main` để cập nhật bản web, build APK trên máy có debug key cũ rồi tạo GitHub Release kèm `HocTiengHan-v<x.y>.apk`. Ký bằng khoá khác thì người dùng không cài đè được.
