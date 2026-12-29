import type { ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { Bell, ChevronRight, CircleHelp, Download, GraduationCap, Info, Palette, Save, Volume2 } from 'lucide-preact'
import { daysSinceBackup, importJson, saveBackup } from '../data/backup'
import { settings, updateSettings } from '../data/settings'
import { isNative } from '../data/platform'
import { setReminder } from '../data/reminder'
import { audioReady, packState } from '../data/audio'
import { offlineReady } from '../data/offline'
import { refreshVoice, speak, ttsStatus, ttsVoiceName, voiceList } from '../data/tts'
import { persistent } from '../data/user'
import { Chip, Dialog, Page, Segmented, Slider, Switch, toast } from '../ui/components'
import * as R from '../data/repo'
import { answerFeedback } from '../data/feedback'
import { FoldCard, useFolds } from '../ui/groups'
import { nav } from '../ui/router'
import { AudioPacks } from './AudioPacks'

declare const __APP_VERSION__: string

/** Một phần của Cài đặt, gập lại còn tên và trạng thái hiện tại. */
function Part({ id, title, sub, icon, folds, children }: { id: string; title: string; sub: string; icon: ComponentChildren; folds: ReturnType<typeof useFolds>; children: () => ComponentChildren }) {
  return <FoldCard pad title={title} sub={sub} mark={<span class="icon-circle">{icon}</span>} on={folds.has(id)} onToggle={() => folds.toggle(id)}>{children}</FoldCard>
}

export function Settings() {
  const folds = useFolds('settings')
  const s = settings.value
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<string | null>(null)
  const status = ttsStatus.value

  const onFile = async (e: Event) => {
    const input = e.target as HTMLInputElement
    const f = input.files?.[0]
    input.value = ''
    if (f) setPending(await f.text())
  }

  return (
    <Page title="Cài đặt">
      <button type="button" class="card list-row guide-link" onClick={() => nav.go('/guide')}>
        <span class="icon-circle"><CircleHelp size={20} /></span>
        <span class="grow"><span class="title-m block">Hướng dẫn sử dụng</span><span class="small muted block">Cách học mỗi ngày, bàn phím, sao lưu</span></span>
        <ChevronRight size={20} class="muted" />
      </button>

      <Part id="learn" title="Học tập" sub={`${s.newPerDay} từ mới mỗi ngày`} icon={<GraduationCap size={20} />} folds={folds}>{() => <>
        <div>Số từ mới mỗi ngày: <b>{s.newPerDay}</b></div>
        <Slider label="Số từ mới mỗi ngày" value={s.newPerDay} min={5} max={40} step={5} onInput={(v) => updateSettings({ newPerDay: v })} />
        <div>Mức ghi nhớ mong muốn: <b>{Math.round(s.retention * 100)}%</b></div>
        <Slider label="Mức ghi nhớ mong muốn" value={s.retention} min={0.8} max={0.95} step={0.05} onInput={(v) => updateSettings({ retention: Math.round(v * 100) / 100 })} />
        <p class="small muted">Cao hơn = nhớ chắc hơn nhưng phải ôn nhiều hơn. 90% là mức khuyên dùng.</p>
        <Switch label="Hiện âm Hán Việt" checked={s.showHanViet} onChange={(v) => updateSettings({ showHanViet: v })} />
        <Switch label="Hiện phiên âm La-tinh" checked={s.showRom} onChange={(v) => updateSettings({ showRom: v })} />
        <p class="small muted">Khi đã đọc quen Hangul, nên tắt phiên âm để nhớ mặt chữ nhanh hơn.</p>
        <div>Cấp bắt đầu</div>
        <div class="chips">
          <Chip selected={s.startLevel === 0} onClick={() => updateSettings({ startLevel: 0 })}>Tự động</Chip>
          {R.LEVELS.map((l) => <Chip key={l} selected={s.startLevel === l} onClick={() => updateSettings({ startLevel: l })}>{R.levelName(l)}</Chip>)}
        </div>
        <p class="small muted">Bài tiếp theo lấy từ cấp này trở lên. "Tự động": học tiếp sau bài xa nhất đã xong.</p>
        <button type="button" class="btn outlined" onClick={() => nav.go('/placement')}>Kiểm tra trình độ</button>
        <Switch label="Gõ từ khi ôn tập" checked={s.typeAnswer} onChange={(v) => updateSettings({ typeAnswer: v })} />
      </>}</Part>

      {isNative && <Part id="remind" title="Nhắc học" sub={s.reminder ? `Mỗi ngày lúc ${s.reminder}` : 'Đang tắt'} icon={<Bell size={20} />} folds={folds}>{() => <>
            <Switch label="Nhắc học mỗi ngày" checked={!!s.reminder} onChange={async (v) => toast(await setReminder(v ? '20:00' : ''))} />
            {s.reminder && (
              <label class="row gap">
                <span class="grow">Giờ nhắc</span>
                <input class="input time" type="time" value={s.reminder} onChange={async (e) => {
                  const t = (e.target as HTMLInputElement).value
                  if (t) toast(await setReminder(t))
                }} />
              </label>
            )}
      </>}</Part>}

      <Part id="voice" title="Phát âm" sub={`Tốc độ ${s.ttsRate.toFixed(1).replace('.', ',')}×`} icon={<Volume2 size={20} />} folds={folds}>{() => <>
        <div>
          {audioReady() && !s.ttsVoice ? 'Giọng có sẵn của app' : status === 'ready' ? `Giọng của máy · ${ttsVoiceName.value}` : status === 'loading' ? 'Đang tìm giọng đọc…' : 'Chưa có giọng tiếng Hàn'}
        </div>
        <Switch label="Tự động phát âm" checked={s.autoPlayAudio} onChange={(v) => updateSettings({ autoPlayAudio: v })} />
        <Switch label="Âm báo và rung khi trả lời" checked={s.soundFx} onChange={(v) => { updateSettings({ soundFx: v }); answerFeedback(true) }} />
        <div>Tốc độ đọc: <b>{s.ttsRate.toFixed(1).replace('.', ',')}×</b></div>
        <Slider label="Tốc độ đọc" value={s.ttsRate} min={0.5} max={1.3} step={0.1} onInput={(v) => updateSettings({ ttsRate: Math.round(v * 10) / 10 })} />
        {voiceList.value.length > 0 && (
          <>
            <div>Giọng đọc</div>
            <div class="chips">
              <Chip selected={!s.ttsVoice} onClick={() => { updateSettings({ ttsVoice: '' }); refreshVoice(); speak('안녕하세요. 만나서 반갑습니다!') }}>Giọng của app</Chip>
              {voiceList.value.map((v) => (
                <Chip key={v.name} selected={s.ttsVoice === v.name} onClick={() => { updateSettings({ ttsVoice: v.name }); refreshVoice(); speak('안녕하세요. 저는 한국어 선생님이에요.') }}>{v.label}</Chip>
              ))}
            </div>
          </>
        )}
        <button type="button" class="btn outlined" onClick={() => speak('안녕하세요. 만나서 반갑습니다!')}>Nghe thử</button>
        <p class="small muted">
          Từ và câu trong giáo trình đã có sẵn âm thanh (giọng do máy tạo). Từ ngoài giáo trình và câu bạn tự gõ thì đọc bằng giọng tiếng Hàn của máy, nếu có.
          Cài thêm giọng cho máy: iPhone vào Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → Tiếng Hàn → tải "Yuna" (bản Nâng cao nghe tự nhiên hơn).
          Android cài giọng Tiếng Hàn cho "Dịch vụ lời nói của Google".
        </p>
      </>}</Part>

      {packState.value.some((p) => p.bytes) && <Part id="audio" title="Dùng khi không có mạng" sub={offlineReady.value ? 'Đã sẵn sàng' : 'Mở app một lần khi có mạng'} icon={<Download size={20} />} folds={folds}>{() => <AudioPacks />}</Part>}

      <Part id="look" title="Giao diện" sub={['Sáng tối theo máy', 'Nền sáng', 'Nền tối'][s.theme]} icon={<Palette size={20} />} folds={folds}>{() => <>
        <Segmented value={s.theme} options={[{ id: 0, label: 'Theo máy' }, { id: 1, label: 'Sáng' }, { id: 2, label: 'Tối' }]} onChange={(v) => updateSettings({ theme: v })} />
        <Switch label="Giảm chuyển động" checked={s.reduceMotion} onChange={(v) => updateSettings({ reduceMotion: v })} />
        <p class="small muted">Bật khi thấy hiệu ứng gây xao nhãng hoặc chóng mặt. Nếu máy đã bật giảm chuyển động thì app tự theo.</p>
      </>}</Part>

      <Part id="data" title="Dữ liệu" sub="Sao lưu, khôi phục, chuyển máy" icon={<Save size={20} />} folds={folds}>{() => <>
        <p class="small muted">
          Tiến độ chỉ lưu trong máy này. Hãy sao lưu thường xuyên — file sao lưu dùng chung cho bản web, iPhone và Android,
          nên có thể chuyển tiến độ sang máy khác.
        </p>
        <p class="small">
          {(() => {
            const d = daysSinceBackup()
            if (d === null) return <b>Chưa sao lưu lần nào.</b>
            const when = new Date(s.lastBackupAt).toLocaleDateString('vi-VN')
            return <>Lần sao lưu gần nhất: <b>{when}</b> ({d === 0 ? 'hôm nay' : `${d} ngày trước`}).</>
          })()}
          {' '}App sẽ nhắc trên Trang chủ nếu quá 7 ngày chưa sao lưu.
        </p>
        {!persistent.value && <p class="small error-text">Trình duyệt đang không cho lưu dữ liệu — tiến độ sẽ mất khi đóng trang.</p>}
        <div class="row gap mt8">
          <button type="button" class="btn outlined" onClick={async () => {
            const r = await saveBackup()
            if (r !== 'cancelled') toast(r === 'shared' ? 'Đã tạo file sao lưu' : 'Đã tải file sao lưu')
          }}>Sao lưu</button>
          <button type="button" class="btn outlined" onClick={() => fileRef.current?.click()}>Khôi phục</button>
          <input ref={fileRef} type="file" accept="application/json,.json,text/plain" hidden onChange={onFile} />
        </div>
      </>}</Part>

      <Part id="about" title="Nguồn dữ liệu" sub="Từ điển, giáo trình, giấy phép" icon={<Info size={20} />} folds={folds}>{() => <>
      <p class="small muted">
        Danh mục từ và ngữ pháp theo cấp: 국제 통용 한국어 표준 교육과정, bản 11/2020, của Viện Quốc ngữ Hàn Quốc (KOGL loại 1) · Cấu trúc đề thi: NIIED · Nghĩa, ví dụ và từ điển: 한국어기초사전 (Từ điển tiếng Hàn cơ bản) của Viện Quốc ngữ Hàn Quốc (CC BY-SA 2.0 KR) ·
        Tần suất từ: FrequencyWords (CC BY-SA 4.0) · Âm Hán Việt: Wiktionary (CC BY-SA), Unicode Unihan · Ôn tập: thuật toán FSRS-5 · Phông chữ: Be Vietnam Pro (OFL 1.1) · Icon: Lucide (ISC) · Âm thanh: giọng máy tạo bằng mô hình Supertonic 3 của Supertone (OpenRAIL-M).
      </p>
      <p class="small muted">
        TOPIK không công bố danh sách từ riêng, nên cấp của từ theo danh mục trên chỉ mang tính tham khảo. Câu hỏi thi thử do app soạn, không phải đề đã thi.
        Bài ngữ pháp, bài đọc và các câu có bản dịch được biên soạn riêng cho app.
      </p>
      </>}</Part>

      <p class="small muted center">Phiên bản {__APP_VERSION__}</p>

      {pending !== null && (
        <Dialog
          title="Khôi phục tiến độ?" confirm="Khôi phục"
          body="Toàn bộ tiến độ hiện tại trên máy sẽ bị thay bằng dữ liệu trong file sao lưu."
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            const json = pending
            setPending(null)
            try { toast(`Đã khôi phục ${await importJson(json)} thẻ`) } catch (e) { toast(`Không đọc được file: ${(e as Error).message}`) }
          }}
        />
      )}
    </Page>
  )
}
