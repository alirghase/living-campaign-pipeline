import type { AgentRunSummary, Asset, VisualSource } from '@/data/types'
import { fmtDuration } from './time'

export const VISUAL_LABEL: Record<VisualSource, string> = {
  gemini: 'Gemini photo',
  pollinations: 'Free Pollinations image',
  upload: 'Photo uploaded by a person',
  illustration: 'Brand illustration',
}

/** A short duration with seconds, for agent runs that take seconds rather than days. */
export function fmtSpan(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  return fmtDuration(ms)
}

export const isAgentMade = (a: Pick<Asset, 'runId'>) => !!a.runId

export type RunStage = 'In approval' | 'Changes requested' | 'Approved' | 'Live' | 'Removed'

/** Where a handed-off run's assets are now, read from the live store. */
export function runProgress(run: Pick<AgentRunSummary, 'runId'>, assets: Asset[]) {
  const own = assets.filter((a) => a.runId === run.runId)
  const approved = own.filter((a) => a.stage === 'approved' || a.stage === 'published').length
  const published = own.filter((a) => a.stage === 'published').length
  const inApproval = own.filter((a) => a.stage === 'approval').length
  const returned = own.filter((a) => a.stage === 'creation' || a.stage === 'qa').length
  const stage: RunStage = !own.length
    ? 'Removed'
    : published === own.length
      ? 'Live'
      : approved === own.length
        ? 'Approved'
        : returned
          ? 'Changes requested'
          : 'In approval'
  return { total: own.length, approved, published, inApproval, returned, stage }
}
