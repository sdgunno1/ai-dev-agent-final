// 그림: 시퀀스 다이어그램 · ERD · 파일 지도 (인라인 SVG / HTML, 추가 라이브러리 없음)
import type { ErdTable, Participant, SeqMsg } from '../recorded/types'

const KIND_KO: Record<string, string> = { screen: '화면', api: 'API', service: '서비스', table: '테이블' }

export function SeqDiagram({ parts, msgs, compact = false }: { parts: Participant[]; msgs: SeqMsg[]; compact?: boolean }) {
  const W = compact ? 360 : 820
  const colW = W / parts.length
  const top = compact ? 46 : 64
  const step = compact ? 26 : 40
  const H = top + msgs.length * step + 24
  const x = (id: string) => colW * parts.findIndex(p => p.id === id) + colW / 2
  const fs = compact ? 9 : 12
  return (
    <svg className="x-seq" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="시퀀스 다이어그램">
      <defs>
        <marker id={`ah${compact ? 'c' : ''}`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#475569" />
        </marker>
        <marker id={`ahb${compact ? 'c' : ''}`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#0b63ce" />
        </marker>
      </defs>
      {parts.map(p => (
        <g key={p.id}>
          <line x1={x(p.id)} x2={x(p.id)} y1={top - 8} y2={H - 8} stroke="#cbd5e1" strokeDasharray="4 4" />
          <rect x={x(p.id) - colW / 2 + 6} y={4} width={colW - 12} height={top - 16} rx={8} className={`x-seq-box k-${p.kind}`} />
          <text x={x(p.id)} y={compact ? 18 : 24} textAnchor="middle" className="x-seq-kind" fontSize={fs - 1}>{KIND_KO[p.kind]}</text>
          <text x={x(p.id)} y={compact ? 32 : 43} textAnchor="middle" className="x-seq-name" fontSize={fs}>
            {p.name.length > (compact ? 16 : 30) ? p.name.split('.').pop() : p.name}
          </text>
        </g>
      ))}
      {msgs.map((m, i) => {
        const y = top + i * step + step / 2
        const x1 = x(m.from)
        const x2 = x(m.to)
        const back = x2 < x1
        const cls = m.changed ? 'x-seq-msg changed' : back ? 'x-seq-msg back' : 'x-seq-msg'
        const mk = `url(#${m.changed ? 'ahb' : 'ah'}${compact ? 'c' : ''})`
        if (m.from === m.to) {
          const w = compact ? 18 : 28
          return (
            <g key={i}>
              <path d={`M${x1} ${y - 8} H${x1 + w} V${y + 8} H${x1 + 4}`} className={cls} markerEnd={mk} />
              <text x={x1 + w + 6} y={y + 4} className={m.changed ? 'x-seq-lab changed' : 'x-seq-lab'} fontSize={fs}>
                {m.label}{m.changed && !compact ? '  ● 변경' : ''}
              </text>
            </g>
          )
        }
        return (
          <g key={i}>
            <line x1={x1} x2={back ? x2 + 2 : x2 - 2} y1={y} y2={y} className={cls} markerEnd={mk} />
            <text x={(x1 + x2) / 2} y={y - 6} textAnchor="middle" className={m.changed ? 'x-seq-lab changed' : 'x-seq-lab'} fontSize={fs}>
              {m.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function Erd({ tables }: { tables: ErdTable[] }) {
  return (
    <div className="x-erd">
      {tables.map(t => (
        <div key={t.table} className="x-erd-t">
          <div className="x-erd-h">{t.table}</div>
          {t.cols.map(c => (
            <div key={c.name} className="x-erd-c">
              <span className="mono">{c.name}</span>
              <span className={`x-use u-${c.use}`}>{c.use}</span>
              {c.note && <small>{c.note}</small>}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function FileMap({ changes }: { changes: { file: string; change: string; covers: string[] }[] }) {
  const files = [...new Set(changes.map(c => c.file))]
  return (
    <div className="x-fmap">
      {files.map(f => (
        <div key={f} className="x-fmap-f">
          <div className="mono x-fmap-n">📄 {f}</div>
          {changes.filter(c => c.file === f).map(c => (
            <div key={c.change} className="x-fmap-c">
              <span>{c.change}</span>
              {c.covers.map(r => <b key={r} className="x-req">{r}</b>)}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
