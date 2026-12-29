import { Check, Download, Trash2, X } from 'lucide-preact'
import { useState } from 'preact/hooks'
import { cancelDownload, downloading, downloadPack, packState, removePack } from '../data/audio'
import { offlineReady } from '../data/offline'
import { Dialog, Progress, toast } from '../ui/components'

const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0).replace('.', ',')} MB`

/** Cài đặt → Âm thanh offline: tải hoặc xoá từng gói. */
export function AudioPacks() {
  const [remove, setRemove] = useState<{ id: string; title: string } | null>(null)
  const list = packState.value
  const busy = downloading.value
  if (!list.some((p) => p.bytes)) return null
  const left = list.filter((p) => !p.ready)
  const get = async (ids: string[]) => {
    try {
      for (const id of ids) {
        await downloadPack(id)
        // Bấm dừng giữa chừng thì thôi luôn các gói sau.
        if (!packState.value.find((p) => p.id === id)!.ready) return
      }
      toast('Đã tải xong, nghe được khi không có mạng')
    } catch (e) {
      toast(navigator.onLine === false ? 'Mất mạng. Khi có mạng lại, bấm tải để tải tiếp phần còn thiếu.' : (e as Error).message)
    }
  }
  return (
    <>
        <p class="small">{offlineReady.value ? 'App, từ vựng và ngữ pháp đã nằm trong máy, mở được khi không có mạng.' : 'Đang chuẩn bị để mở được khi không có mạng. Hãy giữ mạng thêm một lát.'}</p>
        <p class="small muted">Âm thanh của cấp đang học tự tải thêm. Khi có mạng, câu nào nghe rồi thì app tự giữ lại. Tải trọn gói để nghe được mọi câu của cấp đó khi không có mạng.</p>
        <div class="list">
          {list.map((p) => {
            const now = busy?.id === p.id
            return (
              <div class="list-row audio-pack" key={p.id}>
                <span class="grow">
                  <span class="title-s block">{p.title}</span>
                  <span class="small muted block">
                    {p.builtIn ? 'Có sẵn trong app' : p.ready ? `Đã tải · ${mb(p.bytes)}` : p.have ? `Đã có ${mb(p.have)} / ${mb(p.bytes)}` : `${mb(p.bytes)} · ${p.note}`}
                  </span>
                  {now && <Progress value={busy.at} />}
                </span>
                {p.ready
                  ? <>
                      <Check size={20} class="accent-secondary" aria-label="Đã tải" />
                      {!p.builtIn && <button type="button" class="icon-btn sm muted" aria-label={`Xoá âm thanh ${p.title}`} onClick={() => setRemove(p)}><Trash2 size={18} /></button>}
                    </>
                  : now
                    ? <button type="button" class="icon-btn sm" aria-label="Dừng tải" onClick={cancelDownload}><X size={20} /></button>
                    : <button type="button" class="icon-btn tonal sm" disabled={!!busy} aria-label={`Tải ${p.title}, ${mb(p.bytes - p.have)}`} onClick={() => void get([p.id])}><Download size={18} /></button>}
              </div>
            )
          })}
        </div>
        {left.length > 1 && !busy && (
          <button type="button" class="btn outlined" onClick={() => void get(left.map((p) => p.id))}>
            <Download size={18} /> Tải tất cả ({mb(left.reduce((n, p) => n + p.bytes - p.have, 0))})
          </button>
        )}
      {remove && (
        <Dialog title="Xoá âm thanh?" body={`Gói "${remove.title}" sẽ bị xoá khỏi máy. Tiến độ học không đổi, và có thể tải lại bất cứ lúc nào.`} confirm="Xoá"
          onConfirm={() => { void removePack(remove.id).then(() => toast('Đã xoá')); setRemove(null) }} onCancel={() => setRemove(null)} />
      )}
    </>
  )
}
