// 자동 진행 데모 상태 — 단계 화면이 읽는다 (t = 이 단계에 들어온 뒤 흐른 데모 시간, ms, 1배속 기준)
import { createContext, useContext, useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/** 챗봇 장면 진행: done = 끝난 장면, cur = 재생 중인 장면, ct = 그 장면에 들어온 뒤 흐른 시간 (ms) */
export interface ChatPlay { done: string[]; cur: string | null; ct: number }
export interface DemoState { on: boolean; t: number; approving: boolean; speed: number; playing: boolean; chat: ChatPlay }
export const NO_CHAT: ChatPlay = { done: [], cur: null, ct: 0 }
export const DemoCtx = createContext<DemoState>({ on: false, t: 0, approving: false, speed: 1, playing: false, chat: NO_CHAT })
export const useDemo = () => useContext(DemoCtx)

/** 승인 단계에서 자동 승인 동작을 보여 주는 시간 */
export const APPROVE_MS = 2600

/** 데모 시간이 at(ms)을 지나면 한 번 화면을 그 요소로 옮긴다 */
export function useDemoScroll(ref: RefObject<HTMLElement | null>, at: number | 'approving', block: ScrollLogicalPosition = 'center') {
  const d = useDemo()
  const done = useRef(false)
  const hit = at === 'approving' ? d.approving : d.t >= at
  useEffect(() => {
    if (!d.on || done.current || !hit || !ref.current) return
    done.current = true
    ref.current.scrollIntoView({ behavior: 'smooth', block })
  }, [d.on, hit, ref, block])
}

/** 자동 승인 동작 시간 (CSS 애니메이션 길이, 배속 반영) */
export const pressStyle = (d: DemoState) => ({ ['--press' as string]: `${APPROVE_MS / d.speed}ms` })

/** 자동 진행 데모로 재생하는 요청 (구현 1차 실패 → 자가 수정 → 통과 기록이 있는 건) */
export const DEMO_ID = 'ISSUE-1051'
