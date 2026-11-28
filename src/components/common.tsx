import { useEffect, useState, type ReactNode } from 'react'
import { Bot, Info, Mail, Monitor } from 'lucide-react'
import { journeyLabel, channelLabel } from '@/data/formats'
import { member } from '@/data/team'
import type { AgentProvenance, Asset, Channel, CheckResult, Journey } from '@/data/types'
import { VISUAL_LABEL } from '@/lib/agentRuns'
import { journeyClass } from '@/lib/colors'
import { Creative } from '@/components/creative/Creative'
import { useStore } from '@/store/useStore'
import { fmtDuration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export function JourneyPill({ journey, className }: { journey: Journey; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap', journeyClass[journey].pill, className)}>
      <span className={cn('size-1.5 rounded-full', journey === 'rental' ? 'bg-rental-400' : 'bg-shared-400')} />
      {journeyLabel[journey]}
    </span>
  )
}

export function ChannelIcon({ channel, className }: { channel: Channel; className?: string }) {
  const cls = cn('size-4', className)
  switch (channel) {
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={cls} aria-label="Facebook">
          <circle cx="12" cy="12" r="10" fill="currentColor" opacity=".18" />
          <path d="M13.2 19v-6h2l.3-2.4h-2.3V9.2c0-.7.2-1.1 1.2-1.1h1.2V6c-.2 0-1-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.6H8.8V13h2v6z" fill="currentColor" />
        </svg>
      )
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" aria-label="Instagram">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="3.8" />
          <circle cx="17.2" cy="6.8" r=".6" fill="currentColor" />
        </svg>
      )
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" className={cls} aria-label="LinkedIn">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="currentColor" opacity=".18" />
          <path d="M7 10h2.2v7H7zm1.1-3.6a1.2 1.2 0 1 1 0 2.5 1.2 1.2 0 0 1 0-2.5M11 10h2.1v1c.3-.6 1.1-1.2 2.2-1.2 2.3 0 2.7 1.5 2.7 3.4V17h-2.2v-3.4c0-.8 0-1.9-1.2-1.9s-1.4.9-1.4 1.8V17H11z" fill="currentColor" />
        </svg>
      )
    case 'google':
      return <Monitor className={cls} aria-label="Google Display" />
    case 'email':
      return <Mail className={cls} aria-label="Email" />
  }
}

export function ChannelIcons({ channels, className }: { channels: Channel[]; className?: string }) {
  return (
    <div className={cn('flex items-center gap-1.5 text-muted-foreground', className)}>
      {channels.map((c) => (
        <Tooltip key={c}>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <ChannelIcon channel={c} className="size-3.5" />
            </span>
          </TooltipTrigger>
          <TooltipContent>{channelLabel(c)}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

/** The asset rendered through the brand layout system at its true aspect ratio. */
export function AssetThumb({
  asset,
  className,
  box = 'h-36',
}: {
  asset: Pick<Asset, 'journey' | 'format' | 'headlines' | 'cta' | 'variant' | 'id' | 'body'> & { image?: string; briefId?: string }
  className?: string
  box?: string
  showCopy?: boolean
}) {
  const location = useStore((s) => s.briefs.find((b) => b.id === asset.briefId)?.development)
  return (
    <div className={cn('flex w-full items-center justify-center rounded-lg bg-muted/60 p-2', box, className)}>
      <Creative
        fit="contain"
        className="rounded-md"
        format={asset.format}
        journey={asset.journey}
        headline={asset.headlines[0]}
        body={asset.body}
        cta={asset.cta}
        image={asset.image}
        location={location}
        seed={`${asset.id}-${asset.variant}`}
      />
    </div>
  )
}

export function Callout({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2.5 rounded-lg border border-brand-500/25 bg-brand-500/8 px-3.5 py-2.5 text-sm text-brand-900 dark:text-brand-200', className)}>
      <Info className="mt-0.5 size-4 shrink-0 text-brand-500" />
      <span>{children}</span>
    </div>
  )
}

export function StatusDot({ health, pulse }: { health: 'green' | 'amber' | 'red'; pulse?: boolean }) {
  const c = { green: 'bg-emerald-500 text-emerald-500', amber: 'bg-amber-500 text-amber-500', red: 'bg-red-500 text-red-500' }[health]
  return <span className={cn('inline-block size-2 rounded-full', c, pulse && health !== 'green' && 'animate-[pulse-ring_1.6s_ease-out_infinite]')} />
}

export function MemberAvatar({ id, size = 'sm', showName }: { id: string | undefined; size?: 'xs' | 'sm' | 'md'; showName?: boolean }) {
  if (id === 'agents') {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-950 text-lime dark:bg-lime/15">
          <Bot className="size-3" />
        </span>
        {showName && <span className="text-xs">Agent team</span>}
      </span>
    )
  }
  if (id === 'system') {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand-500/20 text-[9px] font-semibold text-brand-400">AI</span>
        {showName && <span className="text-xs">Automation</span>}
      </span>
    )
  }
  const m = member(id)
  const s = { xs: 'size-5 text-[9px]', sm: 'size-6 text-[10px]', md: 'size-8 text-xs' }[size]
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white', s)} style={{ background: m.color }} title={`${m.name} — ${m.role}`}>
        {m.initials}
      </span>
      {showName && <span className="truncate text-xs">{m.name}</span>}
    </span>
  )
}

function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(t)
  }, [interval])
  return now
}

export function SlaTimer({ due, label = 'remaining', className }: { due: number | undefined; label?: string; className?: string }) {
  const now = useNow()
  if (!due) return null
  const left = due - now
  const overdue = left < 0
  const tight = !overdue && left < 3 * 3_600_000
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] whitespace-nowrap tabular-nums',
        overdue ? 'bg-red-500/15 text-red-600 dark:text-red-400' : tight ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' : 'bg-muted text-muted-foreground',
        className,
      )}
    >
      {overdue ? `${fmtDuration(left)} overdue` : `${fmtDuration(left)} ${label}`}
    </span>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ToolBadge({ tool }: { tool: Asset['tool'] }) {
  const c = {
    Firefly: 'text-orange-700 dark:text-orange-300 bg-orange-500/12',
    'Figma AI': 'text-pink-700 dark:text-pink-300 bg-pink-500/12',
    Copilot: 'text-sky-700 dark:text-sky-300 bg-sky-500/12',
    Gemini: 'text-brand-700 dark:text-brand-300 bg-brand-500/12',
  }[tool]
  return <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', c)}>{tool}</span>
}

/** Marks an asset the Campaign Agent team made, with a tooltip on how. Renders nothing for other assets. */
export function AgentBadge({
  asset,
  compact,
  className,
}: {
  asset: { runId?: string; provenance?: AgentProvenance; qa?: CheckResult[] | null }
  compact?: boolean
  className?: string
}) {
  if (!asset.runId) return null
  const p = asset.provenance
  const qa = asset.provenance?.qa ?? asset.qa
  const passed = qa?.filter((c) => c.status === 'pass').length
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full bg-brand-950 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-lime dark:bg-lime/15',
            className,
          )}
        >
          <Bot className="size-3" />
          {compact ? 'Agents' : 'Made by agents'}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">
        <div className="font-semibold">Made by the Campaign Agent team</div>
        {p && (
          <div className="mt-0.5 opacity-80">
            {VISUAL_LABEL[p.visualSource]}
            {qa ? ` · QA ${passed}/${qa.length} passed` : ''}
            {p.selfRepairs ? ` · ${p.selfRepairs} self-repair${p.selfRepairs > 1 ? 's' : ''}` : ''}
            {p.mode === 'demo' ? ' · offline demo' : ''}
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">{children}</div>
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
}) {
  return (
    <div className={cn('inline-flex rounded-lg bg-muted p-0.5 text-xs', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors',
            value === o.value ? 'bg-card font-semibold text-foreground shadow-sm ring-1 ring-black/5 dark:bg-accent dark:ring-white/10' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const STATUS_CLS: Record<string, string> = {
  Draft: 'bg-muted text-muted-foreground',
  Routed: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  'In Production': 'bg-brand-500/12 text-brand-700 dark:text-brand-300',
  'In Review': 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  Approved: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  Live: 'bg-emerald-500 text-white',
  Scheduled: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  Paused: 'bg-muted text-muted-foreground',
  Published: 'bg-emerald-500 text-white',
  Ready: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap', STATUS_CLS[status] ?? 'bg-muted', className)}>
      {status === 'Live' && <span className="size-1.5 animate-pulse rounded-full bg-white" />}
      {status}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: 'High' | 'Medium' | 'Low' }) {
  const cls = { High: 'text-red-600 dark:text-red-400', Medium: 'text-amber-600 dark:text-amber-400', Low: 'text-muted-foreground' }[priority]
  const bars = { High: 3, Medium: 2, Low: 1 }[priority]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', cls)}>
      <span className="flex items-end gap-px">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn('w-[3px] rounded-sm', i <= bars ? 'bg-current' : 'bg-muted')} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      {priority}
    </span>
  )
}
