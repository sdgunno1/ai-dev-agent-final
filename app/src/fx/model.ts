// 최종 화면 공통: 공정 단계 · 재생 위치 · 등급 표기
import { RUNS } from '../recorded/types'
import type { Attempt, RecRun } from '../recorded/types'

export type Key = 'P1' | 'P2' | 'P3' | 'P4' | 'G1' | 'P5' | 'P6' | 'P7' | 'G4' | 'G0' | 'G5' | 'END'
export interface Ev { key: Key; n?: number }

export type Kind = 'ai' | 'human' | 'auto'
export const NODES: { key: Key; label: string; kind: Kind; actor: string; sub?: string }[] = [
  { key: 'P1', label: '접수', kind: 'auto', actor: '실행기', sub: '개인정보 가림' },
  { key: 'P2', label: 'AI 분석', kind: 'ai', actor: '분석 AI' },
  { key: 'P3', label: '설계', kind: 'ai', actor: '설계 AI' },
  { key: 'P4', label: '테스트 작성', kind: 'ai', actor: '테스트 AI', sub: '코딩 전' },
  { key: 'G1', label: '설계 승인', kind: 'human', actor: '사람', sub: '목록 확인' },
  { key: 'P5', label: '구현', kind: 'ai', actor: '코딩 AI' },
  { key: 'P6', label: '테스트', kind: 'auto', actor: '실행기 · pytest' },
  { key: 'P7', label: 'AI 리뷰', kind: 'ai', actor: '리뷰 AI' },
  { key: 'G4', label: '배포 승인', kind: 'human', actor: '사람' },
]
export const NODE = Object.fromEntries(NODES.map(n => [n.key, n])) as Record<string, (typeof NODES)[number]>

export function eventsOf(r: RecRun): Ev[] {
  const ev: Ev[] = [{ key: 'P1' }]
  if (r.status === 'running') return ev // 새로 접수된 요청 (녹화 없음)
  ev.push({ key: 'P2' })
  if (r.status === 'human_only') return [...ev, { key: 'G0' }]
  ev.push({ key: 'P3' }, { key: 'P4' }, { key: 'G1' })
  r.steps.P5?.attempts.forEach(a => ev.push({ key: 'P5', n: a.n }, { key: 'P6', n: a.n }))
  if (r.status === 'escalated') return [...ev, { key: 'G5' }]
  return [...ev, { key: 'P7' }, { key: 'G4' }, { key: 'END' }]
}

export const isGate = (k: Key) => k === 'G1' || k === 'G4'

/** 처음 열었을 때의 진행 위치 (실제 운영처럼 요청마다 다른 단계에 있게) */
export const START_AT: Record<string, Ev> = {
  'ISSUE-1051': { key: 'P5', n: 1 },
  'ISSUE-1052': { key: 'G4' },
  'ISSUE-1053': { key: 'G1' },
  'ISSUE-1054': { key: 'G0' },
}

export function startPos(r: RecRun) {
  const ev = eventsOf(r)
  const s = START_AT[r.issue.issue_id]
  const i = s ? ev.findIndex(e => e.key === s.key && (s.n === undefined || e.n === s.n)) : 0
  return Math.max(1, i + 1)
}

const T: Record<string, string> = { 낮음: 'T1', 보통: 'T2', 높음: 'T3' }
export function gradeOf(r: RecRun) {
  if (r.status === 'human_only') return { t: 'T4', label: '사람 처리' }
  const risk = r.steps.P2?.risk_final
  return risk ? { t: T[risk], label: risk } : { t: '—', label: '분석 전' }
}
export const gradeT = (risk: string) => T[risk] ?? '—'

export const TYPE_KO: Record<string, string> = { feature: '기능', bug: '버그' }
export const deptOf = (r: RecRun) => r.issue.requester.split('/')[0].trim()

export function attemptAt(r: RecRun, n?: number): Attempt | undefined {
  const at = r.steps.P5?.attempts ?? []
  return n ? at.find(a => a.n === n) : at[at.length - 1]
}

/** 지금까지 공개된 마지막 검사 결과 */
export function lastCheck(r: RecRun, shown: Ev[]): Attempt | undefined {
  const p6 = shown.filter(e => e.key === 'P6')
  return p6.length ? attemptAt(r, p6[p6.length - 1].n) : undefined
}

export function stats(shown: Ev[], approved: number) {
  const ai = shown.filter(e => ['P2', 'P3', 'P4', 'P5', 'P7'].includes(e.key)).length
  const fixes = Math.max(0, shown.filter(e => e.key === 'P5').length - 1)
  return { human: approved, ai, fixes }
}

export const caseOf = (r: RecRun, testName: string) => r.steps.P4?.cases.find(c => c.name === testName)

export const RUN_IDS = RUNS.map(r => r.issue.issue_id)
