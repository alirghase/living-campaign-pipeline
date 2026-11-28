import type { AgentId, Run } from '@/ai/agents'

/** The six stages a presenter talks through. The Copywriter and Art Director share one. */
export const STAGES: { agents: AgentId[]; label: string }[] = [
  { agents: ['strategist'], label: 'Brief' },
  { agents: ['router'], label: 'Route' },
  { agents: ['copywriter', 'artdirector'], label: 'Copy & concept' },
  { agents: ['imager'], label: 'Images' },
  { agents: ['qa'], label: 'Checks' },
  { agents: ['human'], label: 'People' },
]

export interface Phase {
  stage: number
  agents: AgentId[]
  who: string
  headline: string
  why: string
  progress?: { done: number; total: number; label: string }
  repair?: string
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Work out, in plain English, what the agent team is doing right now. */
export function currentPhase(run: Run): Phase {
  const s = run.steps
  const n = run.routing?.formats.length ?? run.creatives.length
  const nFormats = n ? plural(n, 'format') : 'every format'
  const aspects = new Set(run.creatives.map((c) => c.aspect)).size

  if (s.qa.status === 'running' || (s.imager.status === 'done' && s.qa.status === 'idle')) {
    const checked = run.creatives.filter((c) => c.status === 'ready').length
    const lastRepair = [...run.trace].reverse().find((e) => e.agent === 'qa' && e.kind === 'handoff' && / failed /.test(e.text))
    const fixing = run.creatives.some((c) => c.status === 'fixing')
    const m = lastRepair?.text.match(/^(.*?) failed (.*?)\. Sending back to the (.*?)\.$/)
    const recheck = !!run.uploadedVisual && s.human.status !== 'idle'
    return {
      stage: 4,
      agents: ['qa'],
      who: 'Brand & Compliance QA',
      headline: recheck
        ? `The QA agent is re-checking all ${plural(run.creatives.length, 'asset')} with the new key visual.`
        : `The QA agent is checking all ${plural(run.creatives.length, 'asset')} against 8 brand and compliance rules.`,
      why: 'Format, colours, logo, journey, copy length, legal disclaimer, tone and brief. Anything that fails goes straight back to be fixed before a person sees it.',
      progress: { done: checked, total: run.creatives.length, label: 'assets checked' },
      repair: fixing && m ? `Self-repair: the ${m[1]} failed ${m[2]}, so it has gone back to the ${m[3]}.` : undefined,
    }
  }

  if (s.imager.status === 'running' || (s.copywriter.status === 'done' && s.artdirector.status === 'done')) {
    const ready = new Set(run.creatives.filter((c) => c.status !== 'painting').map((c) => c.aspect)).size
    const live = run.mode === 'live'
    return {
      stage: 3,
      agents: ['imager'],
      who: 'Image Generator',
      headline: live
        ? `Gemini is painting one key visual, then re-framing it into ${plural(aspects, 'shape')} for the ${nFormats}.`
        : `The Image Generator is creating one key visual, then re-framing it into ${plural(aspects, 'shape')} for the ${nFormats}.`,
      why: 'From a tall Instagram story to a wide email header, every format shows the same homes and people, so it looks like one campaign.',
      progress: aspects ? { done: ready, total: aspects, label: 'shapes ready' } : undefined,
    }
  }

  if (s.copywriter.status === 'running' || s.artdirector.status === 'running' || s.router.status === 'done') {
    const copyBusy = s.copywriter.status !== 'done'
    const artBusy = s.artdirector.status !== 'done'
    const copyLine = `The Copywriter is writing three headline options for each of the ${nFormats}, sized to each channel's limit.`
    if (copyBusy && artBusy) {
      return {
        stage: 2,
        agents: ['copywriter', 'artdirector'],
        who: 'Copywriter & Art Director, in parallel',
        headline: copyLine,
        why: 'At the same time, the Art Director is choosing one visual idea that has to work everywhere, from a phone story to a thin web banner.',
      }
    }
    if (copyBusy) {
      return {
        stage: 2,
        agents: ['copywriter'],
        who: 'Copywriter',
        headline: copyLine,
        why: run.art ? `The Art Director has already set the concept: ${run.art.concept}` : 'The Art Director has already set the visual concept.',
      }
    }
    return {
      stage: 2,
      agents: ['artdirector'],
      who: 'Art Director',
      headline: 'The Art Director is choosing one visual idea that works everywhere, from a phone story to a thin web banner.',
      why: `The Copywriter has finished: ${n * 3} headline options are ready for you to choose from.`,
    }
  }

  if (s.router.status === 'running' || s.strategist.status === 'done') {
    return {
      stage: 1,
      agents: ['router'],
      who: 'Journey Router',
      headline: 'The Journey Router is deciding whether this is a Rental or a Shared Ownership campaign.',
      why: 'Each journey has its own templates, legal wording and approvers, so getting this right up front avoids a compliance risk later.',
    }
  }

  return {
    stage: 0,
    agents: ['strategist'],
    who: 'Brief Strategist',
    headline: 'The Brief Strategist is reading your request and turning it into a structured brief.',
    why: 'Objective, audience, insight and three key messages, so every agent after it works from the same approval-ready brief.',
  }
}
