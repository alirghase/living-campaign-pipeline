import type { AgentId, TraceEvent } from '@/ai/agents'

/** A warning logged when a Gemini model was busy, out of quota or slow and the next one was tried. */
export const isModelSwitch = (e: TraceEvent) => e.kind === 'warn' && /Switching to \S+\.$/.test(e.text)

export type TraceItem =
  | { type: 'event'; key: string; agent: AgentId; event: TraceEvent }
  | { type: 'switches'; key: string; agent: AgentId; events: TraceEvent[] }
  | { type: 'tools'; key: string; agent: AgentId; name: string; events: TraceEvent[] }

const toolName = (e: TraceEvent) => e.text.match(/^[\w.]+/)?.[0] ?? e.text

/** Fewer, calmer lines: bursts of model switches collapse to one line per agent, and runs of the same tool call to one line. */
export function groupTrace(events: TraceEvent[]): TraceItem[] {
  const items: TraceItem[] = []
  for (const e of events) {
    if (isModelSwitch(e)) {
      // Join this agent's switch group if only other switch warnings have happened since (parallel agents interleave).
      let target: TraceItem | undefined
      for (let i = items.length - 1; i >= 0 && items[i].type === 'switches'; i--) {
        if (items[i].agent === e.agent) {
          target = items[i]
          break
        }
      }
      if (target?.type === 'switches') target.events.push(e)
      else items.push({ type: 'switches', key: `s${e.id}`, agent: e.agent, events: [e] })
      continue
    }
    const last = items[items.length - 1]
    if (e.kind === 'tool' && last?.agent === e.agent) {
      if (last.type === 'tools' && last.name === toolName(e)) {
        last.events.push(e)
        continue
      }
      if (last.type === 'event' && last.event.kind === 'tool' && toolName(last.event) === toolName(e)) {
        items[items.length - 1] = { type: 'tools', key: `t${last.event.id}`, agent: e.agent, name: toolName(e), events: [last.event, e] }
        continue
      }
    }
    items.push({ type: 'event', key: `e${e.id}`, agent: e.agent, event: e })
  }
  // Only collapse tool calls when there are three or more of them.
  return items.flatMap((it) => (it.type === 'tools' && it.events.length < 3 ? it.events.map((ev) => ({ type: 'event' as const, key: `e${ev.id}`, agent: ev.agent, event: ev })) : [it]))
}

/** "Switched model 3× because Google was busy · now on gemini-3.6-flash" */
export function describeSwitches(events: TraceEvent[]) {
  const text = events.map((e) => e.text).join(' ')
  const reasons: string[] = []
  if (/high demand|Rate limited|No answer|Network error|HTTP 5|server/i.test(text)) reasons.push('Google was busy')
  if (/tier|quota/i.test(text)) reasons.push('this key hit a usage limit')
  if (/not available/i.test(text)) reasons.push("a model wasn't available")
  const n = events.length
  const to = events[n - 1].text.match(/Switching to (\S+)\.$/)?.[1]
  return {
    label: `Switched model ${n === 1 ? 'once' : `${n}×`}${reasons.length ? ` because ${reasons.join(' and ')}` : ''}`,
    to,
  }
}
