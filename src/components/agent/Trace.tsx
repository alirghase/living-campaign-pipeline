import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowRight, ChevronRight, CircleCheck, CloudCog, Lightbulb, Play, Terminal, XCircle } from 'lucide-react'
import { agentDef, type AgentId, type TraceEvent } from '@/ai/agents'
import { cn } from '@/lib/utils'
import { AGENT_ICON, AGENT_TINT } from './AgentRail'
import { describeSwitches, groupTrace, type TraceItem } from './traceGroups'

const KIND: Record<TraceEvent['kind'], { icon: typeof Play; cls: string; iconCls: string }> = {
  start: { icon: Play, cls: 'text-muted-foreground', iconCls: 'text-muted-foreground' },
  thought: { icon: Lightbulb, cls: 'text-foreground/80 italic', iconCls: 'text-foreground/70' },
  tool: { icon: Terminal, cls: 'font-mono text-[11px] text-shared-700 dark:text-shared-300', iconCls: 'text-shared-700 dark:text-shared-300' },
  result: { icon: CircleCheck, cls: 'text-foreground', iconCls: 'text-foreground' },
  warn: { icon: AlertTriangle, cls: 'text-amber-800 dark:text-amber-300', iconCls: 'text-amber-700 dark:text-amber-300' },
  handoff: { icon: ArrowRight, cls: 'font-medium text-brand-700 dark:text-brand-300', iconCls: 'text-brand-700 dark:text-brand-300' },
  done: { icon: CircleCheck, cls: 'font-medium text-brand-700 dark:text-brand-300', iconCls: 'text-brand-700 dark:text-brand-300' },
  error: { icon: XCircle, cls: 'text-destructive', iconCls: 'text-destructive' },
}

const at = (e: TraceEvent, t0: number) => `+${((e.at - t0) / 1000).toFixed(1)}s`
const focusRing = 'rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-1 focus-visible:ring-offset-card'

/** One trace line. If it has more to show, the text becomes a button that expands it. */
function Line({ icon, iconCls, cls, time, label, children }: { icon: typeof Play; iconCls: string; cls: string; time: string; label: ReactNode; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const Icon = icon
  return (
    <div className="flex items-start gap-2 pl-1.5">
      <Icon className={cn('mt-0.5 size-3 shrink-0', iconCls)} aria-hidden />
      <div className="min-w-0 flex-1">
        {children ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((o) => !o)}
            className={cn('flex w-full items-start gap-1 text-left text-xs leading-snug break-words hover:underline', cls, focusRing)}
          >
            <span className="min-w-0 flex-1">{label}</span>
            <ChevronRight className={cn('mt-0.5 size-3 shrink-0 transition-transform', open && 'rotate-90')} aria-hidden />
          </button>
        ) : (
          <div className={cn('text-xs leading-snug break-words', cls)}>{label}</div>
        )}
        {open && children && (
          <div id={id} className="mt-1">
            {children}
          </div>
        )}
      </div>
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">{time}</span>
    </div>
  )
}

const Raw = ({ children }: { children: ReactNode }) => (
  <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{children}</pre>
)

function Item({ item, t0 }: { item: TraceItem; t0: number }) {
  if (item.type === 'event') {
    const e = item.event
    const K = KIND[e.kind]
    return (
      <Line icon={K.icon} iconCls={K.iconCls} cls={K.cls} time={at(e, t0)} label={e.text}>
        {e.detail ? <Raw>{e.detail}</Raw> : undefined}
      </Line>
    )
  }
  if (item.type === 'switches') {
    const { label, to } = describeSwitches(item.events)
    return (
      <Line
        icon={CloudCog}
        iconCls="text-amber-700 dark:text-amber-300"
        cls="text-amber-900 dark:text-amber-200"
        time={at(item.events[0], t0)}
        label={
          <>
            {label}
            {to && <span className="text-muted-foreground"> · now on <span className="font-mono text-[11px]">{to}</span></span>}
            {' '}
            <span className="text-muted-foreground underline decoration-dotted underline-offset-2">details</span>
          </>
        }
      >
        <ul className="space-y-1 rounded-md bg-amber-500/8 p-2 text-[11px] leading-snug text-amber-900 ring-1 ring-amber-500/20 dark:text-amber-200">
          {item.events.map((e) => (
            <li key={e.id} className="flex gap-2">
              <span className="min-w-0 flex-1">{e.text}</span>
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">{at(e, t0)}</span>
            </li>
          ))}
        </ul>
      </Line>
    )
  }
  return (
    <Line icon={Terminal} iconCls={KIND.tool.iconCls} cls={KIND.tool.cls} time={at(item.events[0], t0)} label={`${item.name} × ${item.events.length}`}>
      <Raw>{item.events.map((e) => `${at(e, t0).padEnd(7)} ${e.text}`).join('\n')}</Raw>
    </Line>
  )
}

function AgentHeader({ agent }: { agent: AgentId }) {
  const Icon = AGENT_ICON[agent]
  return (
    <div className="mb-1 flex items-center gap-1.5">
      <span className={cn('flex size-5 items-center justify-center rounded-md', AGENT_TINT[agent])}>
        <Icon className="size-3" aria-hidden />
      </span>
      <span className="text-[11px] font-semibold">{agentDef(agent).name}</span>
    </div>
  )
}

export function Trace({ events, t0, running }: { events: TraceEvent[]; t0: number; running: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const items = useMemo(() => groupTrace(events), [events])
  useEffect(() => {
    const el = ref.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [events.length])
  return (
    <div
      ref={ref}
      tabIndex={0}
      aria-label="Agent trace, scrollable"
      onScroll={(ev) => {
        const el = ev.currentTarget
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}
      className="h-full overflow-y-auto px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <ol role="log" aria-live="polite" aria-relevant="additions" aria-label="Agent trace events">
        {items.map((it, i) => {
          const newAgent = items[i - 1]?.agent !== it.agent
          return (
            <li key={it.key} className={cn('fade-in', newAgent && 'mt-2.5 first:mt-0', !newAgent && 'mt-0.5')}>
              {newAgent && <AgentHeader agent={it.agent} />}
              <Item item={it} t0={t0} />
            </li>
          )
        })}
      </ol>
      {running && <div className="caret mt-2 pl-1.5 text-xs text-muted-foreground">thinking</div>}
    </div>
  )
}
