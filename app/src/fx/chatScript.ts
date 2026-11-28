// 자동 진행 데모의 공정 챗봇 장면 — 사람이 묻고(녹화 답변) 지시하는(지시서) 모습을 시간의 함수로 그린다
// 내용은 녹화 기록에서만 가져온다: 질문 · 답변 · 인용 줄 = r.chat, 지시 결과 = 설계 승인 때 사람이 더한 테스트 케이스
import type { RecRun, TCase } from '../recorded/types'
import type { Key } from './model'
import type { ChatPlay, DemoState } from './demo'

export type SceneId = 'order' | 'ask'
export interface SceneDef { id: SceneId; key: Key; n?: number; at: number }

/** 지시 문장 — 녹화된 설계 승인 기록(16일 정확히 경계 추가)과 같은 뜻 */
const ORDER_TEXT = '16일 딱 맞는 출장도 경계 테스트로 넣어줘'

export function scenesFor(r: RecRun): SceneDef[] {
  const out: SceneDef[] = []
  if (addedCase(r)) out.push({ id: 'order', key: 'G1', at: 1200 })
  if (r.chat?.P6?.[0] && r.steps.P5?.attempts.some(a => !a.passed)) out.push({ id: 'ask', key: 'P6', n: r.steps.P5.attempts.find(a => !a.passed)!.n, at: 4600 })
  return out
}

export const addedCase = (r: RecRun): TCase | undefined => r.gates.find(g => g.id === 'G1')?.added?.[0]

const TYPE0 = 400
const ASK_CH = 110
const ORDER_CH = 95
const TOKEN_MS = 80
export const CONFIRM_MS = 1800

function askTimes(r: RecRun) {
  const it = r.chat.P6[0]
  const typeEnd = TYPE0 + [...it.q].length * ASK_CH
  const sent = typeEnd + 650
  const stream = sent + 1100
  const tokens = it.a.split(/(\s+)/)
  const streamEnd = stream + Math.ceil(tokens.length / 2) * TOKEN_MS
  const cite = streamEnd + 250
  return { it, typeEnd, sent, stream, tokens, streamEnd, cite, end: cite + 2600 }
}

function orderTimes() {
  const typeEnd = TYPE0 + [...ORDER_TEXT].length * ORDER_CH
  const docPress = typeEnd + 200
  const doc = docPress + 550
  const confirm = doc + 600
  const delivered = confirm + CONFIRM_MS
  const rerun = delivered + 250
  const rerunDone = rerun + 1400
  return { typeEnd, docPress, doc, confirm, delivered, rerun, rerunDone, end: rerunDone + 2200 }
}

export function sceneLen(r: RecRun, id: SceneId) {
  return id === 'ask' ? askTimes(r).end : orderTimes().end
}

export interface DemoMsg {
  id: string
  role: 'u' | 'a'
  tag?: 'rec' | 'doc' | 'log'
  text?: string
  streaming?: boolean
  thinking?: boolean
  cite?: { file: string; line: number; text: string; ok: boolean; note?: string } | null
  order?: { target: string; text: string; change: string; phase: 'wait' | 'press' | 'sent' }
  running?: boolean
}

export interface DemoChatView { msgs: DemoMsg[]; input: string; typing: boolean; press: 'send' | 'doc' | null; caption: string }

function askView(r: RecRun, ct: number): DemoChatView {
  const s = askTimes(r)
  const q = [...s.it.q]
  const msgs: DemoMsg[] = []
  let input = ''
  let caption = '사람이 공정 챗봇에 묻습니다 — 테스트가 왜 실패했나요?'
  if (ct < s.sent) input = q.slice(0, Math.max(0, Math.floor((ct - TYPE0) / ASK_CH))).join('')
  else msgs.push({ id: 'ask-q', role: 'u', text: s.it.q })
  if (ct >= s.sent && ct < s.stream) {
    msgs.push({ id: 'ask-a', role: 'a', tag: 'rec', thinking: true })
    caption = '챗봇이 이 단계의 테스트 결과와 코드를 찾는 중'
  }
  if (ct >= s.stream) {
    const n = Math.min(s.tokens.length, Math.floor((ct - s.stream) / TOKEN_MS) * 2 + 1)
    const c = s.it.cite
    msgs.push({
      id: 'ask-a', role: 'a', tag: 'rec', text: s.tokens.slice(0, n).join(''), streaming: ct < s.streamEnd,
      cite: c && ct >= s.cite ? { file: c.file, line: c.line, text: c.text, ok: c.found, note: c.attempt ? `${c.attempt}차 코드` : undefined } : null,
    })
    caption = c ? `녹화 답변 — 인용한 코드 줄 ${c.file.split('/').pop()}:${c.line}은 실행기가 실제 코드에서 확인` : '녹화 답변'
  }
  return { msgs, input, typing: ct >= TYPE0 && ct < s.sent, press: ct >= s.typeEnd && ct < s.sent ? 'send' : null, caption }
}

function orderView(r: RecRun, ct: number): DemoChatView {
  const s = orderTimes()
  const c = addedCase(r)!
  const msgs: DemoMsg[] = []
  let input = ''
  let caption = '사람이 공정 챗봇에 지시합니다 — 경계 테스트 하나 더'
  if (ct < s.doc) input = [...ORDER_TEXT].slice(0, Math.max(0, Math.floor((ct - TYPE0) / ORDER_CH))).join('')
  if (ct >= s.docPress) caption = '[지시서로] — 대상 단계와 바뀔 내용을 지시서로 정리합니다'
  if (ct >= s.doc) {
    msgs.push({ id: 'order-q', role: 'u', text: ORDER_TEXT })
    msgs.push({
      id: 'order-doc', role: 'a', tag: 'doc',
      order: { target: '테스트 작성', text: ORDER_TEXT, change: `${c.id} 추가 · ${c.desc} (${c.covers.join(', ')})`, phase: ct < s.confirm ? 'wait' : ct < s.delivered ? 'press' : 'sent' },
    })
  }
  if (ct >= s.confirm && ct < s.delivered) caption = '데모: 자동 확인 — 실제 운영에서는 사람이 이 버튼을 누릅니다'
  if (ct >= s.rerun) {
    const red = r.steps.P4?.red_run.cases.find(x => x.name === c.name)
    const done = ct >= s.rerunDone
    msgs.push({
      id: 'order-log', role: 'a', tag: 'log', running: !done,
      text: done ? `테스트 작성 다시 실행 → ${c.id} 추가 · 변경 전 코드에서 ${red?.outcome === 'failed' ? '실패 확인' : red?.outcome ?? '실행'}` : '테스트 AI가 테스트 작성을 다시 실행하는 중',
    })
    caption = `테스트 작성 단계가 다시 실행되어 ${c.id} 케이스가 테스트 목록에 들어갑니다`
  }
  return { msgs, input, typing: ct >= TYPE0 && ct < s.doc, press: ct >= s.docPress && ct < s.doc ? 'doc' : null, caption }
}

export function sceneView(r: RecRun, id: string, ct: number): DemoChatView {
  return id === 'ask' ? askView(r, ct) : orderView(r, ct)
}

/** 끝난 장면 + 재생 중인 장면을 합친 챗봇 화면 */
export function chatView(r: RecRun, c: ChatPlay): DemoChatView {
  const msgs: DemoMsg[] = []
  c.done.forEach(id => msgs.push(...sceneView(r, id, Infinity).msgs))
  if (!c.cur) return { msgs, input: '', typing: false, press: null, caption: '' }
  const v = sceneView(r, c.cur, c.ct)
  return { ...v, msgs: [...msgs, ...v.msgs] }
}

/** 지시서가 반영되어 사람 추가 케이스가 테스트 목록에 들어갔는지 (데모가 아니면 기록 그대로) */
export function instructed(d: DemoState) {
  if (!d.on) return true
  return d.chat.done.includes('order') || (d.chat.cur === 'order' && d.chat.ct >= orderTimes().rerunDone)
}

/** 지시서 때문에 테스트 작성 단계가 다시 실행되는 중인지 */
export function rerunning(d: DemoState) {
  const s = orderTimes()
  return d.on && d.chat.cur === 'order' && d.chat.ct >= s.rerun && d.chat.ct < s.rerunDone
}
