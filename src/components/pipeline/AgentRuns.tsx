import { Link } from 'react-router-dom'
import { ArrowRight, Bot, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { JourneyPill, StatusBadge } from '@/components/common'
import type { RunStage } from '@/lib/agentRuns'
import { fmtSpan, VISUAL_LABEL } from '@/lib/agentRuns'
import type { agentRunInsights } from '@/lib/metrics'
import { fmtDateTime } from '@/lib/time'
import { cn } from '@/lib/utils'

type Data = NonNullable<ReturnType<typeof agentRunInsights>>

const STAGE_PATH: Record<RunStage, string> = {
  'In approval': '/approvals',
  'Changes requested': '/studio',
  Approved: '/library',
  Live: '/delivery',
  Removed: '/',
}

const STAGE_BADGE: Record<RunStage, string> = {
  'In approval': 'In Review',
  'Changes requested': 'In Production',
  Approved: 'Approved',
  Live: 'Live',
  Removed: 'Draft',
}

function progressNote(p: Data['rows'][number]['progress']) {
  switch (p.stage) {
    case 'In approval':
      return `${p.approved}/${p.total} approved`
    case 'Changes requested':
      return `${p.returned} sent back for changes`
    case 'Approved':
      return 'ready to publish'
    case 'Live':
      return `${p.total} assets live`
    case 'Removed':
      return 'no longer in the pipeline'
  }
}

export function AgentRunsEmpty() {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-card/50 px-4 py-3.5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-brand-950 text-lime dark:bg-lime/15">
        <Bot className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">Agent runs</div>
        <div className="text-xs text-muted-foreground">
          No agent runs yet. Give the Campaign Agent a brief and send its work to approvers, and you’ll see how long it took and how well it did here.
        </div>
      </div>
      <Button asChild size="sm" variant="outline">
        <Link to="/">
          <Sparkles /> Open the Campaign Agent
        </Link>
      </Button>
    </div>
  )
}

/** Measurement for Campaign Agent runs: speed, QA quality and where each run's assets are now. */
export function AgentRunsSection({ data }: { data: Data }) {
  const tiles = [
    { label: 'Agent runs handed off', value: String(data.runs), note: `${data.assets} assets for people to approve` },
    { label: 'Brief to ready for approval', value: fmtSpan(data.avgReadyMs), note: 'average across runs, was days by hand' },
    { label: 'QA first-pass rate', value: `${Math.round(data.firstPassRate * 100)}%`, note: `${Math.round(data.checkPassRate * 100)}% of individual checks passed` },
    { label: 'Self-repairs', value: String(data.fixes), note: 'issues the QA agent caught and the agents fixed' },
    {
      label: 'Live from agent runs',
      value: `${data.published}/${data.assets}`,
      note: data.avgLiveMs !== undefined ? `brief to live in ${fmtSpan(data.avgLiveMs)} on average` : `${data.approved} approved so far`,
    },
  ]
  return (
    <section aria-label="Agent runs" className="space-y-3 rounded-xl border border-brand-500/25 bg-brand-500/[0.04] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-950 text-lime dark:bg-lime/15">
          <Bot className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Agent runs</h2>
          <p className="text-xs text-muted-foreground">Campaigns the agent team made this session, and how they’re getting on with people.</p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to="/">
            <Sparkles /> Run another
          </Link>
        </Button>
      </div>
      <div className="grid grid-cols-5 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card p-3.5">
            <div className="text-xs text-muted-foreground">{t.label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{t.value}</div>
            <div className="mt-1 text-[11px] leading-snug text-muted-foreground">{t.note}</div>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Campaign</th>
              <th className="px-3 py-2 font-medium">Run</th>
              <th className="px-3 py-2 font-medium">Image</th>
              <th className="px-3 py-2 text-right font-medium">Brief to ready</th>
              <th className="px-3 py-2 text-right font-medium">QA checks</th>
              <th className="px-3 py-2 text-right font-medium">Self-repairs</th>
              <th className="px-3 py-2 text-right font-medium">Calls · tokens</th>
              <th className="px-4 py-2 font-medium">Now</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.runId} className="border-b last:border-0">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.name}</span>
                    <JourneyPill journey={r.journey} />
                  </div>
                  <div className="text-[11px] text-muted-foreground">Handed off {fmtDateTime(r.handedOffAt)}</div>
                </td>
                <td className="px-3 py-2.5 text-xs">
                  <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', r.mode === 'live' ? 'bg-brand-500/15 text-brand-700 dark:text-brand-300' : 'bg-muted text-muted-foreground')}>
                    {r.mode === 'live' ? 'Live' : 'Offline demo'}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-xs text-muted-foreground">{VISUAL_LABEL[r.visualSource]}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmtSpan(r.readyMs)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.checksPassed}/{r.checksTotal}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.fixes}</td>
                <td className="px-3 py-2.5 text-right text-xs text-muted-foreground tabular-nums">
                  {r.calls ? `${r.calls} · ${r.tokens.toLocaleString('en-GB')}` : 'None (offline)'}
                </td>
                <td className="px-4 py-2.5">
                  <Link to={STAGE_PATH[r.progress.stage]} className="group inline-flex items-center gap-1.5 text-xs">
                    <StatusBadge status={STAGE_BADGE[r.progress.stage]} />
                    <span className="text-muted-foreground group-hover:text-foreground">
                      {progressNote(r.progress)}
                    </span>
                    <ArrowRight className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
