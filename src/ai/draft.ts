import { draftBrief, type DraftOptions, type DraftResult } from './agents'
import { fallbacksOf, isLive, useAiSettings } from './settings'

/**
 * Draft a structured brief from plain English with whatever AI is set up:
 * Gemini if Google AI Studio is connected, otherwise the offline strategist.
 * Only the Brief Strategist runs (one model call at most); the journey is checked by rules.
 */
export function draftBriefWithSettings(input: string, opts: Pick<DraftOptions, 'signal' | 'onLog' | 'liveRouter'> = {}): Promise<DraftResult> {
  const s = useAiSettings.getState()
  return draftBrief(input, {
    ...opts,
    live: isLive(s),
    key: s.apiKey,
    models: { text: s.textModel, image: s.imageModel },
    fallbacks: fallbacksOf(s),
  })
}
