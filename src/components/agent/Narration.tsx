import { forwardRef } from 'react'
import { CheckCircle2, CloudCog, Send } from 'lucide-react'
import { formats } from '@/data/formats'
import { BASELINE } from '@/data/metrics'
import type { Run, TraceEvent } from '@/ai/agents'
import { cn } from '@/lib/utils'
import { AGENT_ICON, AGENT_TINT } from './AgentRail'
import { currentPhase, plural, STAGES } from './narrate'
import { isModelSwitch } from './traceGroups'

const fmtSec = (s: number) => (s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`)

function StageDots({ stage }: { stage: number }) {
  return (
    <ol className="flex gap-1.5" aria-hidden>
      {STAGES.map((st, i) => (
        <li key={st.label} className="min-w-0 flex-1">
          <div className={cn('h-1.5 rounded-full', i < stage ? 'bg-brand-500' : i === stage ? 'bg-lime motion-safe:animate-pulse' : 'bg-muted')} />
          <div className={cn('mt-1 hidden truncate text-[10px] font-medium sm:block', i === stage ? 'text-foreground' : 'text-muted-foreground')}>{st.label}</div>
        </li>
      ))}
    </ol>
  )
}

/** "What's happening now": one large plain-English line for the presenter to read out. */
export const RunNarration = forwardRef<HTMLDivElement, { run: Run; now: number }>(function RunNarration({ run, now }, ref) {
  const phase = currentPhase(run)
  const Icon = AGENT_ICON[phase.agents[0]]
  const elapsed = Math.max(0, (now - run.startedAt) / 1000)
  const since = Math.min(...phase.agents.map((a) => run.steps[a].startedAt ?? run.startedAt))
  const switches = run.trace.filter((e: TraceEvent) => phase.agents.includes(e.agent) && e.at >= since && isModelSwitch(e)).length

  return (
    <section ref={ref} aria-label="What's happening now" className="scroll-mt-20 overflow-hidden rounded-2xl border border-brand-500/25 bg-card shadow-soft">
      <div className="flex gap-4 p-4 sm:p-5">
        <span className={cn('relative hidden size-12 shrink-0 items-center justify-center rounded-xl sm:flex', AGENT_TINT[phase.agents[0]], 'agent-pulse')}>
          <Icon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
            <span className="rounded-full bg-lime px-2 py-0.5 text-[#000d04]">
              Step {phase.stage + 1} of {STAGES.length}
            </span>
            <span className="text-brand-700 dark:text-brand-300">{phase.who}</span>
            <span className="ml-auto font-mono font-normal text-muted-foreground tabular-nums">{fmtSec(elapsed)}</span>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <p className="mt-2 text-lg leading-snug font-semibold text-balance sm:text-[22px]">{phase.headline}</p>
            <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-muted-foreground">{phase.why}</p>
          </div>
          {(phase.progress || phase.repair || switches > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              {phase.progress && (
                <span className="inline-flex items-center gap-2 rounded-full bg-muted px-2.5 py-1 font-medium">
                  <span className="font-mono tabular-nums">
                    {phase.progress.done}/{phase.progress.total}
                  </span>
                  {phase.progress.label}
                </span>
              )}
              {phase.repair && <span className="rounded-full bg-orange-500/12 px-2.5 py-1 font-medium text-orange-800 dark:text-orange-300">{phase.repair}</span>}
              {switches > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-1 font-medium text-amber-900 dark:text-amber-200">
                  <CloudCog className="size-3.5" />
                  Google was busy, so the team switched to a backup model{switches > 1 ? ` (${switches}×)` : ''}. Nothing for you to do.
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="border-t bg-muted/40 px-4 pt-2.5 pb-2 sm:px-5">
        <StageDots stage={phase.stage} />
      </div>
    </section>
  )
})

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted/60 px-3.5 py-3">
      <dt className="truncate text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 truncate text-xl leading-tight font-bold tracking-tight tabular-nums">{value}</dd>
      {note && <dd className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{note}</dd>}
    </div>
  )
}

function imageSource(run: Run): { value: string; note: string } {
  if (run.uploadedVisual && run.visualSource === 'pollinations') return { value: 'Pollinations', note: 'Free image service, applied to every format' }
  if (run.uploadedVisual) return { value: 'Uploaded', note: 'Supplied by a person, applied to every format' }
  if (run.mode === 'live' && run.masterImage && !run.imageBlocked) return { value: 'Gemini', note: run.models.image }
  if (run.imageBlocked) return { value: 'Illustration', note: "Gemini images aren't available on this key" }
  return { value: 'Illustration', note: 'Brand illustration (offline demo)' }
}

/** The end-of-run summary, shown once the agents hand over to people. */
export const RunSummary = forwardRef<HTMLDivElement, { run: Run }>(function RunSummary({ run }, ref) {
  const agentsDone = run.steps.human.startedAt ?? run.endedAt ?? run.startedAt
  const secs = Math.max(0, (agentsDone - run.startedAt) / 1000)
  const assets = run.creatives.length
  const checks = run.creatives.reduce((n, c) => n + (c.qa?.filter((q) => q.status === 'pass').length ?? 0), 0)
  const totalChecks = run.creatives.reduce((n, c) => n + (c.qa?.length ?? 8), 0)
  const channels = new Set(run.creatives.map((c) => formats[c.format].channel)).size
  const img = imageSource(run)
  const sent = run.status === 'handed-off'
  const live = run.mode === 'live'

  return (
    <section ref={ref} aria-labelledby="run-summary-title" className="fade-in scroll-mt-20 overflow-hidden rounded-2xl border border-brand-500/30 bg-card shadow-soft">
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-lime text-[#000d04]">{sent ? <Send className="size-5" /> : <CheckCircle2 className="size-6" />}</span>
          <div className="min-w-0">
            <h2 id="run-summary-title" className="text-lg leading-tight font-bold sm:text-xl">
              {sent ? 'Sent to Brand, Business & Risk' : 'Your campaign is ready for review'}
            </h2>
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
              {sent
                ? 'All three review at the same time. People make every decision from here.'
                : `${plural(assets, 'asset')} for ${plural(channels, 'channel')}, written, designed and checked in ${fmtSec(secs)}. Now it's your call.`}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Time" value={fmtSec(secs)} note="Brief to approval-ready" />
          <Stat label="Assets" value={String(assets)} note={plural(channels, 'channel')} />
          <Stat label="Checks passed" value={`${checks}/${totalChecks}`} note={`8 per asset`} />
          <Stat label="Self-repairs" value={String(run.stats.fixes)} note={run.stats.fixes ? 'Fixed before people saw them' : 'Nothing needed fixing'} />
          <Stat label={live ? 'Model calls' : 'AI mode'} value={live ? String(run.stats.calls) : 'Offline'} note={live ? `${run.stats.tokens.toLocaleString('en-GB')} tokens` : 'Demo, no AI calls made'} />
          <Stat label="Image" value={img.value} note={img.note} />
        </dl>
      </div>
      <div className="flex items-start gap-2 border-t bg-brand-500/6 px-4 py-2.5 text-[13px] leading-snug sm:px-5">
        <span className="mt-0.5 shrink-0 rounded bg-brand-700 px-1.5 py-px text-[10px] font-bold tracking-wide text-white uppercase">vs manual</span>
        <span>
          Today&rsquo;s email-driven process takes about <span className="font-semibold">{BASELINE.briefToLaunchDays} days</span> from brief to launch. The agents had approval-ready drafts in{' '}
          <span className="font-semibold">{fmtSec(secs)}</span>, so the time that&rsquo;s left goes on people&rsquo;s decisions.
        </span>
      </div>
    </section>
  )
})
