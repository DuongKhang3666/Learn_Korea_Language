/** Đọc số bằng chữ Hàn. Máy nhận giọng nói hay trả về "3시", "20분" thay cho 세 시, 이십 분. */

const SINO = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
const UNITS = ['', '십', '백', '천']

/** Số Hán Hàn (0 đến 99.999.999). */
export function sino(n: number): string {
  if (n === 0) return '영'
  const group = (x: number) => [...String(x)].map((d, i, a) => {
    const unit = UNITS[a.length - 1 - i]
    return d === '0' ? '' : d === '1' && unit ? unit : SINO[Number(d)] + unit
  }).join('')
  const man = Math.floor(n / 10000)
  const rest = n % 10000
  return (man ? (man === 1 ? '만' : group(man) + '만') : '') + (rest ? group(rest) : '')
}

const ONES = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']
const TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔']

/** Số thuần Hàn dạng đứng trước đơn vị đếm (한, 두, 스무…), chỉ có từ 1 đến 99. */
export function native(n: number): string {
  if (n < 1 || n > 99) return sino(n)
  return n === 20 ? '스무' : TENS[Math.floor(n / 10)] + ONES[n % 10]
}

/** Đơn vị đếm đi với số thuần Hàn. */
const COUNTED = /^\s*(시|살|명|개(?!월)|마리|권|장|대|잔|병|번(?!째|\s*출구)|달|사람|송이|켤레)/

/** Thay chữ số bằng chữ Hàn, chọn hệ số theo từ đứng sau (3시 → 세시, 3분 → 삼분). */
export function spellNumbers(s: string): string {
  return s.replace(/\d[\d,]*/g, (m, at: number) => {
    const n = Number(m.replace(/,/g, ''))
    if (n > 99_999_999) return m
    return COUNTED.test(s.slice(at + m.length)) ? native(n) : sino(n)
  })
}
