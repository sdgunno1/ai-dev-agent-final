// 공정 현황 · 전체 요청 · 요청 접수 · 측정 결과
import { useMemo, useState } from 'react'
import { RUNS, SELFTEST } from '../recorded/types'
import type { RecRun } from '../recorded/types'
import { NODE, NODES, TYPE_KO, deptOf, eventsOf, gradeOf, isGate } from './model'
import type { Progress } from './Detail'

function nowOf(r: RecRun, p: Progress) {
  const ev = eventsOf(r)
  const cur = ev[p.pos - 1]
  const waiting = isGate(cur.key) && !p.approved.includes(p.pos - 1)
  if (r.status === 'running') return { text: 'AI 분석 대기', who: 'ai', idx: 0 }
  if (cur.key === 'END') return { text: '완료', who: 'done', idx: 9 }
  if (cur.key === 'G0') return { text: '사람 처리', who: 'human', idx: 1 }
  const idx = NODES.findIndex(n => n.key === cur.key)
  return { text: `${NODE[cur.key].label}${waiting ? ' 대기' : ''}`, who: waiting ? 'human' : NODE[cur.key].kind, idx }
}

export function Status({ runs, prog, open, onAuto }: { runs: RecRun[]; prog: Record<string, Progress>; open: (id: string) => void; onAuto?: () => void }) {
  const groups: [string, string][] = [['human', '사람 차례'], ['ai', 'AI 진행 중'], ['done', '완료']]
  return (
    <div className="x-page">
      {onAuto && (
        <div className="x-hero">
          <div>
            <h2>요청 한 건이 접수부터 완료까지 스스로 진행됩니다</h2>
            <p>ISSUE-1051 기록을 자동 재생 · 사람 승인 2회는 데모에서 자동으로 누릅니다 · 약 80초</p>
            <div className="x-flow">
              {NODES.map(n => <span key={n.key} className={n.kind === 'human' ? 'h' : ''}>{n.label}</span>)}
            </div>
          </div>
          <button className="x-hero-btn" onClick={onAuto}>▶ 자동 진행 보기</button>
        </div>
      )}
      <div className="x-kpis">
        {groups.map(([k, l]) => (
          <div key={k} className={`x-kpi w-${k}`}>
            <b>{runs.filter(r => { const w = nowOf(r, prog[r.issue.issue_id]).who; return k === 'ai' ? w === 'ai' || w === 'auto' : w === k }).length}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <div className="x-grid">
        {runs.map(r => {
          const n = nowOf(r, prog[r.issue.issue_id])
          const g = gradeOf(r)
          return (
            <button key={r.issue.issue_id} className="x-card x-req-card" onClick={() => open(r.issue.issue_id)}>
              <div className="x-meta">{r.issue.issue_id} · {deptOf(r)} <span className={`x-t t-${g.t}`}>{g.t}</span></div>
              <b>{r.issue.title}</b>
              <div className="x-dots">
                {NODES.map((nd, i) => (
                  <i key={nd.key} className={`${i < n.idx ? 'done' : i === n.idx ? (n.who === 'human' ? 'human' : 'cur') : ''} ${r.status === 'human_only' && i > 1 ? 'stop' : ''}`} />
                ))}
              </div>
              <span className={`x-now-t w-${n.who}`}>{n.text}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function AllRequests({ runs, prog, open }: { runs: RecRun[]; prog: Record<string, Progress>; open: (id: string) => void }) {
  return (
    <div className="x-page">
      <div className="x-card">
        <table className="x-tbl click">
          <thead><tr><th>요청</th><th>제목</th><th>부서</th><th>유형</th><th>등급</th><th>지금</th><th>접수일</th></tr></thead>
          <tbody>
            {runs.map(r => {
              const n = nowOf(r, prog[r.issue.issue_id])
              const g = gradeOf(r)
              return (
                <tr key={r.issue.issue_id} onClick={() => open(r.issue.issue_id)}>
                  <td className="mono">{r.issue.issue_id}</td>
                  <td><b>{r.issue.title}</b></td>
                  <td>{deptOf(r)}</td>
                  <td>{TYPE_KO[r.issue.type] ?? r.issue.type}</td>
                  <td><span className={`x-t t-${g.t}`}>{g.t}</span></td>
                  <td><span className={`x-now-t w-${n.who}`}>{n.text}</span></td>
                  <td>{r.issue.created_at.slice(0, 10)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── 요청 접수: 화면에서 바로 개인정보를 가려 보여 주고, 규칙 등급을 붙인다 ──
const NAMES = ['김민수', '이서연', '박지훈', '최유진', '정다은']
const RULES: [string, RegExp, string][] = [
  ['주민등록번호', /\b\d{6}-[1-4]\d{6}\b/g, '[주민번호]'],
  ['휴대전화', /\b01[016789]-?\d{3,4}-?\d{4}\b/g, '[전화번호]'],
  ['이메일', /[\w.+-]+@[\w-]+\.[\w.]+/g, '[이메일]'],
  ['사번', /\bE\d{4}\b/g, '[사번]'],
]
export function maskText(text: string) {
  const found: { type: string; original: string; replacement: string }[] = []
  let out = text
  for (const [type, re, label] of RULES) out = out.replace(re, m => (found.push({ type, original: m, replacement: label }), label))
  NAMES.forEach(nm => {
    if (out.includes(nm)) {
      const label = `[이름${found.filter(f => f.type === '이름').length + 1}]`
      found.push({ type: '이름', original: nm, replacement: label })
      out = out.split(nm).join(label)
    }
  })
  return { masked: out, findings: found }
}
function ruleGrade(text: string) {
  if (/삭제|권한|개인정보|보안/.test(text)) return { t: 'T4', why: '삭제 · 권한 · 개인정보 → 사람 처리' }
  if (/정산|결제/.test(text)) return { t: 'T3', why: '정산 · 결제 금액 변경' }
  return { t: 'T1+', why: 'AI 분석에서 결정 (규칙 하한 T1)' }
}

export function Intake({ add }: { add: (r: RecRun) => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [dept, setDept] = useState('재무팀')
  const m = useMemo(() => maskText(body), [body])
  const g = ruleGrade(title + ' ' + body)
  const submit = () => {
    if (!title.trim() || !body.trim()) return
    const id = `ISSUE-${1060 + Math.floor(Math.random() * 30)}`
    add({
      issue: { issue_id: id, type: 'feature', title: title.trim(), requester: `${dept} / user_new`, priority: 'medium', created_at: new Date().toISOString(), description: body.trim(), acceptance_criteria: [] },
      status: 'running',
      steps: { P1: { masked: m.masked, findings: m.findings, ms: 0 } } as RecRun['steps'],
      gates: [], timeline: [{ step: 'P1', actor: '실행기', note: `개인정보 ${m.findings.length}건 마스킹`, ms: 0, level: 'info' }],
      meta: RUNS[0].meta, chat: {},
    })
  }
  return (
    <div className="x-page x-intake">
      <div className="x-card">
        <label>제목<input value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 출장 일비 계산에 반일 규칙 추가" /></label>
        <label>요청 부서
          <select value={dept} onChange={e => setDept(e.target.value)}>{['재무팀', '총무팀', '인사팀', '영업팀'].map(d => <option key={d}>{d}</option>)}</select>
        </label>
        <label>내용<textarea rows={7} value={body} onChange={e => setBody(e.target.value)} placeholder="무엇을 바꾸고 싶은지, 예시 숫자와 함께" /></label>
        <button className="x-btn blue" onClick={submit} disabled={!title.trim() || !body.trim()}>접수</button>
      </div>
      <div className="x-card">
        <div className="x-sec-h"><b>AI에 전달될 내용</b><span className={`x-t t-${g.t}`}>{g.t}</span></div>
        <p className="x-text">{m.masked.split(/(\[[^\]]+\])/).map((x, i) => (/^\[.+\]$/.test(x) ? <mark key={i} className="x-pii-ok">{x}</mark> : x)) || '—'}</p>
        <div className="x-chips">{m.findings.map((f, i) => <span key={i} className="x-chip">{f.type} → {f.replacement}</span>)}</div>
        <div className="x-meta">{g.why}</div>
      </div>
    </div>
  )
}

// ── 측정 결과 ────────────────────────────────────────────
const FIELD = [
  { k: '작은 변경 · 반복 30회', v: '28/30', p: 93 },
  { k: '큰 변경 · 16파일 460줄', v: '8/12', p: 67 },
]

export function Measure() {
  const auto = RUNS.filter(r => r.status === 'ready')
  const last = (r: RecRun) => r.steps.P5!.attempts[r.steps.P5!.attempts.length - 1]
  const sum = (f: (r: RecRun) => number) => auto.reduce((n, r) => n + f(r), 0)
  const blocked = RUNS.reduce((n, r) => n + (r.steps.P5?.attempts ?? []).reduce((m, a) => m + a.writes.filter(w => !w.allowed).length, 0), 0)
  const human = RUNS.reduce((n, r) => n + (r.steps.P4?.cases.filter(c => c.by === 'human').length ?? 0), 0)
  const kpi: [string, string][] = [
    [`${sum(r => last(r).acceptance.passed)}/${sum(r => last(r).acceptance.total)}`, '인수 테스트'],
    [`${sum(r => last(r).regression.passed)}/${sum(r => last(r).regression.total)}`, '기존 회귀'],
    [`${sum(r => r.hidden?.passed ?? 0)}/${sum(r => r.hidden?.total ?? 0)}`, '숨은 테스트'],
    [`${blocked}건`, '테스트 수정 차단'],
    [`${human}건`, '사람이 추가한 케이스'],
    [`${SELFTEST.passed}/${SELFTEST.total}`, '자체 테스트'],
  ]
  return (
    <div className="x-page">
      <div className="x-kpis six">
        {kpi.map(([v, l]) => <div key={l} className="x-kpi"><b>{v}</b><span>{l}</span></div>)}
      </div>
      <div className="x-card">
        <table className="x-tbl">
          <thead><tr><th>요청</th><th>등급 AI → 최종</th><th>구현 ↔ 테스트</th><th>인수</th><th>회귀</th><th>숨은 테스트</th><th>결과</th></tr></thead>
          <tbody>
            {RUNS.map(r => {
              const a = r.steps.P5 ? last(r) : null
              const g = gradeOf(r)
              return (
                <tr key={r.issue.issue_id}>
                  <td><span className="mono">{r.issue.issue_id}</span> {r.issue.title}</td>
                  <td>{r.steps.P2 ? `${r.steps.P2.risk_ai} → ` : ''}<span className={`x-t t-${g.t}`}>{g.t}</span></td>
                  <td>{a ? `${r.steps.P5!.attempts.length}회` : '—'}</td>
                  <td>{a ? `${a.acceptance.passed}/${a.acceptance.total}` : '—'}</td>
                  <td>{a ? `${a.regression.passed}/${a.regression.total}` : '—'}</td>
                  <td>{r.hidden ? <b className={r.hidden.failed ? 'x-bad' : 'x-good'}>{r.hidden.passed}/{r.hidden.total}</b> : '—'}</td>
                  <td>{r.status === 'ready' ? '배포 준비' : r.status === 'human_only' ? '사람 처리' : '사람 개입'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="x-card">
        <div className="x-sec-h"><b>실제 사내 실험 요약</b><span className="x-tag rec">비공개 시스템 · 수치만</span></div>
        <div className="x-bars">
          {FIELD.map(f => (
            <div key={f.k}>
              <span>{f.k}</span>
              <div className="x-bar"><i style={{ width: `${f.p}%` }} /></div>
              <b>{f.v} · {f.p}%</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
