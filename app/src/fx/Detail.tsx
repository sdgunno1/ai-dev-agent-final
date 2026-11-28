// 요청 상세 — 지금 필요한 일 · 단계 표시줄 · 단계 화면 · 확인할 일 · 실행 로그 · 공정 챗봇
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useDemo } from './demo'
import type { RecRun } from '../recorded/types'
import Chat, { MiniSeq } from './Chat'
import { CaseList, StepBody, beforeOrder, stepHead } from './steps'
import { rerunning } from './chatScript'
import { NODE, NODES, TYPE_KO, deptOf, eventsOf, gradeOf, isGate, lastCheck, stats } from './model'
import type { Ev, Key } from './model'

export interface Progress { pos: number; approved: number[] }

export default function Detail({ r, prog, setProg, back, demoBar }: { r: RecRun; prog: Progress; setProg: (p: Progress) => void; back: () => void; demoBar?: ReactNode }) {
  const demo = useDemo()
  const events = eventsOf(r)
  const { pos } = prog
  const cur = events[pos - 1]
  const blocked = isGate(cur.key) && !prog.approved.includes(pos - 1)
  const [sel, setSel] = useState(pos - 1)
  useEffect(() => setSel(prog.pos - 1), [r.issue.issue_id, prog.pos])
  const view = events[Math.min(sel, pos - 1)]
  const shown = events.slice(0, pos)

  const next = () => {
    if (blocked || pos >= events.length) return
    setProg({ ...prog, pos: pos + 1 })
  }
  const approve = () => setProg({ pos: Math.min(pos + 1, events.length), approved: [...prog.approved, pos - 1] })
  const restart = () => setProg({ pos: 1, approved: [] })

  const g = gradeOf(r)
  const st = stats(shown, prog.approved.length)
  const nodeState = (k: Key) => {
    const idx = shown.map(e => e.key).lastIndexOf(k)
    if (k === 'P4' && rerunning(demo)) return { s: 'cur', idx }
    if (idx < 0) return { s: r.status === 'human_only' && k !== 'P1' && k !== 'P2' ? 'stop' : '', idx }
    if (idx === pos - 1 && !(cur.key === 'END')) return { s: isGate(k) && blocked ? 'wait' : 'cur', idx }
    return { s: 'done', idx }
  }
  const nowName = cur.key === 'END' ? '완료 · 답변 발송' : cur.key === 'G0' ? '사람 처리 · 인사 · 보안 담당' : `${NODE[cur.key].label} · ${NODE[cur.key].actor}`
  const h0 = stepHead(r, view)
  // 데모: 결과가 나오기 전에는 실패 · 통과 표시를 미리 보이지 않는다
  const early = demo.on && sel === pos - 1 && (view.key === 'P5' || (view.key === 'P6' && demo.t < 4300))
  const h = early ? { ...h0, warn: undefined, good: undefined } : h0
  const viewKey = view.key === 'END' ? 'G4' : view.key === 'G0' ? 'P2' : view.key
  const latest = lastCheck(r, shown)
  const results = latest ? new Map(latest.acceptance.cases.map(c => [c.name, c.outcome])) : undefined
  const p5count = shown.filter(e => e.key === 'P5').length

  const picture =
    viewKey === 'P3' ? (
      <MiniSeq r={r} />
    ) : (
      <div className="x-mini">
        {NODES.map(n => {
          const s = nodeState(n.key).s
          return <span key={n.key} className={`s-${s} k-${n.kind}`}>{n.label}</span>
        })}
        {r.steps.P5 && (
          <div className="x-mini-at">
            {r.steps.P5.attempts.filter(a => shown.some(e => e.key === 'P6' && e.n === a.n)).map(a => (
              <b key={a.n} className={a.passed ? 'pass' : 'fail'}>{a.n}차 {a.acceptance.passed}/{a.acceptance.total}</b>
            ))}
          </div>
        )}
      </div>
    )

  return (
    <div className={`x-wrap${demoBar ? ' demo' : ''}${demo.on && !demo.playing ? ' paused' : ''}`}>
      {demoBar}
      <div className="x-col x-head">
        <button className="x-back" onClick={back}>{demoBar ? '✕ 데모 끝내기' : '‹ 공정 현황'}</button>
        <div>
          <div className="x-meta">{r.issue.issue_id} · 등급 {g.t} ({g.label}) · {TYPE_KO[r.issue.type] ?? r.issue.type} · {deptOf(r)}</div>
          <h1>{r.issue.title}</h1>
        </div>
      </div>

      <div className="x-col x-main">
        <div className="x-card x-now">
          <span className="k">지금 필요한 일</span>
          <b className={blocked || cur.key === 'G0' ? 'human' : ''}>{nowName}</b>
          <span className="s">사람 개입 {st.human}회 · AI {st.ai}단계 · 자가 수정 {st.fixes}회</span>
          {blocked ? (
            <button className={`x-btn blue${demo.approving ? ' demo-glow' : ''}`} onClick={approve}>✓ {NODE[cur.key].label}</button>
          ) : demoBar ? null : pos < events.length ? (
            <button className="x-btn gray" onClick={next} title="녹화된 다음 단계 재생">▶ 다음</button>
          ) : null}
          {!demoBar && <button className="x-btn ghost" onClick={restart} title="처음부터">↺</button>}
        </div>

        <div className="x-card">
          <div className="x-stepper">
            {NODES.map((n, i) => {
              const ns = nodeState(n.key)
              const tries = n.key === 'P5' ? p5count : n.key === 'P6' ? shown.filter(e => e.key === 'P6').length : 0
              const sub = n.key === 'P4' && rerunning(demo) ? '다시 실행' : ns.s === 'stop' ? '중단' : ns.s === 'cur' && n.kind === 'ai' ? 'AI 진행 중' : ns.s === 'wait' ? '승인 대기' : tries > 1 ? `${tries}회` : n.sub
              return (
                <button key={n.key} className={`x-st ${ns.s} ${n.kind} ${viewKey === n.key ? 'sel' : ''}`} disabled={ns.idx < 0} onClick={() => setSel(ns.idx)}>
                  <i>{ns.s === 'done' ? '✓' : ns.s === 'cur' ? <b className="x-spin-glyph">⟳</b> : ns.s === 'stop' ? '–' : i + 1}</i>
                  <span>{n.label}</span>
                  {sub && <small>{sub}</small>}
                </button>
              )
            })}
          </div>
          <div className="x-legend2">
            <span><em className="lg-ai" />AI</span>
            <span><em className="lg-human" />사람</span>
            <span><em className="lg-auto" />정책상 자동</span>
          </div>
        </div>

        <div className="x-card x-step">
          <div className="x-sh">
            <span className="star">✦</span>
            <h2>{view.key === 'G0' ? '사람 처리' : NODE[viewKey].label}{view.n && (view.key === 'P5' || view.key === 'P6') ? ` · ${view.n}차` : ''}</h2>
            <span className="ag">{h.agent}</span>
            {h.warn && <span className="warn">{h.warn}</span>}
            {h.good && <span className="good">{h.good}</span>}
            <span className="chip">{h.chip}</span>
          </div>
          <div className="x-prog"><i style={{ width: `${Math.round((pos / events.length) * 100)}%` }} /></div>
          {(view.key === 'P5' || view.key === 'P6') && shown.filter(e => e.key === view.key).length > 1 && (
            <div className="x-tabs">
              {r.steps.P5!.attempts.filter(a => shown.some(e => e.key === view.key && e.n === a.n)).map(a => {
                const idx = events.findIndex(e => e.key === view.key && e.n === a.n)
                return (
                  <button key={a.n} className={view.n === a.n ? 'on' : ''} onClick={() => setSel(idx)}>{a.n}차</button>
                )
              })}
            </div>
          )}
          <StepBody r={r} ev={view} waiting={sel === pos - 1 && blocked} onApprove={approve} />
        </div>
      </div>

      <div className="x-col x-rest">
        <div className="x-todo">
          <h3>확인할 일</h3>
          <div className="x-card">
            {blocked ? (
              <div className="x-human"><b>{NODE[cur.key].label}이 필요합니다</b> <button className={`x-btn blue sm${demo.approving ? ' demo-glow' : ''}`} onClick={approve}>✓ 승인</button></div>
            ) : cur.key === 'G0' ? (
              <div className="x-human stop"><b>사람 처리 대상입니다</b> · 인사 · 보안 담당 검토</div>
            ) : (
              <p className="x-ok">사람이 할 일이 없습니다</p>
            )}
          </div>
        </div>
        {r.steps.P4 && shown.some(e => e.key === 'P4') && (
          <div className="x-card">
            <div className="x-human slim"><b>설계 승인 때 확인한 테스트 목록</b>{prog.approved.length > 0 && <span className="x-meta"> · PL 확인 완료</span>}</div>
            <CaseList r={beforeOrder(r, demo)} results={results} />
          </div>
        )}
        <div className="x-card">
          <details>
            <summary>실행 로그 ({visibleLog(r, events, pos).length})</summary>
            <ol className="x-log">
              {visibleLog(r, events, pos).map((t, i) => (
                <li key={i} className={`lv-${t.level}`}><span className="mono">{t.step}</span><b>{t.actor}</b><span>{t.note}</span></li>
              ))}
            </ol>
          </details>
        </div>
      </div>

      <Chat r={r} ev={view} picture={picture} />
    </div>
  )
}

function visibleLog(r: RecRun, events: Ev[], pos: number) {
  let n = 0
  return r.timeline.filter(t => {
    if (t.step === 'P5' && t.actor === '코딩 AI') n++
    const idx = events.findIndex(e => e.key === t.step && (t.step === 'P5' || t.step === 'P6' ? e.n === n : true))
    if (idx < 0) return false
    return t.step === 'G1' || t.step === 'G4' ? idx < pos - 1 || (t.step === 'G4' && events[pos - 1]?.key === 'END') : idx < pos
  })
}
