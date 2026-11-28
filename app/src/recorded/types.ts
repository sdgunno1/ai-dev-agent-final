// 실행 검증 기록(runs.json) 형식 — pipeline/agentflow/pipeline.py 가 만든다.
import runsJson from './runs.json'
import liveJson from './live_testplan_review.json'
import selftestJson from './selftest.json'

export interface Check { pass: boolean; detail: string }
export interface Case { name: string; file: string; outcome: string; message: string }
export interface PyRun { passed: number; failed: number; total: number; ms: number; exit_code: number; summary: string; cases: Case[] }
export interface Write { path: string; allowed: boolean; reason: string }
export interface Diff { path: string; add: number; del: number; text: string }
export interface Req { id: string; text: string; ac: string[] }
export interface TCase { id: string; name: string; covers: string[]; desc: string; by: 'ai' | 'human' }
export interface Gate { id: string; name: string; after: string; default: string; items?: string[]; reason?: string; by?: string; added?: TCase[] }
export interface Cite { file: string; line: number; text: string; found: boolean; attempt?: number | null }
export interface ChatItem { q: string; a: string; cite: Cite | null }
export interface Participant { id: string; name: string; kind: 'screen' | 'api' | 'service' | 'table' }
export interface SeqMsg { from: string; to: string; label: string; changed?: boolean }
export interface ErdTable { table: string; cols: { name: string; use: 'READ' | 'WRITE' | 'NEW'; note?: string }[] }

export interface Attempt {
  n: number
  note: string
  writes: Write[]
  diffs: Diff[]
  acceptance: PyRun
  regression: PyRun
  passed: boolean
  feedback: string
  snapshot: Record<string, string>
}

export interface RecIssue {
  issue_id: string
  type: string
  title: string
  requester: string
  priority: string
  created_at: string
  description: string
  acceptance_criteria: string[]
}

export interface RecRun {
  issue: RecIssue
  status: 'ready' | 'human_only' | 'escalated' | 'running'
  steps: {
    P1: { masked: string; findings: { type: string; original: string; replacement: string }[]; ms: number }
    P2: {
      summary: string; requirements: Req[]; risk_ai: string; risk_final: string; risk_reason: string
      risk_rule: { risk: string; human_only: boolean; reason: string }; questions: string[]; self_check: Check[]
    }
    P3?: {
      approach: string; changes: { file: string; change: string; covers: string[] }[]; out_of_scope: string[]; checks: Check[]
      participants?: Participant[]; sequence?: SeqMsg[]; erd?: ErdTable[]
    }
    P4?: {
      role: string; writes: Write[]; files: { path: string; content: string }[]
      cases: TCase[]; red_run: PyRun; checks: Check[]; digest: string
    }
    P5?: { role: string; attempts: Attempt[] }
    P7?: { verdict: string; findings: { severity: string; text: string; quote: string; quote_found: boolean; file: string; line: number }[]; facts: Check[]; diffs: Diff[] }
  }
  gates: Gate[]
  hidden?: PyRun
  answer?: string
  chat: Record<string, ChatItem[]>
  timeline: { step: string; actor: string; note: string; ms: number; level: string }[]
  meta: { recorded_at: string; python: string; ai_mode: string; max_round_trips: number; roles: Record<string, { label: string; write: string[] }> }
}

export const RUNS = runsJson as unknown as RecRun[]

export interface LiveRecord { issue_id: string; model: string; called_at: string; elapsed_ms: number; raw: string }
export const LIVE_TESTPLAN = liveJson as LiveRecord

export interface SelfTest { ran_at: string; passed: number; failed: number; total: number; seconds: number; cases: { name: string; outcome: string }[] }
export const SELFTEST = selftestJson as SelfTest
