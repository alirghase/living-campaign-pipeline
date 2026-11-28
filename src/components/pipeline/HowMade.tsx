import { useState, type ReactNode } from 'react'
import { AlertTriangle, Bot, CheckCircle2, ChevronDown, ImageIcon, MessageSquareQuote, PenLine, ShieldCheck, Timer, User, Wrench, XCircle } from 'lucide-react'
import type { Asset, CheckStatus, VisualSource } from '@/data/types'
import { fmtSpan, VISUAL_LABEL } from '@/lib/agentRuns'
import { fmtDateTime } from '@/lib/time'
import { cn } from '@/lib/utils'

const STATUS_ICON: Record<CheckStatus, ReactNode> = {
  pass: <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />,
  warn: <AlertTriangle className="size-3.5 shrink-0 text-amber-500" />,
  fail: <XCircle className="size-3.5 shrink-0 text-red-500" />,
}

const STATUS_CLS: Record<CheckStatus, string> = {
  pass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  warn: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  fail: 'bg-red-500/12 text-red-700 dark:text-red-300',
}

const STATUS_WORD: Record<CheckStatus, string> = { pass: 'Pass', warn: 'Warning', fail: 'Fail' }

const PROMPT_LABEL: Record<VisualSource, string> = {
  gemini: 'Image prompt sent to Gemini',
  pollinations: 'Art Director’s full prompt (the free service got a shorter, scene-only version)',
  upload: 'Art Director’s prompt (a person supplied the photo instead)',
  illustration: 'Image prompt written by the Art Director',
}

function visualDetail(source: VisualSource, model: string, mode: 'live' | 'demo', blocked?: string) {
  switch (source) {
    case 'gemini':
      return `Painted by the Image Generator agent with ${model}, then re-framed for each format.`
    case 'pollinations':
      return 'Made with the free Pollinations image service from the Art Director’s scene. No brief, names or numbers were sent.'
    case 'upload':
      return 'A person on the team supplied this photo. The QA agent then re-checked every format with it.'
    case 'illustration':
      return mode === 'demo'
        ? 'Offline demo: the Lloyds Living brand illustration stands in for photography.'
        : `Gemini could not make a photo${blocked ? ` (${blocked.replace(/\.$/, '')})` : ''}, so the brand illustration was used.`
  }
}

function Section({ title, icon, children, aside }: { title: string; icon: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {icon}
        {title}
        {aside && <span className="ml-auto font-normal tracking-normal normal-case">{aside}</span>}
      </div>
      {children}
    </div>
  )
}

/** Everything the agent team did to an asset, for Brand, Business and Risk to see before they decide. */
export function HowMade({ asset }: { asset: Asset }) {
  const [promptOpen, setPromptOpen] = useState(false)
  const p = asset.provenance
  if (!asset.runId || !p) return null
  const qa = p.qa ?? asset.qa ?? []
  const passed = qa.filter((c) => c.status === 'pass').length
  const warns = qa.filter((c) => c.status === 'warn').length
  const fails = qa.filter((c) => c.status === 'fail').length
  const facts = [
    { icon: <ImageIcon className="size-3.5" />, label: 'Image', value: VISUAL_LABEL[p.visualSource] },
    { icon: <PenLine className="size-3.5" />, label: 'Copy', value: p.mode === 'live' ? p.models.text : 'Offline copy bank' },
    {
      icon: <ShieldCheck className="size-3.5" />,
      label: 'QA checks',
      value: qa.length ? `${passed}/${qa.length} passed${warns ? ` · ${warns} warning${warns > 1 ? 's' : ''}` : ''}${fails ? ` · ${fails} failed` : ''}` : 'Not run',
    },
    { icon: <Wrench className="size-3.5" />, label: 'Self-repairs', value: p.selfRepairs ? `${p.selfRepairs} by the agents` : 'None needed' },
    { icon: <Timer className="size-3.5" />, label: 'Brief to ready', value: fmtSpan(p.readyAt - p.startedAt) },
  ]

  return (
    <section aria-label="How this was made" className="mx-4 space-y-4 rounded-xl border border-brand-500/25 bg-brand-500/[0.04] p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-950 text-lime dark:bg-lime/15">
          <Bot className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">How this was made</h3>
          <p className="text-xs text-muted-foreground">What the agent team did before this reached you. Nothing here is approved until you decide.</p>
        </div>
        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', p.mode === 'live' ? 'bg-brand-500/15 text-brand-700 dark:text-brand-300' : 'bg-muted text-muted-foreground')}>
          {p.mode === 'live' ? 'Live · Google AI Studio' : 'Offline demo run'}
        </span>
      </div>

      {asset.approvalRounds > 1 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
          <span>
            Approval round {asset.approvalRounds}. People asked for changes after the agents handed this over
            {asset.version > 1 ? `, and it was regenerated in the studio (now v${asset.version})` : ''}. The agent checks below are from the original hand-off; the pipeline’s pre-checks ran again before it came back.
          </span>
        </div>
      )}

      <div className="grid grid-cols-5 gap-2">
        {facts.map((f) => (
          <div key={f.label} className="rounded-lg border bg-card px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
              {f.icon}
              {f.label}
            </div>
            <div className="mt-0.5 text-xs leading-snug font-medium">{f.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-5">
        <div className="space-y-4">
          <Section title="Image source" icon={<ImageIcon className="size-3.5" />}>
            <p className="text-xs text-muted-foreground">{visualDetail(p.visualSource, p.models.image, p.mode, p.imageBlocked)}</p>
            {p.concept && (
              <p className="text-xs">
                <span className="text-muted-foreground">Concept: </span>
                {p.concept}
              </p>
            )}
            {asset.imagePrompt && (
              <div className="rounded-lg border bg-card">
                <button
                  type="button"
                  onClick={() => setPromptOpen((o) => !o)}
                  aria-expanded={promptOpen}
                  className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-xs font-medium hover:bg-muted/60"
                >
                  <ChevronDown className={cn('size-3.5 transition-transform', !promptOpen && '-rotate-90')} />
                  {PROMPT_LABEL[p.visualSource]}
                </button>
                {promptOpen && (
                  <pre className="max-h-48 overflow-auto border-t px-2.5 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{asset.imagePrompt}</pre>
                )}
              </div>
            )}
          </Section>

          <Section title="QA agent’s comment" icon={<MessageSquareQuote className="size-3.5" />}>
            {p.qaNotes ? (
              <blockquote className="border-l-2 border-brand-500/60 pl-2.5 text-xs italic">“{p.qaNotes}”</blockquote>
            ) : (
              <p className="text-xs text-muted-foreground">
                {p.mode === 'demo' ? 'In the offline demo the QA agent scores the rules without writing a comment.' : 'The QA agent had nothing to add to its checks.'}
              </p>
            )}
          </Section>

          <Section
            title="Revisions & self-repairs"
            icon={<Wrench className="size-3.5" />}
            aside={<span className="text-[11px] text-muted-foreground">{p.selfRepairs} self-repair{p.selfRepairs === 1 ? '' : 's'} · {p.humanEdits} by people</span>}
          >
            {p.fixes.length || p.pickedOption ? (
              <ol className="space-y-1.5">
                {p.fixes.map((x, i) => (
                  <li key={i} className="flex gap-2 text-xs">
                    {x.by === 'person' ? <User className="mt-0.5 size-3.5 shrink-0 text-amber-500" /> : x.kind === 'sent-back' ? <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-500" /> : <Wrench className="mt-0.5 size-3.5 shrink-0 text-brand-500" />}
                    <div className="min-w-0">
                      <div>{x.text}</div>
                      {x.detail?.map((d) => (
                        <div key={d} className="text-[11px] text-muted-foreground">
                          · {d}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
                {p.pickedOption > 0 && (
                  <li className="flex gap-2 text-xs">
                    <User className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                    <div>A person picked headline option {p.pickedOption + 1} over the Copywriter’s first choice.</div>
                  </li>
                )}
              </ol>
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-3.5" /> Cleared QA first time. No repairs needed.
              </p>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="The QA agent’s 8 checks" icon={<ShieldCheck className="size-3.5" />}>
            {qa.length ? (
              <ul className="divide-y rounded-lg border bg-card">
                {qa.map((c) => (
                  <li key={c.id} className="flex items-start gap-2 px-2.5 py-1.5">
                    <span className="mt-px">{STATUS_ICON[c.status]}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium">{c.label}</div>
                      <div className="text-[11px] leading-snug text-muted-foreground">{c.detail}</div>
                    </div>
                    <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold', STATUS_CLS[c.status])}>{STATUS_WORD[c.status]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">The QA agent did not record checks for this asset.</p>
            )}
          </Section>
        </div>
      </div>

      <Section title="Agent steps" icon={<Bot className="size-3.5" />} aside={<span className="text-[11px] text-muted-foreground">Handed to people {fmtDateTime(p.handedOffAt)}</span>}>
        <ol className="grid grid-cols-3 gap-2">
          {p.steps.map((s, i) => (
            <li key={s.agent} className="rounded-lg border bg-card px-2.5 py-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="flex size-4 items-center justify-center rounded-full bg-brand-500/15 text-[9px] font-semibold text-brand-700 dark:text-brand-300">{i + 1}</span>
                <span className="font-medium">{s.name}</span>
                {s.startedAt && s.endedAt && <span className="ml-auto text-[10px] text-muted-foreground tabular-nums">{fmtSpan(s.endedAt - s.startedAt)}</span>}
              </div>
              <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground" title={s.summary}>
                {s.summary ?? '—'}
              </div>
            </li>
          ))}
        </ol>
      </Section>
    </section>
  )
}
