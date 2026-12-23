/**
 * Chủ đề và nhóm nhỏ của từ trong giáo trình, dùng cho màn Tra từ.
 * `cats` là phân loại nghĩa của 한국어기초사전; `npm run data` dựa vào đó ghi `words.topic` (id nhóm nhỏ).
 * Từ mà từ điển không phân loại được xếp tay trong `tools/curated/topics.txt`.
 */
export interface SubTopic { id: string; label: string; cats: string[] }
/** `icon`: tên trong `src/ui/icons.tsx`. */
export interface Topic { id: string; label: string; icon: string; subs: SubTopic[] }

const sub = (id: string, label: string, top = '', names = ''): SubTopic =>
  ({ id, label, cats: names ? names.split('|').map((n) => (n.includes(' > ') ? n : `${top} > ${n}`)) : [] })

export const TOPICS: Topic[] = [
  { id: 'people', label: 'Con người', icon: 'UserRound', subs: [
    sub('family', 'Gia đình, họ hàng', '삶', '친족 관계'),
    sub('body', 'Cơ thể', '인간', '신체 부위|신체 내부 구성'),
    sub('look', 'Ngoại hình', '인간', '용모|신체 변화'),
    sub('kinds', 'Các kiểu người', '인간', '사람의 종류'),
    sub('character', 'Tính cách', '인간', '성격'),
    sub('ability', 'Năng lực', '인간', '능력'),
  ] },
  { id: 'mind', label: 'Cảm xúc, suy nghĩ', icon: 'Brain', subs: [
    sub('feeling', 'Cảm xúc', '인간', '감정'),
    sub('attitude', 'Thái độ', '인간', '태도'),
    sub('thinking', 'Suy nghĩ, nhận thức', '인간', '인지 행위'),
    sub('sense', 'Giác quan, âm thanh', '인간', '감각|소리'),
  ] },
  { id: 'daily', label: 'Sinh hoạt', icon: 'AlarmClock', subs: [
    sub('routine', 'Việc hằng ngày', '삶', '일상 행위'),
    sub('motion', 'Cử động, thao tác', '인간', '신체 행위|신체에 가하는 행위'),
    sub('living', 'Hoàn cảnh sống', '삶', '삶의 상태'),
    sub('life', 'Đời người, lễ gia đình', '삶', '삶의 행위|가족 행사'),
  ] },
  { id: 'health', label: 'Sức khoẻ', icon: 'HeartPulse', subs: [
    sub('illness', 'Bệnh và triệu chứng', '삶', '병과 증상'),
    sub('condition', 'Thể trạng', '인간', '생리 현상|체력 상태'),
    sub('treatment', 'Chữa bệnh, thuốc', '삶', '치료 행위|치료 시설|약품류'),
  ] },
  { id: 'food', label: 'Ăn uống', icon: 'Utensils', subs: [
    sub('dish', 'Món ăn', '식생활', '음식|영양'),
    sub('drink', 'Đồ uống', '식생활', '음료'),
    sub('ingredient', 'Nguyên liệu, rau củ', '식생활', '식재료|채소|곡류'),
    sub('fruit', 'Trái cây', '식생활', '과일'),
    sub('taste', 'Mùi vị', '식생활', '맛'),
    sub('cooking', 'Nấu và ăn', '식생활', '식사 및 조리 행위'),
    sub('utensil', 'Dụng cụ bếp', '식생활', '조리 도구|식사 도구'),
    sub('eatery', 'Quán ăn', '식생활', '식생활 관련 장소'),
  ] },
  { id: 'clothes', label: 'Trang phục', icon: 'Shirt', subs: [
    sub('garment', 'Quần áo', '의생활', '옷 종류|옷의 부분|옷감'),
    sub('accessory', 'Giày, mũ, trang sức', '의생활', '모자, 신발, 장신구'),
    sub('wearing', 'Cách ăn mặc', '의생활', '의복 착용 상태|의복 착용 행위'),
    sub('beauty', 'Làm đẹp', '의생활', '미용 행위|의생활 관련 장소'),
  ] },
  { id: 'home', label: 'Nhà cửa', icon: 'House', subs: [
    sub('room', 'Các phần trong nhà', '주생활', '주택 구성'),
    sub('item', 'Đồ dùng', '주생활', '생활 용품'),
    sub('chore', 'Việc nhà', '주생활', '가사 행위'),
    sub('housing', 'Nhà ở, toà nhà', '주생활', '건물 종류|주거 상태|주거 지역|주거 행위|주거 형태'),
  ] },
  { id: 'travel', label: 'Đi lại, địa điểm', icon: 'Bus', subs: [
    sub('vehicle', 'Phương tiện', '사회 생활', '교통 수단'),
    sub('station', 'Đường sá, bến ga', '사회 생활', '교통 이용 장소'),
    sub('moving', 'Đi lại', '사회 생활', '교통 이용 행위'),
    sub('region', 'Vùng, quốc gia', '개념', '지역'),
    sub('position', 'Vị trí, phương hướng', '개념', '위치 및 방향'),
  ] },
  { id: 'talk', label: 'Nói năng, liên lạc', icon: 'MessagesSquare', subs: [
    sub('speech', 'Lời chào, lời nói', '사회 생활', '말'),
    sub('speaking', 'Hành động nói', '사회 생활', '언어 행위'),
    sub('contact', 'Điện thoại, thư từ', '사회 생활', '소통 수단|통신 행위'),
    sub('media', 'Báo đài, truyền thông', '사회 생활', '매체'),
    sub('tech', 'Máy tính, công nghệ', '과학', '과학 및 기술'),
  ] },
  { id: 'society', label: 'Xã hội', icon: 'Handshake', subs: [
    sub('relation', 'Quan hệ giữa người với người', '사회 생활', '인간관계'),
    sub('activity', 'Hoạt động xã hội', '사회 생활', '사회 활동'),
    sub('situation', 'Tình trạng xã hội', '사회 생활', '사회 생활 상태'),
    sub('event', 'Sự kiện', '사회 생활', '사회 행사'),
  ] },
  { id: 'work', label: 'Công việc', icon: 'BriefcaseBusiness', subs: [
    sub('job', 'Nghề nghiệp', '사회 생활', '직업'),
    sub('rank', 'Chức vụ, nơi làm', '사회 생활', '직위|직장'),
    sub('office', 'Công sở', '사회 생활', '직장 생활'),
  ] },
  { id: 'money', label: 'Tiền bạc, mua bán', icon: 'Wallet', subs: [
    sub('deal', 'Mua bán, giao dịch', '경제 생활', '경제 행위'),
    sub('payment', 'Tiền, giá cả', '경제 생활', '경제 수단'),
    sub('economy', 'Tình hình kinh tế', '경제 생활', '경제 상태'),
    sub('shop', 'Cửa hàng, ngân hàng', '경제 생활', '경제 행위 장소'),
    sub('business', 'Doanh nghiệp, sản phẩm', '경제 생활', '경제 행위 주체|경제 산물'),
  ] },
  { id: 'study', label: 'Học tập', icon: 'GraduationCap', subs: [
    sub('learning', 'Dạy và học', '교육', '교수 학습 행위|학문 행위'),
    sub('school', 'Trường lớp', '교육', '교육 기관|학교 시설|학교 생활'),
    sub('student', 'Thầy và trò', '교육', '교수 학습 주체'),
    sub('supply', 'Sách vở, đồ dùng học tập', '교육', '학습 관련 사물'),
    sub('subject', 'Môn học, ngành học', '교육', '전공과 교과목'),
    sub('academic', 'Thuật ngữ học thuật', '교육', '학문 용어'),
  ] },
  { id: 'culture', label: 'Giải trí, văn hoá', icon: 'Clapperboard', subs: [
    sub('leisure', 'Sở thích, vui chơi', '삶', '여가 활동'),
    sub('venue', 'Chỗ chơi, đồ chơi', '삶', '여가 도구|여가 시설|문화 > 문화 생활 장소'),
    sub('sport', 'Thể thao', '스포츠', '스포츠 전반'),
    sub('music', 'Nhạc, phim, sân khấu', '문화', '대중 문화|음악'),
    sub('art', 'Văn học, nghệ thuật', '문화', '문학|미술|예술|문화 활동|문화 활동 주체'),
    sub('tradition', 'Văn hoá truyền thống', '문화', '전통 문화'),
    sub('religion', 'Tôn giáo', '종교', '신앙 대상|종교 유형|종교 행위|종교 활동 도구|종교 활동 장소|종교어|종교인'),
  ] },
  { id: 'nature', label: 'Thiên nhiên', icon: 'CloudSun', subs: [
    sub('weather', 'Thời tiết', '자연', '기상 및 기후'),
    sub('land', 'Địa hình, bầu trời', '자연', '지형|지표면 사물|천체'),
    sub('resource', 'Tài nguyên, thiên tai', '자연', '자원|재해'),
  ] },
  { id: 'living_things', label: 'Động vật, cây cối', icon: 'PawPrint', subs: [
    sub('animal', 'Động vật', '동식물', '동물류|곤충류|동물 소리|동물의 부분'),
    sub('plant', 'Cây cối', '동식물', '식물류|식물의 부분'),
    sub('growth', 'Sinh trưởng, chăm nuôi', '동식물', '동식물 행위'),
  ] },
  { id: 'state', label: 'Chính trị, pháp luật', icon: 'Scale', subs: [
    sub('government', 'Nhà nước, cơ quan', '정치와 행정', '정치 및 행정 주체|공공 기관'),
    sub('policy', 'Chính sách, hành chính', '정치와 행정', '정치 및 행정 행위'),
    sub('law', 'Pháp luật, tội phạm', '정치와 행정', '사법 및 치안 행위'),
    sub('force', 'Cảnh sát, quân đội', '정치와 행정', '사법 및 치안 주체|무기'),
    sub('security', 'Tình hình chính trị', '정치와 행정', '정치 및 치안 상태'),
  ] },
  { id: 'number', label: 'Thời gian, số lượng', icon: 'CalendarDays', subs: [
    sub('time', 'Thời gian', '개념', '시간'),
    sub('count', 'Con số', '개념', '수'),
    sub('unit', 'Đơn vị đếm', '개념', '세는 말'),
    sub('amount', 'Nhiều ít', '개념', '양'),
    sub('order', 'Thứ tự', '개념', '순서'),
    sub('frequency', 'Tần suất, tốc độ', '개념', '빈도|속도'),
  ] },
  { id: 'describe', label: 'Miêu tả', icon: 'Shapes', subs: [
    sub('shape', 'Hình dáng, trạng thái', '개념', '모양'),
    sub('quality', 'Tính chất', '개념', '성질'),
    sub('degree', 'Mức độ', '개념', '정도'),
    sub('color', 'Màu sắc, ánh sáng, nhiệt độ', '개념', '색깔|밝기|온도'),
    sub('change', 'Đồ vật thay đổi'),
    sub('abstract', 'Sự việc, khái niệm chung'),
  ] },
  { id: 'function', label: 'Từ để hỏi, từ nối', icon: 'Link', subs: [
    sub('pointer', 'Tôi, bạn, này, kia', '개념', '인칭|지시'),
    sub('question', 'Từ để hỏi', '개념', '의문'),
    sub('connector', 'Từ nối', '개념', '접속'),
  ] },
]

const SUBS = new Map(TOPICS.flatMap((t) => t.subs.map((s) => [s.id, { topic: t, sub: s }] as const)))
export const subTopic = (id: string) => SUBS.get(id)
export const topicById = (id: string) => TOPICS.find((t) => t.id === id)

const BY_CAT = new Map(TOPICS.flatMap((t) => t.subs.flatMap((s) => s.cats.map((c) => [c, s.id] as const))))
/** Phân loại nghĩa của từ điển → id nhóm nhỏ. */
export const topicOfCat = (cat: string) => BY_CAT.get(cat) ?? ''
