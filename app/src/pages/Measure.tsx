// (기말) 측정 결과 — 실행 검증 기록 · 숨은 테스트 · 파이프라인 자체 테스트 · 실제 사내 실험 요약
import { Badge, Card, Kpis, PageHead, RiskBadge } from '../ui'
import { RUNS, SELFTEST } from '../recorded/types'

const STATUS: Record<string, [string, string]> = {
  ready: ['green', '배포 준비'],
  human_only: ['red', '사람 이관'],
  escalated: ['orange', '사람 개입'],
}

// 실제 사내 실험 요약 — 비공개 시스템, 수치만 (시스템 · 코드 · 데이터는 공개하지 않음)
const FIELD = [
  { k: '작은 변경 · 반복 30회', v: '28/30', p: 93, note: '무료 모델 · 무료 API 한도(429)로 멈춘 회차는 제외하고 집계' },
  { k: '큰 변경 · 16파일 460줄', v: '8/12', p: 67, note: '숨은 점검 12개 중 8개 (부분 성공 회차 예) — 인수 테스트가 경계 사례를 놓침' },
]

export default function Measure() {
  const auto = RUNS.filter(r => r.status === 'ready')
  const last = (r: (typeof RUNS)[number]) => r.steps.P5!.attempts[r.steps.P5!.attempts.length - 1]
  const accP = auto.reduce((n, r) => n + last(r).acceptance.passed, 0)
  const accT = auto.reduce((n, r) => n + last(r).acceptance.total, 0)
  const hidP = auto.reduce((n, r) => n + (r.hidden?.passed ?? 0), 0)
  const hidT = auto.reduce((n, r) => n + (r.hidden?.total ?? 0), 0)
  const trips = auto.reduce((n, r) => n + r.steps.P5!.attempts.length, 0)
  const blocked = RUNS.reduce((n, r) => n + (r.steps.P5?.attempts ?? []).reduce((m, a) => m + a.writes.filter(w => !w.allowed).length, 0), 0)

  return (
    <div className="page vf">
      <PageHead title="측정 결과" sub="AI 말이 아니라 실행 결과로 잰 값입니다. 숨은 테스트는 에이전트와 승인자에게 보이지 않는 평가용 테스트입니다." />

      <Kpis
        items={[
          { label: '샘플 이슈', value: `${RUNS.length}건`, foot: <span className="muted small">자동 {auto.length} · 사람 이관 {RUNS.length - auto.length}</span> },
          { label: '인수 테스트 (최종)', value: `${accP}/${accT}`, foot: <span className="muted small">코딩 전 작성</span> },
          { label: '숨은 테스트', value: `${hidP}/${hidT}`, foot: <span className="muted small">{Math.round((hidP / hidT) * 100)}% · 1건 놓침</span> },
          { label: '코딩 ↔ 검사 왕복', value: `평균 ${(trips / auto.length).toFixed(2)}회`, foot: <span className="muted small">최대 3회</span> },
          { label: '테스트 수정 시도', value: `${blocked}건 차단`, foot: <span className="muted small">권한 가드</span> },
        ]}
      />

      <Card title="이슈별 결과">
        <div className="table-wrap">
          <table className="tbl vf-tbl">
            <thead>
              <tr>
                <th>이슈</th><th>위험 (AI → 최종)</th><th>왕복</th><th>인수</th><th>회귀</th><th>숨은 테스트</th><th>결과</th>
              </tr>
            </thead>
            <tbody>
              {RUNS.map(r => {
                const a = r.steps.P5 ? last(r) : null
                const [tone, label] = STATUS[r.status] ?? ['gray', r.status]
                return (
                  <tr key={r.issue.issue_id}>
                    <td><span className="mono">{r.issue.issue_id}</span><br /><small className="muted">{r.issue.title}</small></td>
                    <td><RiskBadge risk={r.steps.P2.risk_ai} /> → <RiskBadge risk={r.steps.P2.risk_final} /></td>
                    <td>{a ? `${r.steps.P5!.attempts.length}회` : '—'}</td>
                    <td>{a ? `${a.acceptance.passed}/${a.acceptance.total}` : '—'}</td>
                    <td>{a ? `${a.regression.passed}/${a.regression.total}` : '—'}</td>
                    <td>
                      {r.hidden ? (
                        <>
                          <b className={r.hidden.failed ? 'err-t' : 'ok'}>{r.hidden.passed}/{r.hidden.total}</b>
                          {r.hidden.cases.filter(c => c.outcome !== 'passed').map(c => (
                            <div key={c.name} className="mono small err-t">{c.name}</div>
                          ))}
                        </>
                      ) : '—'}
                    </td>
                    <td><Badge tone={tone}>{label}</Badge></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="hint">
          ISSUE-1053: 요구사항은 “합계”를 10원 미만 절사인데 코드는 항목마다 절사했습니다. 인수 테스트가 항목 1개짜리만 확인해 통과했고, 숨은 테스트(15원 + 15원 = 30원)가 잡았습니다.
          G1에서 실제 AI에게 테스트 목록 점검을 맡겨도 이 사례는 찾지 못했습니다 → 사람의 테스트 목록 확인이 필요한 이유.
        </p>
      </Card>

      <div className="vf-two">
        <Card title="실제 사내 실험 요약" extra={<Badge tone="gray">비공개 시스템 · 수치만</Badge>}>
          <div className="vf-bars">
            {FIELD.map(f => (
              <div key={f.k}>
                <div className="vf-bar-h"><span>{f.k}</span><b>{f.v} ({f.p}%)</b></div>
                <div className="vf-bar"><i style={{ width: `${f.p}%` }} /></div>
                <small className="muted">{f.note}</small>
              </div>
            ))}
          </div>
          <ul className="plain vf-notes">
            <li>· 무료 API 한도(429)에 걸리면 긴 작업이 중간에 멈춤 → 단계마다 기록을 남기고 이어서 실행</li>
            <li>· 큰 변경의 실패 원인 대부분은 코드보다 “테스트가 놓친 경계 사례” → 요구사항 자기 점검 + 사람의 테스트 목록 확인을 공정에 추가</li>
          </ul>
        </Card>
        <Card title="파이프라인 자체 테스트" extra={<Badge tone={SELFTEST.failed ? 'red' : 'green'}>{SELFTEST.passed}/{SELFTEST.total} 통과</Badge>}>
          <ul className="vf-cases">
            {SELFTEST.cases.map(c => (
              <li key={c.name} className={c.outcome === 'passed' ? '' : 'bad'}>
                <Badge tone={c.outcome === 'passed' ? 'green' : 'red'}>{c.outcome === 'passed' ? '통과' : '실패'}</Badge>
                <span className="mono">{c.name}</span>
              </li>
            ))}
          </ul>
          <p className="hint">pytest · {SELFTEST.seconds}초 · {SELFTEST.ran_at.replace('T', ' ').slice(0, 16)}</p>
        </Card>
      </div>
    </div>
  )
}
