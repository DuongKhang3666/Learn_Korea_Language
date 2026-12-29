import type { ComponentChildren } from 'preact'
import {
  AudioLines, Binary, BookOpenText, Bookmark, ChartLine, ChevronRight, CircleHelp, Drama, Ear, FileText, GraduationCap, Headphones, Keyboard, Landmark, Languages, Library, ListChecks,
  MessagesSquare, Mic, NotebookPen, PenLine, Repeat2, SearchCheck, Settings as SettingsIcon, Shuffle, Speech, SquarePen, TriangleAlert, Trophy, UserRound,
} from 'lucide-preact'
import { FoldCard, useFolds } from '../ui/groups'
import { nav } from '../ui/router'

interface Entry { icon: ComponentChildren; title: string; note: string; to: string }

export const HUB: { id: string; title: string; icon: ComponentChildren; tone: string; items: Entry[] }[] = [
  {
    id: 'listen', title: 'Nghe và nói', icon: <Headphones size={20} />, tone: 'secondary', items: [
      { icon: <Ear size={20} />, title: 'Nghe đoạn văn', note: 'Nghe cả bài khi chưa thấy chữ rồi trả lời', to: '/listen' },
      { icon: <Keyboard size={20} />, title: 'Nghe chép', note: 'Nghe câu rồi ghép hoặc gõ lại', to: '/dictation' },
      { icon: <Speech size={20} />, title: 'Luyện nói', note: 'Đọc to, máy chấm từng âm tiết', to: '/speaking' },
      { icon: <MessagesSquare size={20} />, title: 'Giao tiếp', note: 'Mẫu câu ở quán ăn, bệnh viện, phỏng vấn…', to: '/phrases' },
      { icon: <Drama size={20} />, title: 'Đóng vai hội thoại', note: 'App nói một vai, bạn nói vai còn lại', to: '/roleplays' },
    ],
  },
  {
    id: 'words', title: 'Từ và chữ', icon: <Library size={20} />, tone: '', items: [
      { icon: <ListChecks size={20} />, title: 'Trắc nghiệm từ vựng', note: 'Mọi từ của từng cấp, chia bài theo chủ đề', to: '/quiz' },
      { icon: <AudioLines size={20} />, title: 'Từ dễ nhầm', note: 'Phân biệt các từ nghĩa gần giống nhau', to: '/confuse' },
      { icon: <Landmark size={20} />, title: 'Chữ Hán gốc', note: 'Một chữ Hán, cả chùm từ tiếng Hàn', to: '/hanja' },
      { icon: <Languages size={20} />, title: 'Bảng chữ Hangul', note: 'Ghép chữ, patchim, biến âm', to: '/hangul' },
      { icon: <PenLine size={20} />, title: 'Luyện viết chữ', note: 'Thứ tự nét và tự viết theo', to: '/writing/' },
    ],
  },
  {
    id: 'grammar', title: 'Ngữ pháp', icon: <BookOpenText size={20} />, tone: 'tertiary', items: [
      { icon: <BookOpenText size={20} />, title: 'Sổ tay ngữ pháp', note: 'Tra mọi mẫu câu, ôn mẫu đã học', to: '/grammar' },
      { icon: <SquarePen size={20} />, title: 'Bài tập ngữ pháp', note: 'Chọn mẫu, xếp câu theo từng chặng', to: '/grammar-practice' },
      { icon: <SearchCheck size={20} />, title: 'Tìm chỗ sai', note: 'Các lỗi người Việt hay mắc', to: '/mistakes' },
      { icon: <Repeat2 size={20} />, title: 'Chia động từ', note: 'Đuôi câu và động từ bất quy tắc', to: '/conjugation' },
      { icon: <Binary size={20} />, title: 'Số đếm', note: 'Giờ, ngày, tiền, số điện thoại', to: '/numbers' },
    ],
  },
  {
    id: 'read', title: 'Đọc và viết', icon: <FileText size={20} />, tone: '', items: [
      { icon: <FileText size={20} />, title: 'Bài đọc', note: 'Hội thoại, đoạn văn kèm câu hỏi', to: '/readings' },
      { icon: <Shuffle size={20} />, title: 'Luyện câu', note: 'Sắp xếp, điền từ, nghe hiểu', to: '/sentences' },
      { icon: <NotebookPen size={20} />, title: 'Viết câu', note: 'Dịch Việt sang Hàn, có chấm điểm', to: '/sentencewriting' },
    ],
  },
  {
    id: 'exam', title: 'Kiểm tra', icon: <Trophy size={20} />, tone: 'gold', items: [
      { icon: <Trophy size={20} />, title: 'Thi thử TOPIK', note: 'Đề giấy, đề máy theo cấu trúc mới', to: '/topik' },
      { icon: <Mic size={20} />, title: 'Thi thử TOPIK Nói', note: '6 câu, có giờ chuẩn bị và ghi âm', to: '/topik/speaking' },
      { icon: <GraduationCap size={20} />, title: 'Kiểm tra theo cấp', note: 'Bám sát từ vựng của từng cấp trong app', to: '/exam' },
    ],
  },
  {
    id: 'mine', title: 'Của tôi', icon: <UserRound size={20} />, tone: '', items: [
      { icon: <Bookmark size={20} />, title: 'Từ của tôi', note: 'Từ tự thêm và câu đã lưu', to: '/mywords' },
      { icon: <TriangleAlert size={20} />, title: 'Từ hay quên', note: 'Ôn riêng hoặc tạm ẩn', to: '/leeches' },
      { icon: <ChartLine size={20} />, title: 'Thống kê', note: 'Chuỗi ngày, huy hiệu, dự báo ôn tập', to: '/stats' },
      { icon: <SettingsIcon size={20} />, title: 'Cài đặt', note: 'Giọng đọc, sao lưu, giao diện', to: '/settings' },
      { icon: <CircleHelp size={20} />, title: 'Hướng dẫn sử dụng', note: 'Cách học mỗi ngày, bàn phím, sao lưu', to: '/guide' },
    ],
  },
]

/** Tab "Luyện tập": mọi công cụ, xếp theo kỹ năng. App nhớ các nhóm đang mở. */
export function Hub() {
  const folds = useFolds('hub', () => ['listen', 'words'], true)
  return (
    <main class="page-body tab-page">
      <h1 class="headline">Luyện tập</h1>
      {HUB.map((g) => (
        <FoldCard key={g.id} title={g.title} sub={folds.has(g.id) ? undefined : g.items.map((e) => e.title).join(', ')} mark={<span class={`icon-circle ${g.tone}`}>{g.icon}</span>} on={folds.has(g.id)} onToggle={() => folds.toggle(g.id)}>
          {() => g.items.map((e) => (
            <button type="button" class="list-row" key={e.to} onClick={() => nav.go(e.to)}>
              <span class={`accent-${g.tone || 'primary'} row-icon`}>{e.icon}</span>
              <span class="grow">
                <span class="title-m block">{e.title}</span>
                <span class="small muted block">{e.note}</span>
              </span>
              <ChevronRight size={20} class="muted" />
            </button>
          ))}
        </FoldCard>
      ))}
    </main>
  )
}
