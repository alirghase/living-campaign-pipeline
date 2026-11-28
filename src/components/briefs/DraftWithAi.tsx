import type { ReactNode } from 'react'
import { AlertTriangle, Loader2, Sparkles, Square, Undo2, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { JourneyPill } from '@/components/common'
import type { DraftResult } from '@/ai/agents'
import { isLive, useAiSettings } from '@/ai/settings'
import { cn } from '@/lib/utils'

const MIN_REQUEST = 8

interface Props {
  request: string
  onRequestChange: (v: string) => void
  drafting: boolean
  error: string | null
  result: DraftResult | null
  canUndo: boolean
  onDraft: () => void
  onStop: () => void
  onUndo: () => void
}

/** The plain-English box at the top of "Create new brief": a person types, the Brief Strategist fills the form. */
export function DraftWithAi({ request, onRequestChange, drafting, error, result, canUndo, onDraft, onStop, onUndo }: Props) {
  const settings = useAiSettings()
  const live = isLive(settings)
  const tooShort = request.trim().length < MIN_REQUEST

  return (
    <div className="col-span-2 rounded-xl border border-brand-500/25 bg-brand-500/6 p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="brief-request" className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles className="size-4 text-brand-500" /> Start from a plain-English request
        </Label>
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', live ? 'bg-brand-500/12 text-brand-700 dark:text-brand-200' : 'bg-amber-500/12 text-amber-800 dark:text-amber-200')}>
          {live ? `Gemini · ${settings.textModel}` : 'Offline strategist'}
        </span>
      </div>
      <Textarea
        id="brief-request"
        value={request}
        onChange={(e) => onRequestChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !drafting && !tooShort) onDraft()
        }}
        rows={3}
        className="resize-y bg-card text-[13px] leading-relaxed"
        placeholder="e.g. Shared Ownership push for key workers around Peterborough. Aim for 250 eligibility checks. Facebook and email."
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button onClick={onDraft} disabled={drafting || tooShort}>
          {drafting ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {drafting ? 'Drafting…' : 'Draft with AI'}
        </Button>
        {drafting && (
          <Button variant="ghost" size="sm" onClick={onStop}>
            <Square /> Stop
          </Button>
        )}
        {canUndo && !drafting && (
          <Button variant="ghost" size="sm" onClick={onUndo}>
            <Undo2 /> Undo draft
          </Button>
        )}
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          {drafting
            ? live
              ? 'The Brief Strategist is asking Gemini. This usually takes a few seconds.'
              : 'The Brief Strategist is reading your request.'
            : 'Fills in the form below for you to check. Nothing is saved until you submit.'}
        </p>
      </div>

      {error && (
        <div role="alert" className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/8 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          <span>
            Couldn&rsquo;t draft the brief: {error} Your request is still here, so you can try again.
          </span>
        </div>
      )}

      {result && !drafting && (
        <div className="fade-in mt-2.5 space-y-2 rounded-lg border bg-card p-3 text-xs" data-testid="draft-summary">
          <div className="flex flex-wrap items-center gap-2">
            <JourneyPill journey={result.routing.journey} />
            <span className="font-mono">{Math.round(result.routing.confidence * 100)}%</span>
            <span className="text-muted-foreground">{result.routing.rationale}</span>
          </div>
          <p className="text-muted-foreground">
            {result.source === 'live' ? (
              <>
                Drafted with Gemini (<span className="font-mono">{result.model}</span>).
              </>
            ) : result.liveError ? (
              <>Gemini didn&rsquo;t answer ({result.liveError.replace(/\.$/, '')}), so the offline strategist drafted this instead.</>
            ) : (
              <>Drafted offline. Connect Google AI Studio on the Campaign Agent page to draft with Gemini.</>
            )}{' '}
            Check every field before you submit.
          </p>
          {result.warnings.length > 0 && (
            <ul className="space-y-1">
              {result.warnings.map((w) => (
                <li key={w} className="flex items-start gap-1.5 rounded-md bg-amber-500/12 px-2 py-1.5 text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="mt-px size-3.5 shrink-0" />
                  {w}
                </li>
              ))}
            </ul>
          )}
          {result.notes.length > 0 && (
            <details className="text-muted-foreground">
              <summary className="flex cursor-pointer items-center gap-1.5 select-none">
                <Wrench className="size-3.5" /> {result.notes.length} part{result.notes.length === 1 ? '' : 's'} of Gemini&rsquo;s answer tidied to fit the brief rules
              </summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {result.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}

/** A field label with a small mark while the value is still the AI's draft. */
export function FieldLabel({ children, ai, htmlFor }: { children: ReactNode; ai?: boolean; htmlFor?: string }) {
  return (
    <Label htmlFor={htmlFor} className="flex items-center gap-1.5">
      {children}
      {ai && (
        <span className="inline-flex items-center gap-0.5 rounded bg-brand-500/12 px-1 py-px text-[10px] font-semibold text-brand-700 dark:text-brand-200" title="Drafted by AI: please check">
          <Sparkles className="size-2.5" /> AI draft
        </span>
      )}
    </Label>
  )
}
