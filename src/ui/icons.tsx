import {
  AlarmClock, BedDouble, Beer, Bike, Brain, BriefcaseBusiness, Brush, Building2, Bus, CalendarClock, CalendarDays, Camera, CarTaxiFront, CircleHelp, Clapperboard,
  CloudSun, Coffee, Factory, Fuel, Gem, GraduationCap, Hand, Handshake, HardHat, Heart, HeartHandshake, HeartPulse, House, IdCard, KeyRound, Landmark, Link, MapPinned,
  MessageCircleCheck, MessagesSquare, MicVocal, Music, Package, Palette, PartyPopper, PawPrint, Pill, Plane, PlaneTakeoff, Presentation, Scale, School, Scissors,
  Shapes, Shirt, ShoppingBasket, Siren, Smartphone, Smile, SmilePlus, Soup, Stamp, Stethoscope, Store, Thermometer, ThumbsUp, Ticket, TrainFront, TramFront, Undo2,
  UserRound, UsersRound, Utensils, Wallet, Wifi, Wrench,
} from 'lucide-preact'

/** Icon của tình huống giao tiếp (`phrases.txt`) và chủ đề từ vựng (`topics.ts`), ghi trong dữ liệu bằng tên. */
export const ICONS = {
  AlarmClock, BedDouble, Beer, Bike, Brain, BriefcaseBusiness, Brush, Building2, Bus, CalendarClock, CalendarDays, Camera, CarTaxiFront, CircleHelp, Clapperboard,
  CloudSun, Coffee, Factory, Fuel, Gem, GraduationCap, Hand, Handshake, HardHat, Heart, HeartHandshake, HeartPulse, House, IdCard, KeyRound, Landmark, Link, MapPinned,
  MessageCircleCheck, MessagesSquare, MicVocal, Music, Package, Palette, PartyPopper, PawPrint, Pill, Plane, PlaneTakeoff, Presentation, Scale, School, Scissors,
  Shapes, Shirt, ShoppingBasket, Siren, Smartphone, Smile, SmilePlus, Soup, Stamp, Stethoscope, Store, Thermometer, ThumbsUp, Ticket, TrainFront, TramFront, Undo2,
  UserRound, UsersRound, Utensils, Wallet, Wifi, Wrench,
}

/** Icon trong ô màu, cùng kiểu với các ô ở trang chủ. */
export function IconTile({ name, tone = '' }: { name: string; tone?: '' | 'secondary' | 'tertiary' }) {
  const Icon = ICONS[name as keyof typeof ICONS]
  return Icon ? <span class={`icon-circle ${tone}`} aria-hidden="true"><Icon size={20} /></span> : null
}
