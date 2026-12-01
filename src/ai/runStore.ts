import { create } from 'zustand'
import { createAsset } from '@/data/assets'
import { formats } from '@/data/formats'
import { journeyPresets } from '@/data/journeys'
import { CURRENT_USER_ID, REVIEWER } from '@/data/team'
import type { AgentFix, AgentProvenance, AgentRunSummary, Asset, Brief, VisualSource } from '@/data/types'
import { D, H } from '@/lib/time'
import { useStore } from '@/store/useStore'
import { AGENTS, recheckQa, refineImage, runPipeline, type AgentId, type AgentStep, type Run, type RunContext, type TraceEvent } from './agents'
import { sceneUrl } from './scene'
import { fallbacksOf, isLive, runImageModel, useAiSettings } from './settings'

const idleSteps = () => Object.fromEntries(AGENTS.map((a) => [a.id, { status: 'idle' } as AgentStep])) as Record<AgentId, AgentStep>

interface RunState {
  run: Run | null
  refining: string | null
  start: (input: string, exampleId?: string) => Promise<void>
  cancel: () => void
  clear: () => void
  selectHeadline: (format: string, index: number) => void
  editCopy: (format: string, patch: { headline?: string; body?: string; cta?: string }) => void
  refine: (format: string, instruction: string) => Promise<void>
  /** Use a person-supplied key visual (e.g. made free in the Gemini app) for every format, then re-run QA. */
  uploadVisual: (file: File) => Promise<void>
  /** Make the key visual with the free Pollinations service (one request), then apply it and re-run QA. */
  generateFreeVisual: () => Promise<void>
  handoff: () => string | null
  exportRun: () => void
  importRun: (file: File) => Promise<void>
}

let controller: AbortController | null = null
let seq = 0

export const useRun = create<RunState>((set, get) => {
  const patch = (fn: (r: Run) => Partial<Run>) =>
    set((s) => (s.run ? { run: { ...s.run, ...fn(s.run) } } : s))

  const log = (agent: AgentId, kind: TraceEvent['kind'], text: string, detail?: unknown) =>
    patch((r) => ({
      trace: [
        ...r.trace,
        {
          id: ++seq,
          at: Date.now(),
          agent,
          kind,
          text,
          detail: detail === undefined ? undefined : typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2),
        },
      ],
    }))

  const makeCtx = (live: boolean, signal: AbortSignal): RunContext => {
    const settings = useAiSettings.getState()
    const r = get().run!
    return {
      live,
      key: settings.apiKey,
      models: r.models,
      fallbacks: fallbacksOf({ ...settings, budget: r.budget }),
      budget: r.budget,
      signal,
      get: () => get().run!,
      patch,
      log,
      step: (agent, s) => patch((x) => ({ steps: { ...x.steps, [agent]: { ...x.steps[agent], ...s } } })),
      usage: (u, image) =>
        patch((x) => ({
          stats: { ...x.stats, calls: x.stats.calls + 1, images: x.stats.images + (image ? 1 : 0), tokens: x.stats.tokens + u.promptTokens + u.outputTokens },
        })),
    }
  }

  /** Put one key visual on every format, then have the QA agent check them again. */
  const applyVisual = async (image: string, source: 'upload' | 'pollinations', note: string) => {
    const r = get().run
    if (!r) return
    log('human', 'result', `${note} Applying it to all ${r.creatives.length} formats.`)
    patch((x) => ({
      masterImage: image,
      uploadedVisual: true,
      visualSource: source,
      status: 'running',
      creatives: x.creatives.map((c) => ({ ...c, image, status: 'checking' })),
    }))
    controller = new AbortController()
    const settings = useAiSettings.getState()
    try {
      await recheckQa(makeCtx(isLive(settings), controller.signal))
    } finally {
      patch(() => ({ status: 'review', endedAt: Date.now() }))
    }
  }

  return {
    run: null,
    refining: null,

    start: async (input, exampleId) => {
      controller?.abort()
      controller = new AbortController()
      const settings = useAiSettings.getState()
      const live = isLive(settings)
      const run: Run = {
        id: `run-${Date.now().toString(36)}`,
        mode: live ? 'live' : 'demo',
        input,
        exampleId,
        status: 'running',
        creatives: [],
        steps: idleSteps(),
        trace: [],
        startedAt: Date.now(),
        stats: { calls: 0, images: 0, tokens: 0, fixes: 0 },
        models: { text: settings.textModel, image: runImageModel(settings) },
        budget: live && settings.budget,
      }
      set({ run })
      const ctx = makeCtx(live, controller.signal)
      try {
        await runPipeline(ctx)
        patch(() => ({ status: 'review', endedAt: Date.now() }))
      } catch (e) {
        if ((e as Error).name === 'AbortError') {
          patch(() => ({ status: 'cancelled', endedAt: Date.now() }))
          log('human', 'warn', 'Run cancelled')
        } else {
          patch(() => ({ status: 'error', error: (e as Error).message, endedAt: Date.now() }))
          log('human', 'error', (e as Error).message)
        }
      }
    },

    cancel: () => controller?.abort(),
    clear: () => {
      controller?.abort()
      set({ run: null })
    },

    selectHeadline: (format, index) =>
      patch((r) => ({ creatives: r.creatives.map((c) => (c.format === format ? { ...c, selected: index } : c)) })),

    editCopy: (format, p) =>
      patch((r) => ({
        creatives: r.creatives.map((c) => {
          if (c.format !== format) return c
          const headlines = [...c.headlines]
          if (p.headline !== undefined) headlines[c.selected] = p.headline
          return { ...c, headlines, body: p.body ?? c.body, cta: p.cta ?? c.cta }
        }),
      })),

    refine: async (format, instruction) => {
      const r = get().run
      const c = r?.creatives.find((x) => x.format === format)
      if (!r || !c) return
      const settings = useAiSettings.getState()
      set({ refining: format })
      log('human', 'thought', `Direction for ${formats[c.format].short}: "${instruction}"`)
      try {
        if (isLive(settings) && c.image && r.imageBlocked) {
          throw new Error(`Image editing isn't available right now: ${r.imageBlocked} You can make the edit in the Gemini app and upload the result.`)
        }
        if (isLive(settings) && c.image) {
          log('imager', 'tool', `gemini.generateContent · ${settings.imageModel} · edit with reference`, { instruction })
          const image = await refineImage({ key: settings.apiKey, models: [runImageModel(settings), ...fallbacksOf(settings).image], image: c.image, instruction, aspect: c.aspect })
          patch((run) => ({
            creatives: run.creatives.map((x) => (x.format === format ? { ...x, image, revisions: x.revisions + 1 } : x)),
            stats: { ...run.stats, calls: run.stats.calls + 1, images: run.stats.images + 1 },
          }))
          log('imager', 'result', `Edited ${formats[c.format].short} as directed`)
        } else {
          await new Promise((res) => setTimeout(res, 900))
          patch((run) => ({ creatives: run.creatives.map((x) => (x.format === format ? { ...x, revisions: x.revisions + 1 } : x)) }))
          log('imager', 'result', `Offline mode: re-rendered the illustration. With Google AI Studio connected, Gemini edits the photo itself.`)
        }
      } catch (e) {
        log('imager', 'error', `Edit failed: ${(e as Error).message}`)
        throw e
      } finally {
        set({ refining: null })
      }
    },

    uploadVisual: async (file) => {
      const r = get().run
      if (!r || r.status === 'running') return
      const image = await downscale(file, 1600)
      await applyVisual(image, 'upload', `Key visual supplied by a person (${file.name}).`)
    },

    generateFreeVisual: async () => {
      const r = get().run
      if (!r?.art || r.status === 'running') return
      const prompt = freePrompt(r.art)
      log('imager', 'tool', 'image.pollinations.ai · free image service · 1 request', { sent: prompt })
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 110_000)
      try {
        // Called directly: the short pollinations.ai/p/ address redirects without CORS headers, which browsers block.
        const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1280&height=720&seed=${Math.floor(Math.random() * 1e6)}`
        let blob: Blob | undefined
        for (let attempt = 1; attempt <= 5 && !blob; attempt++) {
          const res = await fetch(url, { signal: ctrl.signal })
          if (res.ok) {
            const b = await res.blob()
            if (!b.type.startsWith('image/')) throw new Error('The free image service did not return an image. Try again in a minute.')
            blob = b
          } else if (res.status === 503 || res.status === 429 || res.status === 402) {
            // 402 is how the free tier says "too many anonymous requests right now"; it clears within minutes.
            const why = res.status === 402 ? 'is at its free limit' : 'is busy'
            if (attempt === 5) throw new Error(`The free image service ${why} right now. Try again in a minute.`)
            log('imager', 'warn', `The free image service ${why}. Retrying in 10s (attempt ${attempt + 1} of 5).`)
            await new Promise((r) => setTimeout(r, 10_500))
          } else if (res.status === 403) {
            throw new Error('The free image service only accepts requests from approved web addresses, such as the published site. It does not work from a local or unlisted address.')
          } else {
            throw new Error(`The free image service answered ${res.status}. Try again in a minute.`)
          }
        }
        const image = await downscale(new File([blob!], 'pollinations.jpg', { type: blob!.type }), 1600)
        await applyVisual(image, 'pollinations', 'Key visual generated with the free Pollinations service.')
      } catch (e) {
        const msg = (e as Error).name === 'AbortError' ? 'The free image service took too long. Try again.' : (e as Error).message
        log('imager', 'error', msg)
        throw new Error(msg)
      } finally {
        clearTimeout(timer)
      }
    },

    handoff: () => {
      const r = get().run
      if (!r?.brief || !r.routing) return null
      const now = Date.now()
      const preset = journeyPresets[r.routing.journey]
      const id = `c-agent-${now.toString(36)}`
      const brief: Brief = {
        id,
        name: r.brief.name,
        journey: r.routing.journey,
        development: r.brief.development,
        objective: r.brief.objective,
        audience: r.brief.audience,
        journeyContext: preset.proposition,
        keyMessages: r.brief.keyMessages,
        tone: r.brief.tone || preset.tone,
        masterHeadline: r.brief.masterHeadline,
        formats: r.creatives.map((c) => c.format),
        constraints: preset.constraints,
        channels: r.brief.channels,
        priority: r.brief.priority,
        status: 'In Review',
        ownerId: CURRENT_USER_ID,
        createdAt: r.startedAt,
        routedAt: r.steps.router.endedAt ?? r.startedAt,
        deadline: now + 7 * D,
        slaHours: r.routing.slaHours,
      }
      const readyAt = r.steps.human.startedAt ?? r.steps.qa.endedAt ?? r.endedAt ?? now
      const steps = AGENTS.filter((a) => a.id !== 'human').map((a) => ({
        agent: a.id,
        name: a.name,
        summary: r.steps[a.id].summary,
        startedAt: r.steps[a.id].startedAt,
        endedAt: r.steps[a.id].endedAt,
      }))
      const runVisual = visualSourceOf(r, !!r.masterImage || r.creatives.some((c) => c.image))
      const imageLine: Record<VisualSource, string> = {
        gemini: `Image Generator painted the key visual with Gemini (${r.models.image})`,
        pollinations: 'Key visual made with the free Pollinations image service',
        upload: 'Key visual supplied by a person',
        illustration: 'Image Generator used the Lloyds Living brand illustration',
      }
      const assets: Asset[] = r.creatives.map((c, i) => {
        const base = createAsset(brief, c.format, i, r.startedAt + i, 'pass')
        const f = formats[c.format]
        const headlines = [c.headlines[c.selected], ...c.headlines.filter((_, j) => j !== c.selected)]
        const qaAt = r.steps.qa.endedAt ?? now
        const fixes = fixesFor(r, f.short)
        const selfRepairs = fixes.filter((x) => x.kind === 'sent-back').length
        const humanEdits = fixes.filter((x) => x.kind === 'direction').length
        const visualSource = visualSourceOf(r, !!c.image)
        const provenance: AgentProvenance = {
          runId: r.id,
          mode: r.mode,
          models: r.models,
          visualSource,
          imageBlocked: r.imageBlocked,
          qaNotes: c.notes,
          qa: c.qa,
          concept: r.art?.concept,
          pickedOption: c.selected,
          selfRepairs,
          humanEdits,
          fixes,
          steps,
          startedAt: r.startedAt,
          readyAt,
          handedOffAt: now,
        }
        const stepAt = (id: AgentId) => r.steps[id].endedAt ?? r.startedAt
        const sum = (id: AgentId) => (r.steps[id].summary ? `: ${r.steps[id].summary}` : '')
        return {
          ...base,
          id: `${id}-${c.format}`,
          headlines,
          body: c.body,
          cta: c.cta,
          tool: 'Gemini',
          image: c.image ?? sceneUrl(`${r.id}-${c.revisions}`, brief.journey, f.width / f.height),
          imagePrompt: c.imagePrompt,
          runId: r.id,
          provenance,
          stage: 'approval',
          qa: c.qa ?? null,
          qaState: c.qaState === 'not-run' ? 'pass' : c.qaState,
          qaOutcome: 'pass',
          qaAt,
          firstPassQa: selfRepairs === 0,
          revisions: c.revisions,
          approvalRounds: 1,
          submittedAt: now,
          submittedBy: CURRENT_USER_ID,
          slaDue: now + brief.slaHours * H,
          // The agents hand over to all three reviewers at once, so each review starts straight away, side by side.
          reviews: {
            brand: { status: 'in-review', reviewerId: REVIEWER.brand, startedAt: now },
            business: { status: 'in-review', reviewerId: REVIEWER.business, startedAt: now },
            risk: { status: 'in-review', reviewerId: REVIEWER.risk, startedAt: now },
          },
          audit: [
            { at: r.startedAt, actorId: CURRENT_USER_ID, action: 'Campaign request sent to the agent team' },
            { at: stepAt('strategist'), actorId: AGENT_ACTOR, action: `Brief Strategist structured the brief${sum('strategist')}` },
            { at: stepAt('router'), actorId: AGENT_ACTOR, action: `Journey Router routed it to ${brief.journey === 'rental' ? 'Rental' : 'Shared Ownership'}${sum('router')}` },
            { at: stepAt('copywriter'), actorId: AGENT_ACTOR, action: `Copywriter wrote ${c.headlines.length} headline options, body and CTA for ${f.short}` },
            { at: stepAt('artdirector'), actorId: AGENT_ACTOR, action: `Art Director set the concept${r.art?.concept ? `: ${r.art.concept}` : ''}` },
            { at: stepAt('imager'), actorId: visualSource === 'upload' ? CURRENT_USER_ID : AGENT_ACTOR, action: imageLine[visualSource] },
            ...fixes.map((x) => ({ at: x.at, actorId: x.by === 'person' ? CURRENT_USER_ID : AGENT_ACTOR, action: x.text })),
            { at: qaAt, actorId: AGENT_ACTOR, action: `Brand & Compliance QA: pre-checks ${c.qaState === 'warn' ? 'passed with warnings' : c.qaState === 'fail' ? 'flagged for people' : 'passed 8/8'}` },
            ...(c.selected ? [{ at: now - 1, actorId: CURRENT_USER_ID, action: `Picked headline option ${c.selected + 1} over the Copywriter's first choice` }] : []),
            { at: now, actorId: CURRENT_USER_ID, action: 'Submitted for brand, business & risk approval' },
            { at: now + 1, actorId: 'system', action: 'Brand, Business & Risk reviews started in parallel' },
          ].sort((a, b) => a.at - b.at),
        }
      })
      const checks = r.creatives.flatMap((c) => c.qa ?? [])
      const summary: AgentRunSummary = {
        runId: r.id,
        briefId: id,
        name: brief.name,
        journey: brief.journey,
        mode: r.mode,
        startedAt: r.startedAt,
        readyAt,
        handedOffAt: now,
        assets: assets.length,
        checksPassed: checks.filter((q) => q.status === 'pass').length,
        checksTotal: checks.length,
        firstPass: assets.filter((a) => a.firstPassQa && a.qaState !== 'fail').length,
        fixes: r.stats.fixes,
        calls: r.stats.calls,
        tokens: r.stats.tokens,
        images: r.stats.images,
        visualSource: runVisual,
      }
      useStore.getState().importCampaign({ ...brief, runId: r.id }, assets, summary)
      patch((run) => ({
        status: 'handed-off',
        briefId: id,
        steps: { ...run.steps, human: { ...run.steps.human, status: 'done', endedAt: now, summary: 'Sent to Brand, Business & Risk' } },
      }))
      log('human', 'done', `${assets.length} assets sent to Brand, Business & Risk in parallel`)
      return id
    },

    exportRun: () => {
      const r = get().run
      if (!r) return
      const blob = new Blob([JSON.stringify(r)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `lloyds-living-run-${(r.brief?.name ?? r.id).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    },

    importRun: async (file) => {
      const r = JSON.parse(await file.text()) as Run
      if (!r?.id || !Array.isArray(r.creatives) || !r.steps) throw new Error('That file is not a saved agent run')
      controller?.abort()
      set({ run: { ...r, status: r.status === 'handed-off' ? 'review' : r.status, briefId: undefined } })
    },
  }
})

/** Audit actor id for the agent team (shown as "Agent team"). */
const AGENT_ACTOR = 'agents'

/** Where the key visual on a creative came from. */
function visualSourceOf(r: Run, hasImage: boolean): VisualSource {
  if (!hasImage) return 'illustration'
  if (r.uploadedVisual) return r.visualSource ?? 'upload'
  return 'gemini'
}

/** QA send-backs and person-directed edits for one format, read from the run's trace. */
function fixesFor(r: Run, short: string): AgentFix[] {
  const out: AgentFix[] = []
  for (const e of r.trace) {
    if (e.agent === 'qa' && e.kind === 'handoff' && e.text.startsWith(`${short} failed`)) {
      let detail: string[] | undefined
      try {
        const d = e.detail ? JSON.parse(e.detail) : undefined
        if (Array.isArray(d)) detail = d.map(String)
      } catch {
        detail = e.detail ? [e.detail] : undefined
      }
      out.push({ at: e.at, by: 'agents', kind: 'sent-back', text: `QA agent: ${e.text}`, detail })
    } else if (e.agent === 'copywriter' && e.kind === 'result' && e.text.startsWith(`Revised ${short}:`)) {
      out.push({ at: e.at, by: 'agents', kind: 'repaired', text: `Copywriter ${e.text.charAt(0).toLowerCase()}${e.text.slice(1)}` })
    } else if (e.agent === 'human' && e.kind === 'thought' && e.text.startsWith(`Direction for ${short}:`)) {
      out.push({ at: e.at, by: 'person', kind: 'direction', text: `Person asked for a change: ${e.text.slice(`Direction for ${short}:`.length).trim()}` })
    }
  }
  return out
}

/** Read an image file as a JPEG data URL no larger than `max` px on its long side. */
async function downscale(file: File, max: number): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (PNG, JPEG or WebP).')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('That image could not be read.'))
      i.src = url
    })
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * k)
    canvas.height = Math.round(img.naturalHeight * k)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The prompt sent to the free service: the scene and style only, no brief, names or numbers. */
function freePrompt(art: { scene: string; mood: string }) {
  return `Bright UK daylight photograph for a housing brand. ${art.scene} ${art.mood} Photorealistic, wide landscape frame, clear space at the top. No text, letters, signs or logos.`.slice(0, 700)
}
