// 공정 챗봇 — 녹화 답변 + 실제 AI(키 없는 무료 공개 API) 답변, 인용 코드 줄은 실행기가 대조
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { RecRun } from '../recorded/types'
import { MODEL_LABEL, runStepChat } from '../liveAi'
import { SeqDiagram } from './diagrams'
import { NODE, attemptAt } from './model'
import type { Ev } from './model'
import { useDemo } from './demo'
import type { DemoState } from './demo'
import { CONFIRM_MS, chatView } from './chatScript'
import type { DemoMsg } from './chatScript'

interface Msg {
  id: number
  role: 'u' | 'a'
  tag?: 'rec' | 'ai' | 'doc' | 'pic' | 'err' | 'wait'
  text?: string
  cite?: { file: string; line: number; text: string; ok: boolean; note?: string } | null
  body?: ReactNode
}

const TARGET: [RegExp, string][] = [
  [/테스트|케이스|테스트|경계/, '테스트 작성'],
  [/설계|API|테이블|화면/, '설계'],
  [/리뷰/, 'AI 리뷰'],
]

function codeFiles(r: RecRun, ev: Ev): Record<string, string> {
  const files: Record<string, string> = {}
  const a = ev.key === 'P5' || ev.key === 'P6' ? attemptAt(r, ev.n) : attemptAt(r)
  if (a) Object.entries(a.snapshot).forEach(([k, v]) => (files[k] = v))
  r.steps.P4?.files.forEach(f => (files[f.path] = f.content))
  return files
}

function contextOf(r: RecRun, ev: Ev) {
  const s = r.steps
  const lines = [`요청: ${r.issue.title}`, `요구사항: ${s.P2?.requirements.map(q => `${q.id} ${q.text}`).join(' / ') ?? ''}`]
  if (s.P3) lines.push(`설계: ${s.P3.changes.map(c => `${c.file} ${c.change}`).join(' / ')}`)
  if (s.P4) lines.push(`테스트 케이스: ${s.P4.cases.map(c => `${c.id} ${c.desc}`).join(' / ')}`)
  const a = attemptAt(r, ev.n)
  if (a) lines.push(`${a.n}차 테스트: 인수 ${a.acceptance.passed}/${a.acceptance.total}, 실패: ${a.feedback || '없음'}`)
  if (s.P7) lines.push(`리뷰: ${s.P7.findings.map(f => f.text).join(' / ') || '지적 없음'}`)
  return lines.join('\n')
}

export default function Chat({ r, ev, picture }: { r: RecRun; ev: Ev; picture: ReactNode }) {
  const step = ev.key === 'END' ? 'G4' : ev.key === 'G0' ? 'P2' : ev.key
  const name = NODE[step]?.label ?? '사람 처리'
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [file, setFile] = useState<{ name: string; text: string } | null>(null)
  const [busy, setBusy] = useState('')
  const seq = useRef(1)
  const listRef = useRef<HTMLDivElement>(null)
  const demo = useDemo()
  // 자동 진행 데모: 대화는 녹화 기록으로 만든 장면을 시간에 맞춰 그린다 (직접 입력은 받지 않음)
  const dv = demo.on ? chatView(r, demo.chat) : null

  // 단계가 바뀌면 그 단계의 녹화 대화로 시작
  useEffect(() => {
    const rec = r.chat?.[step] ?? []
    const init: Msg[] = []
    rec.forEach(it => {
      init.push({ id: seq.current++, role: 'u', text: it.q })
      init.push({
        id: seq.current++, role: 'a', tag: 'rec', text: it.a,
        cite: it.cite ? { file: it.cite.file, line: it.cite.line, text: it.cite.text, ok: it.cite.found, note: it.cite.attempt ? `${it.cite.attempt}차 코드` : undefined } : null,
      })
    })
    setMsgs(init)
    setBusy('')
  }, [r.issue.issue_id, step])

  const tail = dv ? `${dv.msgs.length}:${dv.msgs.map(m => (m.text?.length ?? 0) + (m.cite ? 1 : 0) + (m.order?.phase ?? '')).join(',')}` : ''
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [msgs, tail])

  // 데모: 장면이 시작되면 (좁은 화면에서) 챗봇이 보이게
  const chatRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!demo.chat.cur || !chatRef.current || window.innerWidth > 900) return
    const b = chatRef.current.getBoundingClientRect()
    if (b.top < 0 || b.bottom > window.innerHeight - 110) chatRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [demo.chat.cur, dv?.msgs.length, dv?.msgs.some(m => m.cite)])

  const push = (m: Omit<Msg, 'id'>) => setMsgs(s => [...s, { ...m, id: seq.current++ }])

  const send = () => {
    if (dv) return
    const q = input.trim()
    if (!q || busy) return
    push({ role: 'u', text: q + (file ? `  📎 ${file.name}` : '') })
    setInput('')
    const files = codeFiles(r, ev)
    if (file) files[file.name] = file.text.slice(0, 3000)
    setFile(null)
    setBusy('AI 호출 준비')
    runStepChat(name, contextOf(r, ev), files, q, p =>
      setBusy(p.phase === 'waiting' ? `무료 한도 대기 ${p.seconds}초` : p.phase === 'streaming' ? 'AI가 쓰는 중' : 'AI 응답 대기'),
    ).then(res => {
      setBusy('')
      if (!res.ok) {
        push({ role: 'a', tag: 'err', text: `AI 호출 실패 · ${res.reason}${location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? ' (로컬 주소는 AI 서버가 막음)' : ''}` })
        return
      }
      push({
        role: 'a', tag: 'ai', text: res.answer,
        cite: res.cite ? { file: res.cite.file, line: res.cite.line, text: res.cite.text, ok: res.citeCheck.pass } : null,
      })
    })
  }

  const asPicture = () => !dv && push({ role: 'a', tag: 'pic', body: picture })

  const asInstruction = () => {
    if (dv) return
    const last = input.trim() || [...msgs].reverse().find(m => m.role === 'u')?.text || ''
    if (!last) return
    const target = TARGET.find(([re]) => re.test(last))?.[1] ?? '구현'
    push({
      role: 'a', tag: 'doc',
      body: <Instruction target={target} text={last} issue={r.issue.issue_id} />,
    })
    setInput('')
  }

  return (
    <aside className={`x-card x-chat${dv?.msgs.length || dv?.typing ? ' demo-live' : ''}`} ref={chatRef}>
      <div className="x-chat-hd">💬 공정 챗봇 <span className="sel">● {name}</span></div>
      <div className="x-chat-list" ref={listRef}>
        {dv && dv.msgs.map(m => <DemoBubble key={m.id} m={m} issue={r.issue.issue_id} d={demo} />)}
        {!dv && msgs.map(m => (
          <div key={m.id} className={`x-msg ${m.role}`}>
            {m.tag === 'rec' && <span className="x-tag rec">녹화</span>}
            {m.tag === 'ai' && <span className="x-tag ai">실제 AI</span>}
            {m.tag === 'doc' && <span className="x-tag doc">지시서</span>}
            {m.tag === 'pic' && <span className="x-tag pic">그림</span>}
            {m.text && <span> {m.text}</span>}
            {m.body}
            {m.cite && (
              <span className={`x-src ${m.cite.ok ? '' : 'bad'}`}>
                {m.cite.ok ? '✓' : '✕'} {m.cite.file}:{m.cite.line}{m.cite.note ? ` (${m.cite.note})` : ''}
                <code>{m.cite.text}</code>
              </span>
            )}
          </div>
        ))}
        {!dv && busy && <div className="x-msg a"><span className="x-tag ai">실제 AI</span> {busy}…</div>}
      </div>
      <div className="x-box">
        {file && <span className="x-chip sm">📎 {file.name}</span>}
        {dv ? (
          <div className={`x-demo-input${dv.typing ? ' typing' : ''}`}>
            {dv.input ? dv.input : <span className="ph">이 요청에 대해 질문</span>}
            {dv.typing && <i className="x-caret" />}
          </div>
        ) : (
        <textarea
          placeholder="이 요청에 대해 질문"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        )}
        <div className="row">
          <label className="x-btn gray" title="파일 첨부">
            📎
            <input type="file" hidden onChange={e => {
              const f = e.target.files?.[0]
              if (f) f.text().then(t => setFile({ name: f.name, text: t }))
            }} />
          </label>
          <button className="x-btn gray" onClick={asPicture}>그림으로</button>
          <button className={`x-btn gray${dv?.press === 'doc' ? ' demo-glow demo-hit' : ''}`} onClick={asInstruction}>지시서로</button>
          <span className="x-model">{MODEL_LABEL}</span>
          <button className={`x-send${dv?.press === 'send' ? ' demo-glow demo-hit' : ''}`} onClick={send} disabled={!!busy} aria-label="보내기">➤</button>
        </div>
      </div>
    </aside>
  )
}

function Instruction({ target, text, issue }: { target: string; text: string; issue: string }) {
  const [sent, setSent] = useState(false)
  return (
    <div className="x-doc">
      <div><small>대상</small><b>{issue} · {target}</b></div>
      <div><small>지시</small><span>{text}</span></div>
      <div><small>확인</small><span>실행기 검사 통과 후 사람 승인</span></div>
      <button className="x-btn gray" onClick={() => setSent(true)} disabled={sent}>{sent ? '✓ 전달됨 (데모 기록)' : `[${target}]로 보내기`}</button>
    </div>
  )
}

/** 데모 대화 말풍선 — 녹화 답변은 토큰 단위로 흘러 들어오고, 지시서 확인은 자동 승인과 같은 동작 */
function DemoBubble({ m, issue, d }: { m: DemoMsg; issue: string; d: DemoState }) {
  return (
    <div className={`x-msg ${m.role} x-msg-in`}>
      {m.tag === 'rec' && <span className="x-tag rec">녹화</span>}
      {m.tag === 'doc' && <span className="x-tag doc">지시서</span>}
      {m.tag === 'log' && <span className="x-tag log">기록</span>}
      {m.thinking && <span className="x-think"> 생각 중<i /><i /><i /></span>}
      {m.text && <span> {m.text}</span>}
      {m.streaming && <i className="x-caret" />}
      {m.running && <span className="x-dots3"><i /><i /><i /></span>}
      {m.order && (
        <div className="x-doc">
          <div><small>대상</small><b>{issue} · {m.order.target}</b></div>
          <div><small>지시</small><span>{m.order.text}</span></div>
          <div><small>변경</small><span>{m.order.change}</span></div>
          <div><small>확인</small><span>실행기 검사 통과 후 사람 승인</span></div>
          {m.order.phase === 'sent' ? (
            <button className="x-btn gray" disabled>✓ 전달됨 · {m.order.target} 다시 실행</button>
          ) : (
            <span className={`x-press${m.order.phase === 'press' ? ' on' : ''}`} style={{ ['--press' as string]: `${CONFIRM_MS / d.speed}ms` }}>
              {m.order.phase === 'press' && <span className="x-press-tag">데모: 자동</span>}
              <button className="x-btn blue sm">[{m.order.target}]로 보내기</button>
              {m.order.phase === 'press' && <span className="x-press-cur" aria-hidden="true" />}
            </span>
          )}
        </div>
      )}
      {m.cite && (
        <span className={`x-src x-msg-in ${m.cite.ok ? '' : 'bad'}`}>
          {m.cite.ok ? '✓' : '✕'} {m.cite.file}:{m.cite.line}{m.cite.note ? ` (${m.cite.note})` : ''}
          <code>{m.cite.text}</code>
        </span>
      )}
    </div>
  )
}

export function MiniSeq({ r }: { r: RecRun }) {
  const d = r.steps.P3
  return d?.participants && d.sequence ? <SeqDiagram parts={d.participants} msgs={d.sequence} compact /> : null
}
