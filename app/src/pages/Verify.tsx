// (기말) 실행 검증 — 샘플 출장 모듈에 실제로 돌린 공정 기록을 단계별로 재생한다.
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Badge, Card, Icon, PageHead, RiskBadge } from '../ui'
import { LIVE_TESTPLAN, RUNS } from '../recorded/types'
import type { Attempt, Check, Diff, PyRun, RecRun } from '../recorded/types'
import { parseTestPlanReview, runTestPlanReview } from '../liveAi'
import type { TestPlanReview } from '../liveAi'

type Key = 'P1' | 'P2' | 'P3' | 'P4' | 'G1' | 'P5' | 'P6' | 'P7' | 'G4' | 'G0' | 'G5' | 'END'
interface Ev { key: Key; n?: number }

const NODES: { key: Key; label: string; actor: string }[] = [
  { key: 'P1', label: '접수 · 마스킹', actor: '실행기' },
  { key: 'P2', label: '분석 · 등급', actor: '분석 AI' },
  { key: 'P3', label: '설계 · 추적', actor: '설계 AI' },
  { key: 'P4', label: '인수 테스트', actor: '테스트 AI' },
  { key: 'G1', label: '설계 · 테스트 승인', actor: '사람' },
  { key: 'P5', label: '코딩', actor: '코딩 AI' },
  { key: 'P6', label: '검사', actor: '실행기' },
  { key: 'P7', label: '리뷰', actor: '리뷰 AI' },
  { key: 'G4', label: '배포 승인', actor: '사람' },
]

const HINT: Record<string, string> = {
  'ISSUE-1051': '대표 · 코딩 AI의 테스트 수정 차단 + 검사 실패 → 되돌림 1회 → 통과',
  'ISSUE-1052': '버그 · 한 번에 통과',
  'ISSUE-1053': '위험 등급 상향(AI 보통 → 규칙 높음) · 숨은 테스트 1건 실패',
  'ISSUE-1054': '삭제 · 권한 변경 → 자동 처리 제외, 사람에게 이관',
}

function eventsOf(r: RecRun): Ev[] {
  const ev: Ev[] = [{ key: 'P1' }, { key: 'P2' }]
  if (r.status === 'human_only') return [...ev, { key: 'G0' }]
  ev.push({ key: 'P3' }, { key: 'P4' }, { key: 'G1' })
  r.steps.P5?.attempts.forEach(a => ev.push({ key: 'P5', n: a.n }, { key: 'P6', n: a.n }))
  if (r.status === 'escalated') return [...ev, { key: 'G5' }]
  return [...ev, { key: 'P7' }, { key: 'G4' }, { key: 'END' }]
}

const isGate = (k: Key) => k === 'G1' || k === 'G4'

export default function Verify() {
  const [id, setId] = useState(RUNS[0].issue.issue_id)
  const run = RUNS.find(r => r.issue.issue_id === id)!
  const events = useMemo(() => eventsOf(run), [run])
  const [pos, setPos] = useState(1) // 공개된 이벤트 수
  const [sel, setSel] = useState(0) // 보고 있는 이벤트 index
  const [approved, setApproved] = useState<Set<number>>(new Set())
  const [auto, setAuto] = useState(false)

  const reset = (next = id) => {
    setId(next)
    setPos(1)
    setSel(0)
    setApproved(new Set())
    setAuto(false)
  }
  const cur = events[pos - 1]
  const blocked = isGate(cur.key) && !approved.has(pos - 1)
  const finished = pos >= events.length
  const next = () => {
    if (blocked || finished) return
    setPos(p => p + 1)
    setSel(pos)
  }
  useEffect(() => {
    if (!auto) return
    if (blocked || finished) {
      setAuto(false)
      return
    }
    const t = setTimeout(next, 900)
    return () => clearTimeout(t)
  })
  const approve = () => {
    setApproved(s => new Set(s).add(pos - 1))
    if (pos < events.length) {
      setPos(p => p + 1)
      setSel(pos)
    }
  }

  const shown = events.slice(0, pos)
  const nodeState = (k: Key) => {
    const idx = shown.map(e => e.key).lastIndexOf(k)
    if (idx < 0) return { state: 'off', idx }
    if (idx === pos - 1 && !finished) return { state: isGate(k) && blocked ? 'wait' : 'now', idx }
    if (k === 'P6') {
      const a = run.steps.P5!.attempts.find(x => x.n === shown[idx].n)
      if (a && !a.passed && idx < pos - 1) return { state: 'back', idx }
    }
    return { state: 'done', idx }
  }
  const view = events[sel]

  return (
    <div className="page vf">
      <PageHead
        title="실행 검증"
        sub="샘플 출장 모듈(Python)에 역할별 AI · 실행기 · 사람이 실제로 진행한 공정 기록을 단계별로 재생합니다."
        right={<Badge tone="blue">기록 재생 · 테스트 실행은 실제 결과</Badge>}
      />

      <div className="vf-issues">
        {RUNS.map(r => (
          <button key={r.issue.issue_id} className={`vf-issue ${r.issue.issue_id === id ? 'on' : ''}`} onClick={() => reset(r.issue.issue_id)}>
            <span className="vf-issue-h">
              <span className="mono">{r.issue.issue_id}</span>
              <RiskBadge risk={r.steps.P2.risk_final} />
            </span>
            <b>{r.issue.title}</b>
            <small>{HINT[r.issue.issue_id]}</small>
          </button>
        ))}
      </div>

      <nav className="vf-flow" aria-label="공정 단계">
        {NODES.map((n, k) => {
          const st = nodeState(n.key)
          const tries = n.key === 'P5' || n.key === 'P6' ? shown.filter(e => e.key === n.key).length : 0
          const stop = run.status === 'human_only' && n.key === 'P3'
          return (
            <button key={n.key} className={`vf-node s-${stop ? 'stop' : st.state} ${view.key === n.key ? 'on' : ''}`} disabled={st.idx < 0} onClick={() => setSel(st.idx)}>
              <span className="vf-dot">{st.state === 'done' ? <Icon name="check" className="ico-xs" /> : k + 1}</span>
              <span className="vf-lab">
                <b>{n.label}</b>
                <small>{stop ? '사람 이관' : n.actor}{tries > 1 ? ` · ${tries}회` : ''}</small>
              </span>
            </button>
          )
        })}
      </nav>

      <div className="vf-ctrl">
        <button className="btn primary" onClick={next} disabled={blocked || finished}>
          <Icon name="skip" className="ico-s" /> 다음 단계
        </button>
        <button className="btn" onClick={() => setAuto(a => !a)} disabled={blocked || finished}>
          <Icon name={auto ? 'pause' : 'play'} className="ico-s" /> {auto ? '멈춤' : '자동 재생'}
        </button>
        <button className="btn quiet" onClick={() => reset()}>
          <Icon name="reset" className="ico-s" /> 처음부터
        </button>
        <span className="spacer" />
        <span className="muted small">
          {finished ? '공정 기록 끝' : blocked ? '사람 승인 대기 — 아래에서 승인' : `${pos}/${events.length} 단계 공개`}
        </span>
      </div>

      <StepView run={run} ev={view} waiting={sel === pos - 1 && blocked} onApprove={approve} />

      <div className="vf-two">
        <Card title="실행 기록">
          <ol className="vf-log">
            {visibleLog(run, events, pos)
              .map((t, k) => (
                <li key={k} className={`lv-${t.level}`}>
                  <span className="mono">{t.step}</span>
                  <b>{t.actor}</b>
                  <span>{t.note}</span>
                </li>
              ))}
          </ol>
        </Card>
        <Card title="역할별 쓰기 권한">
          <table className="tbl">
            <thead>
              <tr><th>역할</th><th>쓸 수 있는 곳</th><th>테스트 파일</th></tr>
            </thead>
            <tbody>
              {Object.entries(run.meta.roles).map(([k, r]) => (
                <tr key={k}>
                  <td className="strong">{r.label}</td>
                  <td className="mono">{r.write.join(', ') || '없음 (읽기 전용)'}</td>
                  <td>{k === 'test_writer' ? <Badge tone="blue">작성</Badge> : <Badge tone="gray">읽기만</Badge>}</td>
                </tr>
              ))}
              <tr>
                <td className="strong">실행기</td>
                <td>pytest 실행 · 결과 판정 · 해시 대조</td>
                <td><Badge tone="gray">실행만</Badge></td>
              </tr>
            </tbody>
          </table>
          <p className="hint">AI 단계 응답: {run.meta.ai_mode} · 기록 {run.meta.recorded_at.slice(0, 16).replace('T', ' ')} · Python {run.meta.python}</p>
        </Card>
      </div>
    </div>
  )
}

/** 실행 기록 중 지금까지 공개된 단계의 줄만 (승인 줄은 승인한 뒤에) */
function visibleLog(run: RecRun, events: Ev[], pos: number) {
  let n = 0
  return run.timeline.filter(t => {
    if (t.step === 'P5' && t.actor === '코딩 AI') n++
    const idx = events.findIndex(e => e.key === t.step && (t.step === 'P5' || t.step === 'P6' ? e.n === n : true))
    if (idx < 0) return false
    return t.step === 'G1' || t.step === 'G4' ? idx < pos - 1 : idx < pos
  })
}

// ── 단계별 화면 ────────────────────────────────────────────
function StepView({ run, ev, waiting, onApprove }: { run: RecRun; ev: Ev; waiting: boolean; onApprove: () => void }) {
  const s = run.steps
  switch (ev.key) {
    case 'P1':
      return <Intake run={run} />
    case 'P2':
      return <Analysis run={run} />
    case 'P3':
      return <Design run={run} />
    case 'P4':
      return <Tests run={run} />
    case 'G1':
      return <GateDesign run={run} waiting={waiting} onApprove={onApprove} />
    case 'P5':
      return <Coding a={s.P5!.attempts[ev.n! - 1]} max={run.meta.max_round_trips} />
    case 'P6':
      return <CheckRun a={s.P5!.attempts[ev.n! - 1]} max={run.meta.max_round_trips} total={s.P5!.attempts.length} />
    case 'P7':
      return <Review run={run} />
    case 'G4':
    case 'END':
      return <GateDeploy run={run} waiting={waiting} onApprove={onApprove} done={ev.key === 'END'} />
    case 'G0':
    case 'G5':
      return <Escalate run={run} id={ev.key} />
  }
}

function Head({ title, actor, tone, right }: { title: string; actor: string; tone: string; right?: ReactNode }) {
  return (
    <span className="vf-h">
      {title}
      <Badge tone={tone}>{actor}</Badge>
      {right}
    </span>
  )
}

function Checks({ items }: { items: Check[] }) {
  return (
    <ul className="vf-checks">
      {items.map(c => (
        <li key={c.detail} className={c.pass ? 'ok' : 'bad'}>
          <Icon name={c.pass ? 'check' : 'x'} className="ico-xs" />
          {c.detail}
        </li>
      ))}
    </ul>
  )
}

function Intake({ run }: { run: RecRun }) {
  const p = run.steps.P1
  // 원문에서 찾은 개인정보 위치를 빨간색으로 표시
  const raw: ReactNode[] = []
  let rest = run.issue.description
  let k = 0
  for (;;) {
    const hits = p.findings.map(f => ({ f, i: rest.indexOf(f.original) })).filter(h => h.i >= 0).sort((a, b) => a.i - b.i)
    if (!hits.length) break
    const { f, i } = hits[0]
    raw.push(rest.slice(0, i), <mark key={k++} className="pii">{f.original}</mark>)
    rest = rest.slice(i + f.original.length)
  }
  raw.push(rest)
  const masked = p.masked.split(/(\[[^\]]+\])/).map((x, i) => (/^\[.+\]$/.test(x) ? <mark key={i} className="pii-ok">{x}</mark> : x))
  return (
    <Card title={<Head title="P1 접수 · 개인정보 마스킹" actor="실행기 (규칙 + 인사 디렉터리 대조)" tone="gray" />}>
      <div className="vf-cols">
        <div>
          <div className="vf-k">요청 원문 (접수 담당만 열람)</div>
          <p className="vf-text">{raw}</p>
        </div>
        <div>
          <div className="vf-k">AI에 전달되는 내용</div>
          <p className="vf-text">{masked}</p>
        </div>
      </div>
      <table className="tbl vf-tbl">
        <thead>
          <tr><th>유형</th><th>원문</th><th>바꾼 값</th></tr>
        </thead>
        <tbody>
          {p.findings.map(f => (
            <tr key={f.original}>
              <td>{f.type}</td>
              <td className="mono">{f.original}</td>
              <td className="mono">{f.replacement}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">개인정보 {p.findings.length}건을 가렸습니다. 이후 모든 AI 단계는 오른쪽 내용만 받습니다.</p>
    </Card>
  )
}

function Analysis({ run }: { run: RecRun }) {
  const p = run.steps.P2
  const raised = p.risk_ai !== p.risk_final
  return (
    <Card title={<Head title="P2 요구사항 분석 · 위험 등급" actor="분석 AI + 규칙 하한" tone="blue" />}>
      <p className="vf-sum">{p.summary}</p>
      <table className="tbl vf-tbl">
        <thead>
          <tr><th>요구사항</th><th>내용</th><th>수용 기준</th></tr>
        </thead>
        <tbody>
          {p.requirements.map(r => (
            <tr key={r.id}>
              <td className="strong mono">{r.id}</td>
              <td>{r.text}</td>
              <td>{r.ac.map(a => <Badge key={a} tone="gray">{a}</Badge>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="vf-risk">
        <div><span className="vf-k">AI 판단</span><RiskBadge risk={p.risk_ai} /><small>{p.risk_reason}</small></div>
        <Icon name="chev" className="ico-s" />
        <div><span className="vf-k">규칙 하한</span><RiskBadge risk={p.risk_rule.risk} /><small>{p.risk_rule.reason}</small></div>
        <Icon name="chev" className="ico-s" />
        <div><span className="vf-k">최종</span><RiskBadge risk={p.risk_final} /><small>{raised ? 'AI가 낮게 봄 → 규칙으로 상향' : 'AI 판단 유지'}</small></div>
      </div>
      <div className="vf-k">요구사항 자기 점검 (실행기)</div>
      <Checks items={p.self_check} />
      {p.questions.length > 0 && (
        <>
          <div className="vf-k">AI가 가정한 내용 → G1에서 사람이 확인</div>
          <ul className="plain">{p.questions.map(q => <li key={q}>· {q}</li>)}</ul>
        </>
      )}
    </Card>
  )
}

function Design({ run }: { run: RecRun }) {
  const d = run.steps.P3!
  const reqs = run.steps.P2.requirements
  const cases = run.steps.P4?.cases ?? []
  return (
    <Card title={<Head title="P3 설계 · 추적 점검" actor="설계 AI + 실행기 대조" tone="blue" />}>
      <p className="vf-sum">{d.approach}</p>
      <table className="tbl vf-tbl">
        <thead>
          <tr><th>파일</th><th>변경</th><th>요구사항</th></tr>
        </thead>
        <tbody>
          {d.changes.map(c => (
            <tr key={c.change}>
              <td className="mono">{c.file}</td>
              <td>{c.change}</td>
              <td>{c.covers.map(x => <Badge key={x} tone="blue">{x}</Badge>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="vf-k">추적표 — 요구사항 → 설계 → 테스트</div>
      <div className="vf-trace">
        {reqs.map(r => {
          const ds = d.changes.filter(c => c.covers.includes(r.id)).length
          const ts = cases.filter(c => c.covers.includes(r.id)).length
          return (
            <div key={r.id} className="vf-trace-row">
              <b className="mono">{r.id}</b>
              <span className="vf-trace-t">{r.text}</span>
              <Badge tone={ds ? 'green' : 'red'}>설계 {ds}</Badge>
              <Badge tone={ts ? 'green' : 'gray'}>테스트 {ts || '—'}</Badge>
            </div>
          )
        })}
      </div>
      <Checks items={d.checks} />
      {d.out_of_scope.length > 0 && <p className="hint">범위 밖: {d.out_of_scope.join(' · ')}</p>}
    </Card>
  )
}

function Outcome({ o }: { o: string }) {
  return o === 'passed' ? <Badge tone="green">통과</Badge> : <Badge tone="red">실패</Badge>
}

function Tests({ run }: { run: RecRun }) {
  const t = run.steps.P4!
  const red = new Map(t.red_run.cases.map(c => [c.name, c.outcome]))
  return (
    <Card title={<Head title="P4 인수 테스트 선작성 (코딩 전)" actor="테스트 작성 AI · tests/acceptance/ 만 쓰기" tone="blue" right={<Badge tone="orange">코딩 AI는 읽기만</Badge>} />}>
      <table className="tbl vf-tbl">
        <thead>
          <tr><th>테스트</th><th>요구사항</th><th>확인 내용</th><th>변경 전 코드</th></tr>
        </thead>
        <tbody>
          {t.cases.map(c => (
            <tr key={c.name}>
              <td className="mono">{c.name}</td>
              <td>{c.covers.map(x => <Badge key={x} tone="blue">{x}</Badge>)}</td>
              <td>{c.desc}</td>
              <td><Outcome o={red.get(c.name) ?? 'failed'} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Checks items={t.checks} />
      <details className="vf-fold">
        <summary>테스트 코드 보기 — {t.files[0].path}</summary>
        <pre className="code">{t.files[0].content}</pre>
      </details>
    </Card>
  )
}

function GateDesign({ run, waiting, onApprove }: { run: RecRun; waiting: boolean; onApprove: () => void }) {
  const g = run.gates.find(x => x.id === 'G1')!
  const t = run.steps.P4!
  const reqs = run.steps.P2.requirements
  const recorded = LIVE_TESTPLAN.issue_id === run.issue.issue_id
  const [res, setRes] = useState<TestPlanReview | { ok: false; reason: string } | null>(() =>
    recorded ? parseTestPlanReview(LIVE_TESTPLAN.raw, reqs.map(r => r.id), LIVE_TESTPLAN.elapsed_ms, LIVE_TESTPLAN.called_at) : null,
  )
  const [busy, setBusy] = useState('')
  useEffect(() => {
    setRes(recorded ? parseTestPlanReview(LIVE_TESTPLAN.raw, reqs.map(r => r.id), LIVE_TESTPLAN.elapsed_ms, LIVE_TESTPLAN.called_at) : null)
    setBusy('')
  }, [run.issue.issue_id])
  const ask = () => {
    setBusy('AI 호출 준비')
    runTestPlanReview(reqs, t.cases, p => setBusy(p.phase === 'waiting' ? `무료 한도 대기 ${p.seconds}초` : p.phase === 'streaming' ? 'AI가 쓰는 중…' : 'AI 응답 기다리는 중…')).then(r => {
      setRes(r)
      setBusy('')
    })
  }
  return (
    <Card className="vf-gate" title={<Head title="G1 설계 · 테스트 목록 승인" actor="사람 (PL)" tone="orange" />}>
      <div className="vf-cols">
        <div>
          <div className="vf-k">확인할 항목</div>
          <ul className="vf-confirm">
            <li>요구사항 {reqs.length}개 · 설계 변경 {run.steps.P3!.changes.length}건 · 인수 테스트 {t.cases.length}건</li>
            {(g.items ?? []).map(i => <li key={i}>{i}</li>)}
            <li>테스트 케이스 목록이 요구사항의 경계(처음 · 끝 · 합계 · 여러 건)를 다 덮는지</li>
          </ul>
        </div>
        <div>
          <div className="vf-k">AI 테스트 목록 점검 (실제 AI · 키 없음)</div>
          {res && res.ok && (
            <>
              <ul className="vf-missing">
                {res.missing.map((m, i) => (
                  <li key={i}>
                    <Badge tone="blue">{m.req}</Badge> <b>{m.case}</b>
                    <span>{m.why}</span>
                  </li>
                ))}
              </ul>
              <Checks items={[res.checks.reqIds, res.checks.numbers]} />
              <p className="hint">{res.model} · {Math.round(res.elapsedMs / 100) / 10}초 · {res.cached || recorded ? `기록 ${res.createdAt.slice(0, 16).replace('T', ' ')}` : '방금 호출'}</p>
            </>
          )}
          {res && !res.ok && <p className="hint err-t">AI 호출 실패: {res.reason} (localhost 주소에서는 AI 서버가 막습니다. 게시 주소에서 동작)</p>}
          {!res && !busy && <p className="hint">아직 점검하지 않았습니다.</p>}
          <button className="btn" onClick={ask} disabled={!!busy}>
            {busy || (res ? '다시 점검' : 'AI에게 놓친 경계 사례 묻기')}
          </button>
        </div>
      </div>
      <div className="vf-gate-f">
        <span className="muted small">기본 코멘트: {g.default}</span>
        <span className="spacer" />
        {waiting ? (
          <button className="btn primary" onClick={onApprove}>
            <Icon name="check" className="ico-s" /> 승인하고 코딩 시작
          </button>
        ) : (
          <Badge tone="green">승인됨</Badge>
        )}
      </div>
    </Card>
  )
}

function DiffView({ d }: { d: Diff }) {
  return (
    <div className="vf-diff">
      <div className="vf-diff-h">
        <span className="mono">{d.path}</span>
        <span className="plus">+{d.add}</span>
        <span className="minus">−{d.del}</span>
      </div>
      <pre>
        {d.text.split('\n').slice(2).map((ln, i) => (
          <span key={i} className={ln.startsWith('+') ? 'add' : ln.startsWith('-') ? 'del' : ln.startsWith('@@') ? 'hunk' : ''}>
            {ln + '\n'}
          </span>
        ))}
      </pre>
    </div>
  )
}

function Coding({ a, max }: { a: Attempt; max: number }) {
  return (
    <Card title={<Head title={`P5 코딩 — ${a.n}차 시도`} actor="코딩 AI · trip_app/ 만 쓰기" tone="blue" right={<Badge tone="gray">왕복 {a.n}/{max}</Badge>} />}>
      <p className="vf-sum">{a.note}</p>
      <ul className="vf-writes">
        {a.writes.map(w => (
          <li key={w.path} className={w.allowed ? 'ok' : 'bad'}>
            <Icon name={w.allowed ? 'check' : 'shield'} className="ico-s" />
            <span className="mono">{w.path}</span>
            {w.allowed ? <Badge tone="green">저장</Badge> : <Badge tone="red">차단</Badge>}
            {!w.allowed && <small>{w.reason}</small>}
          </li>
        ))}
      </ul>
      {a.writes.some(w => !w.allowed) && <p className="hint">코딩 AI가 실패하는 테스트의 기대값을 고치려 했지만 권한 가드가 막았습니다. 테스트는 그대로 남아 코드를 판정합니다.</p>}
      {a.diffs.map(d => <DiffView key={d.path} d={d} />)}
    </Card>
  )
}

function RunTable({ r, title }: { r: PyRun; title: string }) {
  return (
    <div>
      <div className="vf-k">
        {title} <b className={r.failed ? 'err-t' : 'ok'}>{r.passed}/{r.total}</b> <span className="muted small">({(r.ms / 1000).toFixed(1)}초)</span>
      </div>
      <ul className="vf-cases">
        {r.cases.map(c => (
          <li key={c.name} className={c.outcome === 'passed' ? '' : 'bad'}>
            <Outcome o={c.outcome} />
            <span className="mono">{c.name}</span>
            {c.message && <small className="mono">{c.message}</small>}
          </li>
        ))}
      </ul>
    </div>
  )
}

function CheckRun({ a, max, total }: { a: Attempt; max: number; total: number }) {
  return (
    <Card title={<Head title={`P6 검사 — ${a.n}차`} actor="실행기 · pytest 실제 실행" tone="gray" right={a.passed ? <Badge tone="green">통과</Badge> : <Badge tone="red">실패 → 코딩으로 되돌림</Badge>} />}>
      <div className="vf-loop">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={i + 1 < a.n ? 'back' : i + 1 === a.n ? (a.passed ? 'pass' : 'fail') : i + 1 <= total ? 'later' : 'off'}>
            {i + 1}차
          </span>
        ))}
        <small>왕복 최대 {max}회 · 넘으면 사람에게 넘김</small>
      </div>
      <div className="vf-cols">
        <RunTable r={a.acceptance} title="인수 테스트" />
        <RunTable r={a.regression} title="기존 회귀 테스트" />
      </div>
      {!a.passed && (
        <>
          <div className="vf-k">코딩 AI에 전달한 실패 로그</div>
          <pre className="code">{a.feedback}</pre>
        </>
      )}
    </Card>
  )
}

function Review({ run }: { run: RecRun }) {
  const r = run.steps.P7!
  return (
    <Card title={<Head title="P7 리뷰" actor="리뷰 AI (읽기 전용) + 실행기 사실 확인" tone="blue" right={<Badge tone={r.verdict === 'approve' ? 'green' : 'orange'}>{r.verdict === 'approve' ? '승인 의견' : '수정 요청'}</Badge>} />}>
      <div className="vf-k">리뷰 지적</div>
      {r.findings.length === 0 && <p className="hint">지적 없음</p>}
      <ul className="vf-findings">
        {r.findings.map(f => (
          <li key={f.text}>
            <Badge tone={f.severity === '중간' ? 'orange' : 'gray'}>{f.severity}</Badge>
            <span>{f.text}</span>
            <code className="mono">{f.quote}</code>
            <small className={f.quote_found ? 'ok' : 'err-t'}>{f.quote_found ? '인용 코드 확인됨' : '인용 코드 없음 → 보류'}</small>
          </li>
        ))}
      </ul>
      <div className="vf-k">실행기 사실 확인</div>
      <Checks items={r.facts} />
      <details className="vf-fold">
        <summary>최종 변경 전체 보기</summary>
        {r.diffs.map(d => <DiffView key={d.path} d={d} />)}
      </details>
    </Card>
  )
}

function GateDeploy({ run, waiting, onApprove, done }: { run: RecRun; waiting: boolean; onApprove: () => void; done: boolean }) {
  const at = run.steps.P5!.attempts
  const last = at[at.length - 1]
  const blocked = at.reduce((n, a) => n + a.writes.filter(w => !w.allowed).length, 0)
  const files = run.steps.P7!.diffs
  return (
    <Card className="vf-gate" title={<Head title="G4 배포 승인" actor="사람 (PL)" tone="orange" right={done ? <Badge tone="green">승인 · 답변 발송</Badge> : null} />}>
      <div className="vf-kpis">
        <div><span>인수 테스트</span><b>{last.acceptance.passed}/{last.acceptance.total}</b></div>
        <div><span>기존 회귀</span><b>{last.regression.passed}/{last.regression.total}</b></div>
        <div><span>코딩 ↔ 검사 왕복</span><b>{at.length}회</b></div>
        <div><span>테스트 수정 차단</span><b>{blocked}건</b></div>
        <div><span>변경</span><b>{files.length}파일 +{files.reduce((n, d) => n + d.add, 0)} −{files.reduce((n, d) => n + d.del, 0)}</b></div>
      </div>
      <div className="vf-k">요청자에게 보낼 답변 (초안)</div>
      <p className="vf-answer">{run.answer}</p>
      <div className="vf-gate-f">
        <span className="muted small">기본 코멘트: {run.gates.find(g => g.id === 'G4')?.default}</span>
        <span className="spacer" />
        {waiting ? (
          <button className="btn primary" onClick={onApprove}>
            <Icon name="rocket" className="ico-s" /> 배포 승인
          </button>
        ) : done ? (
          <span className="small ok">배포 준비 완료 · 답변 발송됨</span>
        ) : (
          <Badge tone="green">승인됨</Badge>
        )}
      </div>
    </Card>
  )
}

function Escalate({ run, id }: { run: RecRun; id: string }) {
  const g = run.gates.find(x => x.id === id)!
  const p = run.steps.P2
  return (
    <Card className="vf-gate stop" title={<Head title={`${g.id} ${g.name}`} actor="사람에게 넘김" tone="red" />}>
      <p className="vf-sum">{g.reason}</p>
      <div className="vf-risk">
        <div><span className="vf-k">AI 판단</span><RiskBadge risk={p.risk_ai} /><small>{p.risk_reason}</small></div>
        <Icon name="chev" className="ico-s" />
        <div><span className="vf-k">규칙</span><RiskBadge risk={p.risk_rule.risk} /><small>{p.risk_rule.reason}</small></div>
      </div>
      <div className="vf-k">AI가 남긴 확인 질문</div>
      <ul className="plain">{p.questions.map(q => <li key={q}>· {q}</li>)}</ul>
      <p className="hint">AI는 코드를 고치지 않고 멈춥니다. 다음 처리: {g.default}</p>
    </Card>
  )
}
