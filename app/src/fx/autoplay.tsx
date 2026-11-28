// 자동 진행 데모 — 녹화된 요청 한 건을 접수부터 완료까지 스스로 재생 (사람 승인은 데모용 자동 승인)
import { useEffect, useState } from 'react'
import type { RecRun } from '../recorded/types'
import Detail from './Detail'
import { NODE, attemptAt, eventsOf, isGate } from './model'
import type { Ev } from './model'
import { APPROVE_MS, DemoCtx, NO_CHAT } from './demo'
import type { ChatPlay } from './demo'
import { chatView, sceneLen, scenesFor } from './chatScript'
import { implPlan } from './steps'

// 단계별 머무는 시간 (ms, 1배속). 승인 단계는 마지막 APPROVE_MS 동안 자동 승인 동작을 보여 준다
// 구현 단계는 코드 스트림 길이로 정하고, 챗봇 장면이 재생되는 동안 단계 시간은 멈춘다
const DWELL: Record<string, number> = { P1: 5000, P2: 6000, P3: 11000, P4: 6500, G1: 6000, P5: 9000, P6: 6500, P7: 6000, G4: 6000, END: 5000 }

function label(r: RecRun, e: Ev) {
  if (e.key === 'END') return '완료'
  const n = NODE[e.key]
  if (e.key === 'P5' || e.key === 'P6') {
    const a = attemptAt(r, e.n)
    return `${n.label} ${e.n}차${e.key === 'P6' && a ? (a.passed ? ' ✓' : ' ✕') : ''}`
  }
  return n.label
}

function narration(r: RecRun, e: Ev): string {
  const a = attemptAt(r, e.n)
  switch (e.key) {
    case 'P1': return `실행기가 요청 원문의 개인정보 ${r.steps.P1.findings.length}건을 가린 뒤 AI에 넘깁니다`
    case 'P2': return `분석 AI가 요구사항 ${r.steps.P2.requirements.length}개와 등급을 정하고, 규칙 하한과 비교합니다`
    case 'P3': return '설계 AI가 시퀀스 · ERD · 바꿀 파일을 그리고, 실행기가 실제 코드와 대조합니다'
    case 'P4': return `테스트 AI가 코딩 전에 인수 테스트 ${r.steps.P4?.cases.filter(c => c.by !== 'human').length ?? 0}건을 쓰고, 변경 전 코드에서 실패하는지 확인합니다`
    case 'G1': return '사람(PL)이 설계와 테스트 목록을 확인하고 경계 케이스를 더해 승인합니다'
    case 'P5': return e.n === 1 ? '코딩 AI가 구현합니다 — 테스트 파일을 고치려는 시도는 차단됩니다' : `실패 원인을 받아 코딩 AI가 스스로 고칩니다 (${e.n}차)`
    case 'P6': return a?.passed ? `pytest 실제 실행 — 인수 ${a.acceptance.passed}/${a.acceptance.total} · 회귀 ${a.regression.passed}/${a.regression.total} 통과` : `pytest 실제 실행 — 인수 ${a?.acceptance.passed}/${a?.acceptance.total} 실패 → 구현으로 되돌림`
    case 'P7': return '리뷰 AI가 지적한 코드 줄이 실제 코드에 있는지 실행기가 확인합니다'
    case 'G4': return '사람(PL)이 결과 숫자와 요청자 답변 초안을 보고 배포를 승인합니다'
    case 'END': return '배포 승인 완료 · 요청자에게 답변 발송 — 사람 개입 2회, 나머지는 AI와 실행기가 처리'
    default: return ''
  }
}

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

export default function AutoPlay({ r, onExit }: { r: RecRun; onExit: () => void }) {
  const events = eventsOf(r)
  const dwell = events.map(e => {
    const a = e.key === 'P5' ? attemptAt(r, e.n) : undefined
    return a ? implPlan(r, a).end : DWELL[e.key] ?? 5000
  })
  const scenes = scenesFor(r)
  const sceneOf = (i: number) => scenes.find(s => s.key === events[i].key && (s.n === undefined || s.n === events[i].n))
  const sLen = events.map((_, i) => {
    const s = sceneOf(i)
    return s ? sceneLen(r, s.id) : 0
  })
  const span = dwell.map((d, i) => d + sLen[i])
  const total = span.reduce((a, b) => a + b, 0)
  const [chat, setChat] = useState<ChatPlay>(NO_CHAT)
  const [pos, setPos] = useState(1)
  const [approved, setApproved] = useState<number[]>([])
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const finished = pos >= events.length && t >= dwell[events.length - 1]

  useEffect(() => {
    if (!playing || finished) return
    const id = window.setInterval(() => {
      if (chat.cur) setChat(c => ({ ...c, ct: c.ct + 100 * speed }))
      else setT(x => x + 100 * speed)
    }, 100)
    return () => window.clearInterval(id)
  }, [playing, speed, finished, chat.cur])

  // 챗봇 장면: 정해진 때가 되면 단계 시간을 멈추고 대화를 재생, 끝나면 다시 단계로
  const scene = sceneOf(pos - 1)
  useEffect(() => {
    if (chat.cur) {
      if (chat.ct >= sceneLen(r, chat.cur as 'ask' | 'order')) setChat(c => ({ done: [...c.done, c.cur!], cur: null, ct: 0 }))
      return
    }
    if (scene && !chat.done.includes(scene.id) && t >= scene.at) setChat(c => ({ ...c, cur: scene.id, ct: 0 }))
  }, [chat, scene, t, r])

  // 머무는 시간이 지나면 다음 단계로 (승인 단계는 승인 후 다음으로)
  useEffect(() => {
    const i = pos - 1
    if (t < dwell[i] || pos >= events.length || chat.cur) return
    if (isGate(events[i].key) && !approved.includes(i)) setApproved(a => [...a, i])
    setPos(pos + 1)
    setT(0)
  }, [t, pos, dwell, events, approved, chat.cur])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [pos])

  const restart = () => {
    setPos(1)
    setApproved([])
    setT(0)
    setChat(NO_CHAT)
    setPlaying(true)
  }
  const cur = events[pos - 1]
  const approving = isGate(cur.key) && !approved.includes(pos - 1) && t >= dwell[pos - 1] - APPROVE_MS
  const inScene = (i: number) => {
    const s = sceneOf(i)
    if (!s) return 0
    return chat.done.includes(s.id) ? sLen[i] : chat.cur === s.id ? chat.ct : 0
  }
  const done = span.slice(0, pos - 1).reduce((a, b) => a + b, 0) + Math.min(t, dwell[pos - 1]) + inScene(pos - 1)
  const cv = chat.cur ? chatView(r, chat) : null

  const bar = (
    <div className="x-demo">
      <div className="x-demo-in">
        <div className="x-demo-ctl">
          {finished ? (
            <button className="x-btn blue" onClick={restart}>↺ 다시 보기</button>
          ) : (
            <button className="x-btn blue" onClick={() => setPlaying(p => !p)} aria-label={playing ? '일시 정지' : '재생'}>{playing ? '❚❚ 일시 정지' : '▶ 재생'}</button>
          )}
          <button className="x-btn gray" onClick={() => setSpeed(s => (s === 1 ? 2 : 1))} title="재생 속도">{speed}x</button>
          {!finished && <button className="x-btn gray" onClick={restart} title="처음부터">↺</button>}
          <button className="x-btn ghost" onClick={onExit} title="데모 끝내기">✕ 끝내기</button>
        </div>
        <div className="x-demo-mid">
          <div className="x-demo-cap">
            {cv ? <span className="x-demo-tag chat">💬 공정 챗봇</span> : <span className="x-demo-tag">자동 진행 데모</span>}
            <b>{pos}/{events.length} {label(r, cur)}</b>
            <span className="x-demo-nar">{cv ? cv.caption : approving ? '데모: 자동 승인 — 실제 운영에서는 사람이 이 버튼을 누릅니다' : narration(r, cur)}</span>
          </div>
          <div className="x-demo-seg">
            {events.map((e, i) => {
              const fill = i < pos - 1 ? 1 : i === pos - 1 ? Math.min(1, (Math.min(t, dwell[i]) + inScene(i)) / span[i]) : 0
              const a = e.key === 'P6' ? attemptAt(r, e.n) : undefined
              const k = isGate(e.key) ? 'human' : a && !a.passed ? 'fail' : e.key === 'END' ? 'end' : 'ai'
              return (
                <i key={i} style={{ flexGrow: span[i] }} className={`k-${k} ${i === pos - 1 ? 'cur' : ''}`} title={label(r, e)}>
                  <em style={{ width: `${fill * 100}%` }} />
                  <span>{label(r, e)}</span>
                </i>
              )
            })}
          </div>
        </div>
        <div className="x-demo-time mono">{mmss(done)} / {mmss(total)}</div>
      </div>
    </div>
  )

  return (
    <DemoCtx.Provider value={{ on: true, t, approving, speed, playing, chat }}>
      <Detail
        r={r}
        prog={{ pos, approved }}
        setProg={p => {
          // 사람이 직접 승인 버튼을 누르면: 지나간 단계의 챗봇 장면은 끝난 것으로
          const passed = scenes.filter(s => events.findIndex(e => e.key === s.key && (s.n === undefined || e.n === s.n)) < p.pos - 1).map(s => s.id)
          setChat(c => ({ done: [...new Set([...c.done, ...(c.cur ? [c.cur] : []), ...passed])], cur: null, ct: 0 }))
          setPos(p.pos)
          setApproved(p.approved)
          setT(0)
        }}
        back={onExit}
        demoBar={bar}
      />
    </DemoCtx.Provider>
  )
}
