/** Khoá tra âm thanh của một câu: bỏ khác biệt không ảnh hưởng tới cách đọc. */
export const audioKey = (text: string) => text.normalize('NFC').replace(/[“”‘’"']/g, '').replace(/\s+/g, ' ').trim()
