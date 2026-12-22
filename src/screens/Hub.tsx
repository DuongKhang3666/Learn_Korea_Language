import type { ComponentChildren } from 'preact'
import {
  Bookmark, ChartLine, ChevronRight, FileText, Languages, ListChecks, MessagesSquare, NotebookPen, PenLine, Settings as SettingsIcon,
  Shuffle, Speech, TriangleAlert, Trophy,
} from 'lucide-preact'
import { nav } from '../ui/router'

interface Entry { icon: ComponentChildren; title: string; note: string; to: string }

const GROUPS: { title: string; tone: string; items: Entry[] }[] = [
  {
    title: 'Nghe và nói', tone: 'secondary', items: [
      { icon: <MessagesSquare size={20} />, title: 'Giao tiếp', note: '30 tình huống: quán ăn, bệnh viện, phỏng vấn…', to: '/phrases' },
      { icon: <Speech size={20} />, title: 'Luyện nói', note: 'Đọc to, máy chấm từng âm tiết', to: '/speaking' },
    ],
  },
  {
    title: 'Đọc và viết', tone: '', items: [
      { icon: <FileText size={20} />, title: 'Bài đọc', note: 'Hội thoại, đoạn văn kèm câu hỏi', to: '/readings' },
      { icon: <Shuffle size={20} />, title: 'Luyện câu', note: 'Sắp xếp, điền từ, nghe hiểu', to: '/sentences' },
      { icon: <NotebookPen size={20} />, title: 'Viết câu', note: 'Dịch Việt → Hàn, có chấm điểm', to: '/sentencewriting' },
      { icon: <PenLine size={20} />, title: 'Luyện viết chữ', note: 'Thứ tự nét và tự viết theo', to: '/writing/' },
      { icon: <Languages size={20} />, title: 'Bảng chữ Hangul', note: 'Ghép chữ, patchim, biến âm', to: '/hangul' },
    ],
  },
  {
    title: 'Kiểm tra', tone: 'tertiary', items: [
      { icon: <ListChecks size={20} />, title: 'Trắc nghiệm', note: 'Ôn nhanh các từ đã học', to: '/quiz' },
      { icon: <Trophy size={20} />, title: 'Thi thử TOPIK', note: 'Nghe, đọc, viết có tính giờ', to: '/exam' },
    ],
  },
  {
    title: 'Của tôi', tone: '', items: [
      { icon: <Bookmark size={20} />, title: 'Từ của tôi', note: 'Từ bạn tự thêm khi gặp ngoài đời', to: '/mywords' },
      { icon: <TriangleAlert size={20} />, title: 'Từ hay quên', note: 'Ôn riêng hoặc tạm ẩn', to: '/leeches' },
      { icon: <ChartLine size={20} />, title: 'Thống kê', note: 'Chuỗi ngày, huy hiệu, dự báo ôn tập', to: '/stats' },
      { icon: <SettingsIcon size={20} />, title: 'Cài đặt', note: 'Giọng đọc, sao lưu, giao diện', to: '/settings' },
    ],
  },
]

/** Tab "Luyện tập": mọi công cụ, xếp theo kỹ năng. */
export function Hub() {
  return (
    <main class="page-body tab-page">
      <h1 class="headline">Luyện tập</h1>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <h2 class="section-title">{g.title}</h2>
          <div class="card hub">
            {g.items.map((e) => (
              <button type="button" class="list-row" key={e.to} onClick={() => nav.go(e.to)}>
                <span class={`icon-circle ${g.tone}`}>{e.icon}</span>
                <span class="grow">
                  <span class="title-m block">{e.title}</span>
                  <span class="small muted block">{e.note}</span>
                </span>
                <ChevronRight size={20} class="muted" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
