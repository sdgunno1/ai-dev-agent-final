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

// ── ERD: 샘플 대상 테이블 정의(db/schema.sql)를 고정 배치로 그리고, 설계 기록(READ/WRITE)과 변경 내용을 겹쳐 표시 ──
type ColDef = { name: string; type: string; pk?: boolean; fk?: boolean }
const SCHEMA: Record<string, ColDef[]> = {
  TB_TRIP: [
    { name: 'TRIP_ID', type: 'VARCHAR(12)', pk: true }, { name: 'EMP_NO', type: 'VARCHAR(8)' }, { name: 'REGION_CD', type: 'VARCHAR(20)' },
    { name: 'GRADE_CD', type: 'VARCHAR(10)' }, { name: 'START_DT', type: 'DATE' }, { name: 'END_DT', type: 'DATE' },
    { name: 'DAYS', type: 'INTEGER' }, { name: 'STATUS', type: 'VARCHAR(10)' },
  ],
  TB_ALLOWANCE: [{ name: 'TRIP_ID', type: 'VARCHAR(12)', pk: true, fk: true }, { name: 'AMOUNT', type: 'INTEGER' }],
  TB_EXPENSE: [
    { name: 'EXP_ID', type: 'VARCHAR(12)', pk: true }, { name: 'TRIP_ID', type: 'VARCHAR(12)', fk: true },
    { name: 'AMOUNT', type: 'INTEGER' }, { name: 'PAYMENT_TYPE', type: 'VARCHAR(20)' },
  ],
  TB_SETTLEMENT: [{ name: 'TRIP_ID', type: 'VARCHAR(12)', pk: true, fk: true }, { name: 'TOTAL_AMT', type: 'INTEGER' }, { name: 'SETTLED_AT', type: 'TIMESTAMP' }],
}
/** 요청별 컬럼 변경 (값 범위 · 계산 · 검증 규칙) — 설계 기록의 변경 목록을 그림용으로 옮겨 적음 */
const COL_CHANGE: Record<string, Record<string, { before: string; after: string }>> = {
  'ISSUE-1051': {
    'TB_TRIP.REGION_CD': { before: 'domestic · overseas', after: '+ overseas_asia · overseas_other' },
    'TB_ALLOWANCE.AMOUNT': { before: '일수 × 일비', after: '15일 초과분 × 50%' },
  },
  'ISSUE-1052': {
    'TB_TRIP.START_DT': { before: '형식 검사 없음', after: 'YYYY-MM-DD 검사' },
    'TB_TRIP.END_DT': { before: '검사 없음', after: 'END_DT ≥ START_DT' },
  },
  'ISSUE-1053': {
    'TB_EXPENSE.PAYMENT_TYPE': { before: '전부 합산', after: 'corporate_card 제외' },
    'TB_SETTLEMENT.TOTAL_AMT': { before: '원 단위 합계', after: '10원 미만 절사' },
  },
}
const POS: Record<string, { x: number; col: 0 | 1 }> = { TB_TRIP: { x: 16, col: 0 }, TB_ALLOWANCE: { x: 470, col: 1 }, TB_EXPENSE: { x: 470, col: 1 }, TB_SETTLEMENT: { x: 470, col: 1 } }
const RELS: { to: string; card: '1:1' | '1:N'; bus: number }[] = [
  { to: 'TB_ALLOWANCE', card: '1:1', bus: 372 },
  { to: 'TB_EXPENSE', card: '1:N', bus: 436 },
  { to: 'TB_SETTLEMENT', card: '1:1', bus: 404 },
]
const TW = 320, HEAD = 34, ROW = 26, SUB = 18, GAP = 22

export function Erd({ tables, issueId }: { tables: ErdTable[]; issueId?: string }) {
  const use = new Map<string, string>()
  tables.forEach(t => t.cols.forEach(c => use.set(`${t.table}.${c.name}`, c.use)))
  const touched = new Set(tables.map(t => t.table))
  const writes = new Set(tables.filter(t => t.cols.some(c => c.use !== 'READ')).map(t => t.table))
  const chg = (issueId && COL_CHANGE[issueId]) || {}

  // 배치: 왼쪽 TB_TRIP, 오른쪽에 나머지를 세로로
  const colY = [16, 16]
  const lay: Record<string, { x: number; y: number; h: number; rows: { c: ColDef; y: number; h: number }[] }> = {}
  for (const name of Object.keys(SCHEMA)) {
    const p = POS[name]
    const y0 = colY[p.col]
    let y = y0 + HEAD
    const rows = SCHEMA[name].map(c => {
      const h = ROW + (chg[`${name}.${c.name}`] ? SUB : 0)
      const r = { c, y, h }
      y += h
      return r
    })
    lay[name] = { x: p.x, y: y0, h: y - y0 + 4, rows }
    colY[p.col] = y + 4 + GAP
  }
  const W = POS.TB_ALLOWANCE.x + TW + 16
  const H = Math.max(colY[0], colY[1]) - GAP + 12
  const rowMid = (t: string, col: string) => lay[t].rows.find(x => x.c.name === col)!.y + ROW / 2
  const srcX = lay.TB_TRIP.x + TW
  const srcY = rowMid('TB_TRIP', 'TRIP_ID')
  const nAdd = tables.reduce((n, t) => n + t.cols.filter(c => c.use === 'NEW').length, 0)
  const nMod = Object.keys(chg).length

  return (
    <div className="x-erd2">
      <div className="x-erd2-scroll">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="ERD">
          <defs>
            <filter id="erdsh" x="-5%" y="-5%" width="110%" height="120%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#0f172a" floodOpacity=".12" />
            </filter>
          </defs>
          {/* 관계선: 직각 · 1 쪽은 두 줄, N 쪽은 까마귀발 */}
          {RELS.map(rel => {
            const ty = rowMid(rel.to, 'TRIP_ID')
            const tx = lay[rel.to].x
            const my = (srcY + ty) / 2
            return (
              <g key={rel.to} className={touched.has(rel.to) ? 'x-erd2-rel on' : 'x-erd2-rel'}>
                <path d={`M${srcX} ${srcY} H${rel.bus} V${ty} H${tx}`} fill="none" />
                {rel.card === '1:N' ? (
                  <path d={`M${tx - 14} ${ty} L${tx} ${ty - 7} M${tx - 14} ${ty} L${tx} ${ty + 7} M${tx - 19} ${ty - 7} V${ty + 7}`} fill="none" />
                ) : (
                  <path d={`M${tx - 10} ${ty - 7} V${ty + 7} M${tx - 15} ${ty - 7} V${ty + 7}`} fill="none" />
                )}
                {Math.abs(ty - srcY) > 30 && (
                  <>
                    <rect x={rel.bus - 15} y={my - 9} width={30} height={18} rx={9} className="x-erd2-card" />
                    <text x={rel.bus} y={my + 4} textAnchor="middle" className="x-erd2-cardt">{rel.card}</text>
                  </>
                )}
                {Math.abs(ty - srcY) <= 30 && <text x={(srcX + rel.bus) / 2 + 10} y={ty - 6} textAnchor="middle" className="x-erd2-cardt">{rel.card}</text>}
              </g>
            )
          })}
          <path d={`M${srcX + 6} ${srcY - 7} V${srcY + 7} M${srcX + 11} ${srcY - 7} V${srcY + 7}`} className="x-erd2-rel on" fill="none" />

          {Object.entries(lay).map(([name, l]) => {
            const on = touched.has(name)
            const role = writes.has(name) ? 'w' : on ? 'r' : 'off'
            return (
              <g key={name} className={`x-erd2-t ${role}`}>
                <rect x={l.x} y={l.y} width={TW} height={l.h} rx={10} className="x-erd2-box" filter={on ? 'url(#erdsh)' : undefined} />
                <path d={`M${l.x} ${l.y + HEAD} V${l.y + 10} a10 10 0 0 1 10 -10 H${l.x + TW - 10} a10 10 0 0 1 10 10 V${l.y + HEAD} Z`} className="x-erd2-head" />
                <text x={l.x + 12} y={l.y + 22} className="x-erd2-tn">{name}</text>
                <text x={l.x + TW - 12} y={l.y + 22} textAnchor="end" className="x-erd2-tr">{role === 'w' ? '쓰기' : role === 'r' ? '읽기' : '영향 없음'}</text>
                {l.rows.map(({ c, y, h }, i) => {
                  const key = `${name}.${c.name}`
                  const u = use.get(key)
                  const ch = chg[key]
                  const st = u === 'NEW' ? 'add' : ch ? 'mod' : u ? 'use' : ''
                  const hl = st === 'add' || st === 'mod'
                  return (
                    <g key={c.name} className={`x-erd2-row ${st}`}>
                      {hl ? <rect x={l.x + 1} y={y} width={TW - 2} height={h} className="x-erd2-hl" /> : i > 0 && <line x1={l.x + 10} x2={l.x + TW - 10} y1={y} y2={y} className="x-erd2-sep" />}
                      {hl && <rect x={l.x + 1} y={y} width={4} height={h} className="x-erd2-bar" />}
                      {c.pk && (
                        <>
                          <rect x={l.x + 10} y={y + 6} width={22} height={14} rx={3} className="x-erd2-pk" />
                          <text x={l.x + 21} y={y + 16.5} textAnchor="middle" className="x-erd2-bt pk">PK</text>
                        </>
                      )}
                      {c.fk && (
                        <>
                          <rect x={l.x + (c.pk ? 35 : 10)} y={y + 6} width={22} height={14} rx={3} className="x-erd2-fk" />
                          <text x={l.x + (c.pk ? 46 : 21)} y={y + 16.5} textAnchor="middle" className="x-erd2-bt fk">FK</text>
                        </>
                      )}
                      <text x={l.x + 64} y={y + 17} className="x-erd2-cn">{c.name}</text>
                      <text x={l.x + 176} y={y + 17} className="x-erd2-ty">{c.type}</text>
                      {u && (
                        <>
                          <rect x={l.x + TW - 54} y={y + 5} width={44} height={16} rx={4} className={`x-erd2-u u-${u}`} />
                          <text x={l.x + TW - 32} y={y + 16.5} textAnchor="middle" className={`x-erd2-ut u-${u}`}>{u === 'NEW' ? 'ADD' : u}</text>
                        </>
                      )}
                      {ch && (
                        <text x={l.x + 14} y={y + ROW + 8} className="x-erd2-ch">
                          <tspan className="b">{ch.before}</tspan>
                          <tspan dx="5">→</tspan>
                          <tspan dx="5" className="a">{ch.after}</tspan>
                        </text>
                      )}
                    </g>
                  )
                })}
              </g>
            )
          })}
        </svg>
      </div>
      <div className="x-erd2-leg">
        <span><i className="lg pk">PK</i>기본 키</span>
        <span><i className="lg fk">FK</i>외래 키</span>
        <span><i className="lg u-READ">READ</i>읽기</span>
        <span><i className="lg u-WRITE">WRITE</i>쓰기</span>
        <span><i className="sw add" />추가 {nAdd}</span>
        <span><i className="sw mod" />변경 {nMod} (이전 → 이후)</span>
        <span><svg width="26" height="14" aria-hidden="true"><path d="M2 7H24 M17 0V14 M21 0V14" className="x-erd2-legl" /></svg>1:1</span>
        <span><svg width="26" height="14" aria-hidden="true"><path d="M2 7H24 M10 7L24 0 M10 7L24 14 M6 0V14" className="x-erd2-legl" /></svg>1:N</span>
      </div>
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
