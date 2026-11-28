// 최종 화면 — 공정 현황 · 요청 접수 · 전체 요청 · 측정 결과, 요청 상세가 중심
import { useState } from 'react'
import { RUNS } from './recorded/types'
import type { RecRun } from './recorded/types'
import Detail from './fx/Detail'
import type { Progress } from './fx/Detail'
import { AllRequests, Intake, Measure, Status } from './fx/Pages'
import { eventsOf, isGate, startPos } from './fx/model'
import V1App from './V1App'
import AutoPlay from './fx/autoplay'
import { DEMO_ID } from './fx/demo'
import './fx/fx.css'

type Page = 'status' | 'intake' | 'all' | 'measure'
const NAV: [Page, string][] = [['status', '공정 현황'], ['intake', '요청 접수'], ['all', '전체 요청'], ['measure', '측정 결과']]

export default function App() {
  const [page, setPage] = useState<Page>('status')
  const [detail, setDetail] = useState<string | null>(null)
  const [v1, setV1] = useState(false)
  // 주소 끝이 #auto 이면 바로 자동 진행 데모
  const [auto, setAuto] = useState(() => window.location.hash === '#auto')
  const [runs, setRuns] = useState<RecRun[]>(RUNS)
  const [prog, setProg] = useState<Record<string, Progress>>(() =>
    Object.fromEntries(
      RUNS.map(r => {
        const pos = startPos(r)
        // 시작 위치보다 앞에 있는 승인 지점은 이미 승인된 것으로 둔다
        const approved = eventsOf(r).flatMap((e, i) => (isGate(e.key) && i < pos - 1 ? [i] : []))
        return [r.issue.issue_id, { pos, approved }]
      }),
    ),
  )
  if (v1) return <V1App onExit={() => setV1(false)} />
  const demoRun = runs.find(r => r.issue.issue_id === DEMO_ID)
  const startAuto = () => {
    setAuto(true)
    window.scrollTo(0, 0)
  }
  const stopAuto = () => {
    setAuto(false)
    if (window.location.hash === '#auto') history.replaceState(null, '', window.location.pathname + window.location.search)
    window.scrollTo(0, 0)
  }

  const open = (id: string) => {
    setDetail(id)
    window.scrollTo(0, 0)
  }
  const go = (p: Page) => {
    setPage(p)
    setDetail(null)
    setAuto(false)
    window.scrollTo(0, 0)
  }
  const run = detail ? runs.find(r => r.issue.issue_id === detail) : undefined

  return (
    <div className="fx">
      <header className="x-top">
        <div className="x-logo">AI 개발 공정 에이전트</div>
        <nav>
          {NAV.map(([p, l]) => (
            <button key={p} className={page === p && !detail && !auto ? 'on' : page === p ? 'on soft' : ''} onClick={() => go(p)}>{l}</button>
          ))}
        </nav>
        <div className="r">
          {!auto && demoRun && <button className="x-auto" onClick={startAuto}>▶ 자동 진행</button>}
          <button className="x-v1" onClick={() => setV1(true)} title="중간 발표 버전">v1</button>
          <span>관리자</span>
        </div>
      </header>
      {auto && demoRun ? (
        <AutoPlay key="auto" r={demoRun} onExit={stopAuto} />
      ) : run ? (
        <Detail r={run} prog={prog[run.issue.issue_id]} setProg={p => setProg(s => ({ ...s, [run.issue.issue_id]: p }))} back={() => go(page === 'intake' ? 'status' : page)} />
      ) : page === 'status' ? (
        <Status runs={runs} prog={prog} open={open} onAuto={demoRun ? startAuto : undefined} />
      ) : page === 'all' ? (
        <AllRequests runs={runs} prog={prog} open={open} />
      ) : page === 'intake' ? (
        <Intake
          add={r => {
            setRuns(s => [...s, r])
            setProg(s => ({ ...s, [r.issue.issue_id]: { pos: 1, approved: [] } }))
            open(r.issue.issue_id)
          }}
        />
      ) : (
        <Measure />
      )}
      <footer className="x-foot">AI 단계 응답: <span className="x-tag rec">녹화</span> 미리 기록한 응답 · 테스트 실행 · 변경 · 차단은 실제 실행 결과 · 챗봇 질문은 <span className="x-tag ai">실제 AI</span> (키 없는 무료 공개 API) · 모든 요청 · 인물은 가상 데이터</footer>
    </div>
  )
}
