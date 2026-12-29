// @ts-expect-error: mã app không nạp kiểu của node, chỉ test này cần đọc file
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { audioKey } from './audioKey'
import { buildIndex, hash, parseIndex, pieces } from './audioIndex'

const files = Object.keys(import.meta.glob('../../public/audio/*.bin')).map((f) => f.split('/').pop())

describe('kho âm thanh', () => {
  it('khoá bỏ qua dấu nháy, khoảng trắng thừa và kiểu gõ tách jamo', () => {
    expect(audioKey(' “안녕”  하세요? ')).toBe('안녕 하세요?')
    expect(audioKey('한국'.normalize('NFD'))).toBe('한국')
  })

  it('ghi rồi đọc lại mục lục', () => {
    const parts = [{ name: 'base-000.bin', bytes: 300, pack: 'base' }, { name: 's1-000.bin', bytes: 90_000, pack: 's1' }]
    const clips = [{ key: '물', part: 0, at: 0, size: 100 }, { key: '학교', part: 0, at: 100, size: 200 }, { key: '안녕하세요?', part: 1, at: 0, size: 90_000 }]
    const idx = parseIndex(buildIndex(parts, clips).buffer as ArrayBuffer)
    expect(idx.parts).toEqual(parts)
    for (const { key, ...c } of clips) expect(idx.find(key)).toEqual(c)
    expect(idx.find('불')).toBeNull()
  })

  it('hai câu trùng mã băm thì báo lỗi, không ghi đè', () => {
    const c = { key: '물', part: 0, at: 0, size: 1 }
    expect(() => buildIndex([], [c, c])).toThrow(/Trùng/)
    expect(hash('물')).not.toBe(hash('불'))
  })

  it('ghép cụm số đếm từ các mảnh, thiếu một mảnh thì thôi', () => {
    const has = (t: string) => ['사과', '세 개', '세 시', '이십 분', '만', '이천오백 원'].includes(t)
    expect(pieces('사과 세 개', has)).toEqual(['사과', '세 개'])
    expect(pieces('세 시 이십 분', has)).toEqual(['세 시', '이십 분'])
    expect(pieces('만 이천오백 원', has)).toEqual(['만', '이천오백 원'])
    expect(pieces('사과 네 개', has)).toBeNull()
  })

  it('mục lục thật khớp với các file trong public/audio', () => {
    const idx = parseIndex(new Uint8Array(readFileSync('public/audio/index.bin')).buffer)
    // Lệch thì chạy lại: node tools/audio/pack.mjs
    expect(idx.parts.filter((p) => !files.includes(p.name))).toEqual([])
    // File thừa chỉ được là phần câu của bản đã phát hành (app Android cũ còn tải), xem pack.mjs.
    const used = new Set(['index.bin', ...idx.parts.map((p) => p.name)])
    expect(files.filter((f) => f && !used.has(f) && !/^s\d-\d{3}-[0-9a-f]{8}\.bin$/.test(f))).toEqual([])
    for (const t of ['물', '학교', '감사합니다', '가', '안녕하세요. 만나서 반갑습니다!']) expect(idx.find(t), t).not.toBeNull()
  })
})
