import { Link } from 'react-router-dom'
import { Bot, Sparkles, Stamp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { JourneyPill } from '@/components/common'
import { fmtSpan, runProgress, VISUAL_LABEL } from '@/lib/agentRuns'
import { fmtAgo } from '@/lib/time'
import { useStore } from '@/store/useStore'

/** A compact Overview callout for the most recent Campaign Agent run. */
export function LatestRun() {
  const run = useStore((s) => s.agentRuns[0])
  const assets = useStore((s) => s.assets)

  if (!run) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-card/50 px-4 py-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-950 text-lime dark:bg-lime/15">
          <Bot className="size-4" />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">No agent runs yet.</span>{' '}
          <span className="text-muted-foreground">The Campaign Agent turns one brief into checked channel assets in under a minute, then hands them to people here.</span>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to="/">
            <Sparkles /> Open the Campaign Agent
          </Link>
        </Button>
      </div>
    )
  }

  const p = runProgress(run, assets)
  const pct = p.total ? Math.round((p.approved / p.total) * 100) : 0
  const facts = [
    `${run.assets} assets`,
    `ready in ${fmtSpan(run.readyAt - run.startedAt)}`,
    `${run.checksPassed}/${run.checksTotal} checks passed`,
    run.fixes ? `${run.fixes} self-repair${run.fixes > 1 ? 's' : ''}` : 'no repairs needed',
    VISUAL_LABEL[run.visualSource].toLowerCase(),
  ]
  const status =
    p.stage === 'Live'
      ? 'All live'
      : p.stage === 'Approved'
        ? 'Approved, ready to publish'
        : p.stage === 'Changes requested'
          ? `${p.returned} sent back for changes`
          : `${p.approved}/${p.total} approved by all three`

  return (
    <section aria-label="Latest agent run" className="flex flex-wrap items-center gap-4 rounded-xl border border-brand-500/25 bg-brand-500/[0.05] px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-950 text-lime dark:bg-lime/15">
        <Bot className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Latest agent run</span>
          <span className="text-[11px] text-muted-foreground">· handed off {fmtAgo(run.handedOffAt)}</span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="truncate font-semibold">{run.name}</span>
          <JourneyPill journey={run.journey} />
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">{facts.join(' · ')}</div>
      </div>
      <div className="w-44 shrink-0">
        <div className="mb-1 flex justify-between text-[11px]">
          <span className="font-medium">{status}</span>
          <span className="text-muted-foreground tabular-nums">{pct}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button asChild size="sm" variant="outline">
          <Link to="/">
            <Sparkles /> Campaign Agent
          </Link>
        </Button>
        <Button asChild size="sm">
          <Link to="/approvals">
            <Stamp /> Open Approvals
          </Link>
        </Button>
      </div>
    </section>
  )
}
