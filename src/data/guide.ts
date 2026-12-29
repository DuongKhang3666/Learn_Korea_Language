/** Nội dung trang Hướng dẫn sử dụng. Thuần dữ liệu, có test kiểm tra đường dẫn. */

export interface GuideBlock {
  p?: string
  steps?: string[]
  /** [tên, giải thích] */
  list?: [string, string][]
  /** Nút mở màn hình. */
  go?: [label: string, path: string][]
  /** Chỉ hiện ở bản web (iPhone, máy tính) hoặc bản Android. */
  only?: 'web' | 'android'
}
export interface GuideSection { id: string; icon: string; title: string; sub: string; blocks: GuideBlock[] }

export const GUIDE: GuideSection[] = [
  {
    id: 'start', icon: 'map', title: 'Bắt đầu học', sub: 'Mỗi ngày làm gì, theo thứ tự nào', blocks: [
      { p: 'Mở Trang chủ rồi bấm nút vàng. Nút đó luôn dẫn tới việc nên làm trước nhất hôm nay, làm lần lượt tới khi hết là đủ một ngày học.' },
      { steps: ['Học bảng chữ Hangul trong vài buổi đầu.', 'Mỗi ngày ôn các từ đến hạn trước.', 'Học bài mới trên Lộ trình: từ vựng, xen kẽ ngữ pháp và bài đọc.', 'Còn thời gian thì vào Luyện tập, chọn kỹ năng đang yếu.'] },
      { p: 'Đã học tiếng Hàn từ trước? Làm bài kiểm tra trình độ để bắt đầu đúng cấp.' },
      { go: [['Bảng chữ Hangul', '/hangul'], ['Kiểm tra trình độ', '/placement']] },
    ],
  },
  {
    id: 'review', icon: 'layers', title: 'Ôn tập', sub: 'Vì sao app hỏi lại, bấm nút nào', blocks: [
      { p: 'App tính lúc bạn sắp quên một từ và hỏi lại đúng lúc đó. Từ nhớ tốt sẽ hỏi thưa dần, từ hay quên hỏi dày hơn.' },
      { list: [['Quên', 'không nhớ ra, sẽ gặp lại sau ít phút'], ['Khó', 'nhớ ra nhưng mất nhiều công'], ['Được', 'nhớ đúng, đây là nút dùng nhiều nhất'], ['Dễ', 'nhớ ngay, lâu nữa mới cần gặp lại']] },
      { p: 'Nếu số từ ôn dồn lại quá nhiều, giảm số từ mới mỗi ngày trong Cài đặt.' },
      { go: [['Mở Ôn tập', '/review'], ['Từ hay quên', '/leeches']] },
    ],
  },
  {
    id: 'practice', icon: 'dumbbell', title: 'Các bài luyện', sub: 'Bài cố định, điểm và dấu đạt', blocks: [
      { p: 'Từ vựng, câu và ngữ pháp của từng cấp được chia sẵn thành các bài khoảng 10 câu, xếp theo chủ đề, chặng hoặc loại từ. Từ 70% là đạt, app nhớ điểm cao nhất của từng bài.' },
      { list: [
        ['Trắc nghiệm từ vựng', 'nhìn, nghe rồi chọn nghĩa hoặc chọn từ'],
        ['Luyện câu', 'xếp câu, điền từ, đọc hiểu, nghe hiểu'],
        ['Nghe chép', 'nghe rồi ghép hoặc gõ lại cả câu'],
        ['Nghe đoạn văn', 'nghe cả bài khi chưa thấy chữ rồi trả lời'],
        ['Từ dễ nhầm', 'phân biệt các từ nghĩa gần giống nhau'],
        ['Tìm chỗ sai', 'chạm vào lỗi người Việt hay mắc'],
      ] },
      { p: 'Ở bài ghép câu, chạm vào từng ô để đưa lên theo thứ tự, hoặc giữ rồi kéo ô tới chỗ muốn chèn.' },
      { go: [['Mở Luyện tập', '/practice']] },
    ],
  },
  {
    id: 'typing', icon: 'keyboard', title: 'Gõ tiếng Hàn', sub: 'Thêm bàn phím Hangul vào máy', blocks: [
      { list: [
        ['iPhone', 'Cài đặt, Cài đặt chung, Bàn phím, Bàn phím, Thêm bàn phím mới, Tiếng Hàn'],
        ['Android', 'Cài đặt của Gboard, Ngôn ngữ, Thêm bàn phím, Tiếng Hàn'],
        ['Windows', 'Cài đặt, Thời gian và ngôn ngữ, Ngôn ngữ, Thêm ngôn ngữ, Tiếng Hàn; phím Alt phải đổi qua lại'],
      ] },
      { p: 'Chưa quen gõ thì chọn cách ghép ô ở Nghe chép và Viết câu, không cần bàn phím.' },
    ],
  },
  {
    id: 'dict', icon: 'search', title: 'Tra từ', sub: 'Tìm được cả từ đã chia', blocks: [
      { p: 'Gõ tiếng Hàn, tiếng Việt, âm Hán Việt, phiên âm La-tinh hoặc chỉ phụ âm đầu đều tìm được. Từ đã chia như 먹었어요 thì app tự tìm về 먹다.' },
      { p: 'Chưa gõ gì thì duyệt theo mức TOPIK, chủ đề, loại từ, hoặc lọc riêng từ đã học và chưa học.' },
      { go: [['Mở Tra từ', '/dict'], ['Chữ Hán gốc', '/hanja']] },
    ],
  },
  {
    id: 'sound', icon: 'volume', title: 'Âm thanh và học khi không có mạng', sub: 'Tải sẵn để nghe ở mọi nơi', blocks: [
      { p: 'Mở app một lần khi có mạng là lần sau mở được khi không có mạng. Âm thanh của cấp đang học tự tải thêm, các cấp khác tải trong Cài đặt.', only: 'web' },
      { p: 'Âm thanh của từ vựng nằm sẵn trong app. Âm thanh của câu ở cấp đang học tự tải khi có mạng, các cấp khác tải trong Cài đặt.', only: 'android' },
      { p: 'Từ ngoài giáo trình và câu bạn tự gõ đọc bằng giọng tiếng Hàn của máy, nếu máy có cài.' },
      { go: [['Mở Cài đặt', '/settings']] },
    ],
  },
  {
    id: 'install', icon: 'phone', title: 'Cài lên màn hình chính', sub: 'Mở toàn màn hình như một app', blocks: [
      { only: 'web', list: [['iPhone', 'mở trang bằng Safari, bấm Chia sẻ, chọn Thêm vào MH chính'], ['Android', 'mở menu của Chrome, chọn Cài đặt ứng dụng, hoặc tải file APK ở trang GitHub của app'], ['Máy tính', 'bấm biểu tượng cài đặt ở cuối thanh địa chỉ của Chrome hoặc Edge']] },
      { only: 'android', p: 'Bạn đang dùng bản cài sẵn cho Android. Khi có bản mới, tải file APK mới rồi cài đè, tiến độ vẫn giữ nguyên.' },
    ],
  },
  {
    id: 'backup', icon: 'save', title: 'Sao lưu và chuyển máy', sub: 'Giữ tiến độ khi đổi điện thoại', blocks: [
      { p: 'Tiến độ chỉ nằm trong máy bạn. Xoá app hoặc xoá dữ liệu trình duyệt là mất, nên hãy sao lưu mỗi tuần.' },
      { steps: ['Vào Cài đặt, mở phần Dữ liệu, bấm Sao lưu rồi lưu file vào Drive hoặc gửi cho chính mình.', 'Ở máy mới, vào cùng chỗ đó, bấm Khôi phục và chọn file vừa lưu.'] },
      { p: 'File dùng chung cho iPhone, Android và máy tính.' },
    ],
  },
]
