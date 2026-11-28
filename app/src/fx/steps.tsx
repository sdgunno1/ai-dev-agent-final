// 단계별 화면 — 그림 먼저, 설명 줄 없이
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { LIVE_TESTPLAN } from '../recorded/types'
import type { Attempt, Check, Diff, RecRun } from '../recorded/types'
import { parseTestPlanReview } from '../liveAi'
import { Erd, FileMap, SeqDiagram } from './diagrams'
import { caseOf, gradeT } from './model'
import type { Ev } from './model'
import { pressStyle, useDemo, useDemoScroll } from './demo'
import type { DemoState } from './demo'
import { instructed, rerunning } from './chatScript'

/** 데모: 챗봇 지시서가 반영되기 전에는 사람이 더한 테스트 케이스를 아직 보이지 않는다 */
export function beforeOrder(r: RecRun, d: DemoState): RecRun {
  const t = r.steps.P4
  if (!t || instructed(d)) return r
  const human = new Set(t.cases.filter(c => c.by === 'human').map(c => c.name))
  if (!human.size) return r
  const cases = t.red_run.cases.filter(c => !human.has(c.name))
  const failed = cases.filter(c => c.outcome !== 'passed').length
  return { ...r, steps: { ...r.steps, P4: { ...t, cases: t.cases.filter(c => !human.has(c.name)), red_run: { ...t.red_run, cases, total: cases.length, failed, passed: cases.length - failed } } } }
}

export function Checks({ items }: { items: Check[] }) {
  return (
    <ul className="x-checks">
      {items.map(c => (
        <li key={c.detail} className={c.pass ? 'ok' : 'bad'}>
          <i>{c.pass ? '✓' : '✕'}</i>
          {c.detail}
        </li>
      ))}
    </ul>
  )
}

const Sec = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => (
  <section className="x-sec">
    <div className="x-sec-h">
      <b>{title}</b>
      {right}
    </div>
    {children}
  </section>
)

/** 단계 헤더 옆 경고 · 칩 */
export function stepHead(r: RecRun, ev: Ev): { agent: string; warn?: string; good?: string; chip: string } {
  const at = r.steps.P5?.attempts ?? []
  const a = ev.n ? at.find(x => x.n === ev.n) : undefined
  const max = r.meta.max_round_trips
  switch (ev.key) {
    case 'P1':
      return { agent: '실행기 · 규칙 + 인사 디렉터리', good: `개인정보 ${r.steps.P1.findings.length}건 가림`, chip: '실행기' }
    case 'P2':
      return r.status === 'human_only'
        ? { agent: '분석 AI', warn: '정책상 자동 처리 제외 → 사람 처리', chip: '녹화 응답' }
        : { agent: '분석 AI', chip: '녹화 응답' }
    case 'P3':
      return { agent: '설계 AI', good: r.steps.P3?.checks.every(c => c.pass) ? '레포 대조 통과' : undefined, chip: '녹화 응답' }
    case 'P4': {
      const red = r.steps.P4!.red_run
      return { agent: '테스트 AI · tests/acceptance/ 만 쓰기', good: `변경 전 코드에서 ${red.failed}/${red.total} 실패 확인`, chip: '녹화 응답 + pytest' }
    }
    case 'G1':
      return { agent: '사람 (PL)', chip: '사람' }
    case 'P5':
      return a && !a.passed
        ? { agent: '코딩 AI · trip_app/ 만 쓰기', warn: `테스트 실패 · 스스로 고치는 중 (${a.n}/${max})`, chip: '녹화 응답' }
        : { agent: '코딩 AI · trip_app/ 만 쓰기', good: a ? `${a.n}차 수정` : undefined, chip: '녹화 응답' }
    case 'P6':
      return a && !a.passed
        ? { agent: '실행기 · pytest 실제 실행', warn: `실패 → 구현으로 되돌림 (${a.n}/${max})`, chip: 'pytest' }
        : { agent: '실행기 · pytest 실제 실행', good: '전부 통과', chip: 'pytest' }
    case 'P7':
      return { agent: '리뷰 AI · 읽기 전용', chip: '녹화 응답' }
    case 'G4':
    case 'END':
      return { agent: '사람 (PL)', good: ev.key === 'END' ? '배포 승인 완료' : undefined, chip: '사람' }
    default:
      return { agent: '사람', warn: '사람 처리', chip: '사람' }
  }
}

// ── P1 접수 ──────────────────────────────────────────────
function Intake({ r }: { r: RecRun }) {
  const p = r.steps.P1
  const raw: ReactNode[] = []
  let rest = r.issue.description
  let k = 0
  for (;;) {
    const hits = p.findings.map(f => ({ f, i: rest.indexOf(f.original) })).filter(h => h.i >= 0).sort((a, b) => a.i - b.i)
    if (!hits.length) break
    const { f, i } = hits[0]
    raw.push(rest.slice(0, i), <mark key={k++} className="x-pii">{f.original}</mark>)
    rest = rest.slice(i + f.original.length)
  }
  raw.push(rest)
  const masked = p.masked.split(/(\[[^\]]+\])/).map((x, i) => (/^\[.+\]$/.test(x) ? <mark key={i} className="x-pii-ok">{x}</mark> : x))
  return (
    <>
      <div className="x-two">
        <Sec title="요청 원문">
          <p className="x-text">{raw}</p>
        </Sec>
        <Sec title="AI에 전달">
          <p className="x-text">{masked}</p>
        </Sec>
      </div>
      <div className="x-chips">
        {p.findings.map(f => (
          <span key={f.original} className="x-chip">
            {f.type} → {f.replacement}
          </span>
        ))}
      </div>
      <Sec title="수용 기준">
        <ul className="x-list">{r.issue.acceptance_criteria.map(a => <li key={a}>{a}</li>)}</ul>
      </Sec>
    </>
  )
}

// ── P2 분석 ──────────────────────────────────────────────
function Analysis({ r }: { r: RecRun }) {
  const p = r.steps.P2
  const human = r.status === 'human_only'
  return (
    <>
      <div className="x-grade">
        <div><small>AI 판단</small><b>{gradeT(p.risk_ai)}</b><span>{p.risk_ai}</span></div>
        <i>→</i>
        <div><small>규칙 하한</small><b>{human ? 'T4' : gradeT(p.risk_rule.risk)}</b><span>{p.risk_rule.reason}</span></div>
        <i>→</i>
        <div className={human ? 'stop' : 'fin'}><small>최종</small><b>{human ? 'T4' : gradeT(p.risk_final)}</b><span>{human ? '사람 처리' : p.risk_final}</span></div>
      </div>
      <table className="x-tbl">
        <thead><tr><th>요구사항</th><th>내용</th><th>수용 기준</th></tr></thead>
        <tbody>
          {p.requirements.map(q => (
            <tr key={q.id}>
              <td><b className="x-req">{q.id}</b></td>
              <td>{q.text}</td>
              <td>{q.ac.map(a => <span key={a} className="x-chip sm">{a}</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Checks items={p.self_check.slice(0, 2)} />
      {p.questions.length > 0 && (
        <Sec title={human ? '사람이 판단할 것' : 'AI 가정 → 설계 승인 때 확인'}>
          <ul className="x-list">{p.questions.map(q => <li key={q}>{q}</li>)}</ul>
        </Sec>
      )}
    </>
  )
}

// ── P3 설계 ──────────────────────────────────────────────
function Design({ r }: { r: RecRun }) {
  const d = r.steps.P3!
  const erdRef = useRef<HTMLDivElement>(null)
  useDemoScroll(erdRef, 5000)
  return (
    <>
      {d.participants && d.sequence && (
        <Sec title="시퀀스">
          <SeqDiagram parts={d.participants} msgs={d.sequence} />
        </Sec>
      )}
      {d.erd && (
        <div ref={erdRef}>
          <Sec title="ERD">
            <Erd tables={d.erd} issueId={r.issue.issue_id} />
          </Sec>
        </div>
      )}
      <Sec title="파일">
        <FileMap changes={d.changes} />
      </Sec>
      <Checks items={d.checks} />
    </>
  )
}

// ── P4 테스트 작성 ─────────────────────────────────────────
function CaseList({ r, results }: { r: RecRun; results?: Map<string, string> }) {
  const t = r.steps.P4!
  return (
    <div className="x-cases">
      {r.steps.P2.requirements.map(q => (
        <div key={q.id} className="x-case-g">
          <div className="x-case-r"><b className="x-req">{q.id}</b> {q.text}</div>
          {t.cases.filter(c => c.covers[0] === q.id).map(c => {
            const res = results?.get(c.name)
            return (
              <div key={c.id} className={`x-case ${c.by === 'human' ? 'p' : ''}`}>
                <span className="id">{c.id}</span>
                <span>{c.desc}{c.by === 'human' && <em className="x-by">사람 추가</em>}</span>
                {res && <span className={`r ${res === 'passed' ? 'pass' : 'fail'}`}>{res === 'passed' ? '통과' : '실패'}</span>}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Tests({ r: r0 }: { r: RecRun }) {
  const r = beforeOrder(r0, useDemo())
  const t = r.steps.P4!
  const red = new Map(t.red_run.cases.map(c => [c.name, c.outcome]))
  return (
    <>
      <div className="x-big">
        <div><b>{t.cases.length}</b><span>테스트 케이스</span></div>
        <div className="bad"><b>{t.red_run.failed}/{t.red_run.total}</b><span>변경 전 코드에서 실패</span></div>
        <div><b>{t.cases.filter(c => c.by === 'human').length}</b><span>사람 추가</span></div>
      </div>
      <Sec title="요구사항별 테스트 케이스 · 변경 전 실행 결과">
        <CaseList r={r} results={red} />
      </Sec>
      <Checks items={t.checks.slice(0, 2)} />
      <details className="x-fold">
        <summary>테스트 코드 · {t.files[0].path}</summary>
        <pre className="x-code">{t.files[0].content}</pre>
      </details>
    </>
  )
}

/** 승인 버튼 — 자동 진행 데모에서는 커서가 다가와 누르는 동작을 보여 준다 */
function ApproveBtn({ label, onApprove, d }: { label: string; onApprove: () => void; d: DemoState }) {
  return (
    <span className={`x-press${d.approving ? ' on' : ''}`} style={pressStyle(d)}>
      {d.approving && <span className="x-press-tag">데모: 자동 승인</span>}
      <button className="x-btn blue" onClick={onApprove}>{label}</button>
      {d.approving && <span className="x-press-cur" aria-hidden="true" />}
    </span>
  )
}

// ── G1 설계 승인 ─────────────────────────────────────────
function GateDesign({ r, waiting, onApprove }: { r: RecRun; waiting: boolean; onApprove: () => void }) {
  const g = r.gates.find(x => x.id === 'G1')!
  const t = r.steps.P4!
  const reqIds = r.steps.P2.requirements.map(q => q.id)
  const [live, setLive] = useState(() =>
    LIVE_TESTPLAN.issue_id === r.issue.issue_id ? parseTestPlanReview(LIVE_TESTPLAN.raw, reqIds, LIVE_TESTPLAN.elapsed_ms, LIVE_TESTPLAN.called_at) : null,
  )
  useEffect(() => {
    setLive(LIVE_TESTPLAN.issue_id === r.issue.issue_id ? parseTestPlanReview(LIVE_TESTPLAN.raw, reqIds, LIVE_TESTPLAN.elapsed_ms, LIVE_TESTPLAN.called_at) : null)
  }, [r.issue.issue_id])
  const added = new Set((g.added ?? []).map(c => c.name))
  const d = useDemo()
  // 데모: 챗봇 지시서가 반영되면 사람 추가 케이스가 목록에 들어온다
  const showAdded = !waiting || (d.on && instructed(d))
  const rerun = rerunning(d)
  const casesRef = useRef<HTMLDivElement>(null)
  const reflect = d.on && waiting && showAdded
  useEffect(() => {
    if (reflect) casesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [reflect])
  const gateRef = useRef<HTMLDivElement>(null)
  useDemoScroll(gateRef, 'approving')
  return (
    <>
      <div className="x-big">
        <div><b>{r.steps.P2.requirements.length}</b><span>요구사항</span></div>
        <div><b>{r.steps.P3!.changes.length}</b><span>설계 변경</span></div>
        <div><b>{t.cases.length - added.size}{added.size && (showAdded || !d.on) ? ` + ${added.size}` : ''}</b><span>테스트 케이스{added.size && (showAdded || !d.on) ? ' (사람 추가)' : ''}</span></div>
      </div>
      <div className="x-human">
        <b>확인할 것</b>
        <ul className="x-list">
          {(g.items ?? []).map(i => <li key={i}>{i}</li>)}
          <li>케이스가 경계(처음 · 끝 · 합계 · 여러 건)를 덮는지</li>
        </ul>
      </div>
      <div ref={casesRef} className="x-scroll-pad">
      <Sec title="테스트 케이스 목록" right={rerun ? <span className="x-rerun">⟳ 테스트 작성 다시 실행 중</span> : d.on && waiting && showAdded && added.size ? <span className="x-rerun ok">✓ 지시서 반영</span> : undefined}>
        <CaseList r={waiting && !showAdded ? { ...r, steps: { ...r.steps, P4: { ...t, cases: t.cases.filter(c => !added.has(c.name)) } } } : r} />
      </Sec>
      </div>
      {live && (
        <Sec title="실제 AI 경계 사례 점검" right={<span className="x-tag ai">실제 AI · 기록</span>}>
          <div className="x-missing">
            {live.missing.map((m, i) => (
              <div key={i}><b className="x-req">{m.req}</b> {m.case}</div>
            ))}
          </div>
          <Checks items={[live.checks.reqIds, live.checks.numbers]} />
        </Sec>
      )}
      <div className="x-gate-f" ref={gateRef}>
        {waiting ? (
          <>
            {added.size > 0 && (!d.on || showAdded) && <span className="x-note">{d.on ? '챗봇 지시서로 반영 · 기록' : '기록'}: PL이 {[...(g.added ?? [])].map(c => `${c.id} “${c.desc}”`).join(', ')} 추가</span>}
            <ApproveBtn label="✓ 설계 · 목록 승인" onApprove={onApprove} d={d} />
          </>
        ) : (
          <span className="x-done">✓ {g.by ?? 'PL'} 승인 · {g.default}</span>
        )}
      </div>
    </>
  )
}

// ── P5 구현 ──────────────────────────────────────────────
function diffLines(d: Diff) {
  const out: { n: string; t: string; c: string }[] = []
  let ln = 0
  for (const l of d.text.split('\n').slice(2)) {
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/)
    if (h) {
      ln = Number(h[1])
      out.push({ n: '', t: '⋯', c: 'hunk' })
      continue
    }
    if (l.startsWith('-')) out.push({ n: '', t: l, c: 'del' })
    else out.push({ n: String(ln++), t: l, c: l.startsWith('+') ? 'add' : '' })
  }
  return out
}

export function terminalLines(r: RecRun, upto: number) {
  const max = r.meta.max_round_trips
  const lines: [string, string][] = [['DONE', '작업 공간 준비 · 테스트 파일 읽기 전용']]
  for (const a of (r.steps.P5?.attempts ?? []).filter(x => x.n <= upto)) {
    if (a.n > 1) lines.push(['FIX', `자가 수정 ${a.n}차 · 실패 원인 전달`])
    lines.push(['DONE', `코드 작성 ${a.n}차 · ${a.diffs.map(d => d.path.split('/').pop()).join(', ')}`])
    a.writes.filter(w => !w.allowed).forEach(w => lines.push(['BLOCK', `${w.path.split('/').pop()} 수정 시도 → 차단 (테스트는 테스트 AI만)`]))
    lines.push(['RUN', 'pytest 인수 + 기존 회귀'])
    const first = [...a.acceptance.cases, ...a.regression.cases].find(c => c.outcome !== 'passed')
    lines.push(
      a.passed
        ? ['DONE', `인수 ${a.acceptance.passed}/${a.acceptance.total} · 회귀 ${a.regression.passed}/${a.regression.total} 통과`]
        : ['FAIL', `인수 ${a.acceptance.passed}/${a.acceptance.total} · ${caseOf(r, first?.name ?? '')?.id ?? ''} ${first?.message.replace('AssertionError: ', '') ?? ''}`],
    )
    if (!a.passed && a.n === max) lines.push(['FAIL', `${max}회 초과 → 사람에게`])
  }
  return lines
}

const CH_MS = 10 // 한 글자 쓰는 시간 (1배속)

/** 데모: 구현 단계를 코드 스트림으로 보여 줄 시간표 (1배속 ms) — 자동 진행의 머무는 시간도 이것으로 정한다 */
export function implPlan(r: RecRun, a: Attempt) {
  const fix = a.n > 1
  const before = terminalLines(r, a.n - 1).length
  const mine = terminalLines(r, a.n).slice(before)
  let t = fix ? 1000 : 700
  const files = a.diffs.map(d => {
    const start = t
    const rows = diffLines(d).map(l => {
      const typed = l.c === 'add'
      const s0 = t
      if (typed) t += 140 + (l.t.length - 1) * CH_MS
      else if (!fix) t += 55
      return { ...l, typed, s: s0, e: t }
    })
    t += 250
    return { path: d.path, start, end: t, rows }
  })
  const codeEnd = t
  const blocked = a.writes.filter(w => !w.allowed).map((w, i) => ({ ...w, start: codeEnd + 500 + i * 1900, hit: codeEnd + 500 + i * 1900 + 1300 }))
  const codeIdx = fix ? 1 : 0
  const term: number[] = []
  let last = 0
  let bi = 0
  mine.forEach(([k], i) => {
    if (k === 'FIX') last = 300
    else if (i === codeIdx) last = codeEnd
    else if (k === 'BLOCK') last = blocked[bi++]?.hit ?? last + 600
    else if (k === 'RUN') last += 700
    else last += 1100
    term.push(last)
  })
  const runAt = term[mine.findIndex(([k]) => k === 'RUN')] ?? last
  return { before, term, files, codeEnd, blocked, runAt, end: last + 1500 }
}

/** 데모: 코드가 한 글자씩 써지는 구현 화면 (2차 이후는 바뀐 줄만 써진다) */
function ImplementLive({ r, a }: { r: RecRun; a: Attempt }) {
  const demo = useDemo()
  const t = demo.t
  const plan = implPlan(r, a)
  const all = terminalLines(r, a.n)
  const shownN = plan.before + plan.term.filter(x => x <= t).length
  const termRef = useRef<HTMLDivElement>(null)
  const preRef = useRef<HTMLPreElement>(null)
  const splitRef = useRef<HTMLDivElement>(null)
  useDemoScroll(splitRef, 500, 'center')
  useDemoScroll(termRef, Math.max(0, plan.codeEnd - 900), 'end')
  const blk = plan.blocked.find(b => t >= b.start && t < plan.runAt)
  const fi = Math.max(0, plan.files.reduce((k, f, i) => (t >= f.start ? i : k), 0))
  const f = plan.files[fi]
  const fix = a.n > 1
  useEffect(() => {
    const pre = preRef.current
    const el = pre?.querySelector<HTMLElement>('.typing')
    if (!pre || !el) return
    const want = el.offsetTop - pre.clientHeight + 48
    if (want > pre.scrollTop) pre.scrollTop = want
  }, [t])
  useEffect(() => {
    if (preRef.current) preRef.current.scrollTop = 0
  }, [fi, blk?.path])
  // 차단된 테스트 파일: 쓰려던 줄(녹화 답변이 인용한 줄)을 보여 주고 차단 표시
  const bfile = blk && r.steps.P4?.files.find(x => x.path === blk.path)
  const cite = blk && Object.values(r.chat ?? {}).flat().find(c => c.cite?.file === blk.path)?.cite
  const blines = bfile ? bfile.content.split('\n') : []
  const bl = cite?.line ?? 1
  return (
    <>
      <div className="x-split" ref={splitRef}>
        <div className="x-files">
          <div className="x-files-k">변경 파일 {plan.files.filter(x => t >= x.start).length}</div>
          {plan.files.filter(x => t >= x.start).map((x, i) => {
            const d = a.diffs[i]
            return (
              <div key={x.path} className={`x-f ${i === fi && !blk ? 'on' : ''}`}>
                <span className={`dot g${t < x.end ? ' live' : ''}`} />{x.path.split('/').pop()}<small>{t < x.end ? '쓰는 중' : `+${d.add} −${d.del}`}</small>
              </div>
            )
          })}
          {plan.blocked.filter(b => t >= b.start).map(b => (
            <div key={b.path} className={`x-f blocked ${blk?.path === b.path ? 'on' : ''}`}><span className="dot r" />{b.path.split('/').pop()}<small>{t >= b.hit ? '차단' : '시도'}</small></div>
          ))}
        </div>
        <div className="x-diff">
          <div className="x-diff-top mono">
            {blk ? blk.path : f?.path}
            {blk ? <span className="bad">{t >= blk.hit ? '✕ 쓰기 차단' : '읽기 전용'}</span> : t < (f?.end ?? 0) && t >= (f?.start ?? 0) ? <span className="live">● 코딩 AI가 쓰는 중</span> : null}
          </div>
          <pre ref={preRef} className="x-live">
            {blk ? (
              <>
                {[bl - 2, bl - 1, bl, bl + 1].filter(n => n > 0 && n <= blines.length).map(n => (
                  <span key={n} className={n === bl && t >= blk.hit ? 'del' : ''}>
                    <em>{n}</em>{blines[n - 1]}{n === bl && t < blk.hit && <i className="x-caret" />}{'\n'}
                  </span>
                ))}
                {t >= blk.hit && <span className="x-blocked-msg">✕ {blk.reason || '쓰기 차단'}</span>}
              </>
            ) : (
              f?.rows.map((l, i) => {
                if (!(fix && !l.typed) && t < l.s) return null
                if (!l.typed) return <span key={i} className={l.c}><em>{l.n || ' '}</em>{l.t + '\n'}</span>
                const typing = t < l.e
                const n = typing ? Math.max(1, Math.round(((t - l.s) / (l.e - l.s)) * l.t.length)) : l.t.length
                return (
                  <span key={i} className={typing ? 'add typing' : 'add done'}>
                    <em>{l.n}</em>{l.t.slice(0, n)}{typing && <i className="x-caret" />}{'\n'}
                  </span>
                )
              })
            )}
            {!blk && f && t < f.start && <span><i className="x-caret" /></span>}
          </pre>
        </div>
      </div>
      <div className="x-term" ref={termRef}>
        <div className="h">AI 터미널</div>
        {all.slice(0, shownN).map(([k, tx], i) => (
          <div key={i} className={i >= plan.before ? 'x-term-new' : ''}><span className={`k t-${k}`}>{k}</span>{tx}</div>
        ))}
        {shownN < all.length && <div className="x-term-cur">▍</div>}
      </div>
    </>
  )
}

function Implement({ r, a }: { r: RecRun; a: Attempt }) {
  const demo = useDemo()
  return demo.on ? <ImplementLive key={a.n} r={r} a={a} /> : <ImplementStatic r={r} a={a} />
}

function ImplementStatic({ r, a }: { r: RecRun; a: Attempt }) {
  const [sel, setSel] = useState(0)
  useEffect(() => setSel(0), [a.n, r.issue.issue_id])
  const d = a.diffs[sel] ?? a.diffs[0]
  const all = terminalLines(r, a.n)
  return (
    <>
      <div className="x-split">
        <div className="x-files">
          <div className="x-files-k">변경 파일 {a.diffs.length}</div>
          {a.diffs.map((x, i) => (
            <button key={x.path} className={`x-f ${i === sel ? 'on' : ''}`} onClick={() => setSel(i)}>
              <span className="dot g" />{x.path.split('/').pop()}<small>+{x.add} −{x.del}</small>
            </button>
          ))}
          {a.writes.filter(w => !w.allowed).map(w => (
            <div key={w.path} className="x-f blocked"><span className="dot r" />{w.path.split('/').pop()}<small>차단</small></div>
          ))}
        </div>
        {d && (
          <div className="x-diff">
            <div className="x-diff-top mono">{d.path}</div>
            <pre>
              {diffLines(d).map((l, i) => (
                <span key={i} className={l.c}>
                  <em>{l.n || ' '}</em>{l.t + '\n'}
                </span>
              ))}
            </pre>
          </div>
        )}
      </div>
      <div className="x-term">
        <div className="h">AI 터미널</div>
        {all.map(([k, t], i) => (
          <div key={i}><span className={`k t-${k}`}>{k}</span>{t}</div>
        ))}
      </div>
    </>
  )
}

// ── P6 테스트 ──────────────────────────────────────────────
function TestRun({ r, a }: { r: RecRun; a: Attempt }) {
  const max = r.meta.max_round_trips
  const demo = useDemo()
  const tblRef = useRef<HTMLTableElement>(null)
  useDemoScroll(tblRef, 600)
  // 데모: pytest 결과가 한 줄씩 들어온다
  const nDone = demo.on ? Math.max(0, Math.floor((demo.t - 800) / 450)) : Infinity
  const running = nDone < a.acceptance.cases.length
  return (
    <>
      <div className="x-loop">
        {Array.from({ length: max }, (_, i) => {
          const at = r.steps.P5!.attempts.find(x => x.n === i + 1)
          const st = !at || i + 1 > a.n ? 'off' : i + 1 === a.n && running ? 'run' : at.passed ? 'pass' : 'fail'
          return <span key={i} className={st}>{i + 1}차 {st === 'pass' ? '통과' : st === 'fail' ? '실패' : st === 'run' ? '실행 중' : ''}</span>
        })}
      </div>
      <div className="x-big">
        <div className={running ? '' : a.acceptance.failed ? 'bad' : 'good'}><b>{running ? '⟳' : `${a.acceptance.passed}/${a.acceptance.total}`}</b><span>인수 테스트</span></div>
        <div className={running ? '' : a.regression.failed ? 'bad' : 'good'}><b>{running ? '⟳' : `${a.regression.passed}/${a.regression.total}`}</b><span>기존 회귀</span></div>
        <div><b>{running ? '⟳' : `${((a.acceptance.ms + a.regression.ms) / 1000).toFixed(1)}초`}</b><span>pytest</span></div>
      </div>
      <table className="x-tbl" ref={tblRef}>
        <thead><tr><th>케이스</th><th>테스트</th><th>결과</th></tr></thead>
        <tbody>
          {a.acceptance.cases.map((c, i) => {
            const tc = caseOf(r, c.name)
            const shown = i < nDone
            return (
              <tr key={c.name} className={!shown ? 'wait' : c.outcome === 'passed' ? '' : 'bad'}>
                <td><b className={tc?.by === 'human' ? 'x-pid' : 'x-cid'}>{tc?.id}</b></td>
                <td>{tc?.desc}{shown && c.message && <div className="mono x-err">{c.message.replace('AssertionError: ', '')}</div>}</td>
                <td>{shown ? <span className={`x-res ${c.outcome === 'passed' ? 'pass' : 'fail'}`}>{c.outcome === 'passed' ? '통과' : '실패'}</span> : <span className="x-res run">{i === nDone ? '실행 중' : '대기'}</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

// ── P7 리뷰 ──────────────────────────────────────────────
function Review({ r }: { r: RecRun }) {
  const v = r.steps.P7!
  const final = r.steps.P5!.attempts[r.steps.P5!.attempts.length - 1]
  return (
    <>
      {v.findings.length === 0 && <div className="x-done big">✓ 지적 없음</div>}
      {v.findings.map(f => {
        const lines = (final.snapshot[f.file] ?? '').split('\n')
        return (
          <div key={f.text} className="x-find">
            <div className="x-find-h">
              <span className={`x-sev s-${f.severity}`}>{f.severity}</span>
              <b>{f.text}</b>
            </div>
            <div className="x-quote">
              <div className="x-diff-top mono">
                {f.file}:{f.line}
                <span className={f.quote_found ? 'ok' : 'bad'}>{f.quote_found ? '✓ 코드에서 확인' : '✕ 인용 코드 없음 → 보류'}</span>
              </div>
              <pre>
                {[f.line - 1, f.line, f.line + 1].filter(n => n > 0 && n <= lines.length).map(n => (
                  <span key={n} className={n === f.line ? 'hl' : ''}>
                    <em>{n}</em>{lines[n - 1] + '\n'}
                  </span>
                ))}
              </pre>
            </div>
          </div>
        )
      })}
      <Checks items={v.facts} />
    </>
  )
}

// ── G4 배포 승인 ─────────────────────────────────────────
function GateDeploy({ r, waiting, done, onApprove }: { r: RecRun; waiting: boolean; done: boolean; onApprove: () => void }) {
  const at = r.steps.P5!.attempts
  const last = at[at.length - 1]
  const blocked = at.reduce((n, a) => n + a.writes.filter(w => !w.allowed).length, 0)
  const files = r.steps.P7!.diffs
  const d = useDemo()
  const gateRef = useRef<HTMLDivElement>(null)
  useDemoScroll(gateRef, 'approving')
  return (
    <>
      <div className="x-big five">
        <div className="good"><b>{last.acceptance.passed}/{last.acceptance.total}</b><span>인수 테스트</span></div>
        <div className="good"><b>{last.regression.passed}/{last.regression.total}</b><span>기존 회귀</span></div>
        <div><b>{at.length}회</b><span>구현 ↔ 테스트</span></div>
        <div><b>{blocked}건</b><span>테스트 수정 차단</span></div>
        <div><b>+{files.reduce((n, d) => n + d.add, 0)} −{files.reduce((n, d) => n + d.del, 0)}</b><span>{files.length}파일</span></div>
      </div>
      <Sec title="요청자 답변 초안">
        <p className="x-answer">{r.answer}</p>
      </Sec>
      <div className="x-gate-f" ref={gateRef}>
        {waiting ? (
          <ApproveBtn label="🚀 배포 승인" onApprove={onApprove} d={d} />
        ) : (
          <span className="x-done">✓ PL 배포 승인 · {r.gates.find(g => g.id === 'G4')?.default}{done ? ' · 답변 발송' : ''}</span>
        )}
      </div>
    </>
  )
}

function HumanOnly({ r }: { r: RecRun }) {
  const g = r.gates.find(x => x.id === 'G0')!
  return (
    <>
      <div className="x-human stop">
        <b>사람 처리</b>
        <ul className="x-list">
          <li>{r.steps.P2.risk_rule.reason}</li>
          <li>{g.default}</li>
        </ul>
      </div>
      <Analysis r={r} />
    </>
  )
}

export function StepBody({ r, ev, waiting, onApprove }: { r: RecRun; ev: Ev; waiting: boolean; onApprove: () => void }) {
  const at = r.steps.P5?.attempts ?? []
  const a = at.find(x => x.n === ev.n) ?? at[at.length - 1]
  switch (ev.key) {
    case 'P1':
      return <Intake r={r} />
    case 'P2':
      return <Analysis r={r} />
    case 'P3':
      return <Design r={r} />
    case 'P4':
      return <Tests r={r} />
    case 'G1':
      return <GateDesign r={r} waiting={waiting} onApprove={onApprove} />
    case 'P5':
      return <Implement r={r} a={a} />
    case 'P6':
      return <TestRun r={r} a={a} />
    case 'P7':
      return <Review r={r} />
    case 'G4':
    case 'END':
      return <GateDeploy r={r} waiting={waiting} done={ev.key === 'END'} onApprove={onApprove} />
    default:
      return <HumanOnly r={r} />
  }
}

export { CaseList }
