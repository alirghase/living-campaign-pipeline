import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { GitBranch, Plus, Recycle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BriefDetail } from '@/components/BriefDetail'
import { DraftWithAi, FieldLabel } from '@/components/briefs/DraftWithAi'
import type { DraftResult } from '@/ai/agents'
import { draftBriefWithSettings } from '@/ai/draft'
import { Callout, ChannelIcon, ChannelIcons, JourneyPill, MemberAvatar, PageHeader, PriorityBadge, StatusBadge } from '@/components/common'
import { channels } from '@/data/formats'
import { journeyPresets } from '@/data/journeys'
import { member } from '@/data/team'
import type { Channel, Journey, Priority } from '@/data/types'
import { briefStatus, useScoped } from '@/lib/selectors'
import { D, fmtDate } from '@/lib/time'
import { cn } from '@/lib/utils'
import { routeMessage, useStore } from '@/store/useStore'

type Field = 'name' | 'development' | 'journey' | 'objective' | 'audience' | 'headline' | 'messages' | 'channels' | 'priority'

interface FormValues {
  name: string
  development: string
  objective: string
  audience: string
  headline: string
  messages: string
  journey: Journey | null
  selected: Channel[]
  priority: Priority
  ai: Field[]
}

const EMPTY: FormValues = { name: '', development: '', objective: '', audience: '', headline: '', messages: '', journey: null, selected: [], priority: 'Medium', ai: [] }

function NewBriefDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const createBrief = useStore((s) => s.createBrief)
  const navigate = useNavigate()
  const [form, setForm] = useState<FormValues>(EMPTY)
  const [deadline, setDeadline] = useState(() => new Date(Date.now() + 7 * D).toISOString().slice(0, 10))
  const { name, development, objective, audience, headline, messages, journey, selected, priority, ai } = form

  // Draft with AI. The request box is never cleared by a draft, an error or a stop.
  const [request, setRequest] = useState('')
  const [drafting, setDrafting] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [draft, setDraft] = useState<DraftResult | null>(null)
  const [before, setBefore] = useState<FormValues | null>(null)
  const abort = useRef<AbortController | null>(null)

  const preset = journey ? journeyPresets[journey] : null
  const valid = name.trim() && objective.trim() && journey && selected.length > 0

  /** A person's edit: the field is theirs now, not the AI's. */
  const edit = (field: Field, patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch, ai: f.ai.filter((x) => x !== field) }))

  function pickJourney(j: Journey) {
    setForm((f) => ({
      ...f,
      journey: j,
      selected: journeyPresets[j].defaultChannels,
      development: f.development || (j === 'rental' ? 'Oxenden Park, Herne Bay' : 'Hampton Beach, Peterborough'),
      ai: f.ai.filter((x) => x !== 'journey' && x !== 'channels'),
    }))
  }

  async function runDraft() {
    const text = request.trim()
    if (!text) return
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setDrafting(true)
    setDraftError(null)
    try {
      const d = await draftBriefWithSettings(text, { signal: ctrl.signal })
      if (ctrl.signal.aborted) return
      const b = d.brief
      setBefore(form)
      setForm({
        name: b.name,
        development: b.development,
        objective: b.objective,
        audience: b.audience,
        headline: b.masterHeadline,
        messages: b.keyMessages.join('\n'),
        journey: b.journey,
        selected: b.channels,
        priority: b.priority,
        ai: ['name', 'development', 'journey', 'objective', 'audience', 'headline', 'messages', 'channels', 'priority'],
      })
      setDraft(d)
    } catch (e) {
      if ((e as Error).name === 'AbortError') setDraftError(null)
      else setDraftError((e as Error).message || 'Something went wrong.')
    } finally {
      if (abort.current === ctrl) {
        abort.current = null
        setDrafting(false)
      }
    }
  }

  function stopDraft() {
    abort.current?.abort()
    abort.current = null
    setDrafting(false)
  }

  function undoDraft() {
    if (!before) return
    setForm(before)
    setBefore(null)
    setDraft(null)
  }

  function submit(route: boolean) {
    if (!journey) return
    const keyMessages = messages
      .split('\n')
      .map((m) => m.trim())
      .filter(Boolean)
      .slice(0, 4)
    createBrief(
      {
        name: name.trim(),
        journey,
        development: development.trim() || 'Oxenden Park, Herne Bay',
        objective: objective.trim(),
        audience: audience.trim() || 'Renters and first-time buyers in the development catchment.',
        channels: selected,
        priority,
        deadline: new Date(deadline).getTime() + 17 * 3_600_000,
        keyMessages: keyMessages.length ? keyMessages : undefined,
        masterHeadline: headline.trim() || undefined,
      },
      route,
    )
    onOpenChange(false)
    setForm(EMPTY)
    setRequest('')
    setDraft(null)
    setBefore(null)
    setDraftError(null)
    if (route) toast.success(routeMessage(journey), { action: { label: 'View queue', onClick: () => navigate('/routing') } })
    else toast('Saved as draft')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Create new brief</DialogTitle>
          <DialogDescription>One structured brief. The pipeline adapts it for every channel you select. Describe it in your own words and let the Brief Strategist draft it, or fill it in yourself.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4">
          <DraftWithAi
            request={request}
            onRequestChange={setRequest}
            drafting={drafting}
            error={draftError}
            result={draft}
            canUndo={!!before}
            onDraft={runDraft}
            onStop={stopDraft}
            onUndo={undoDraft}
          />
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nb-name" ai={ai.includes('name')}>
              Campaign name
            </FieldLabel>
            <Input id="nb-name" value={name} maxLength={80} onChange={(e) => edit('name', { name: e.target.value })} placeholder="e.g. Rental Spring Launch Leeds" />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nb-dev" ai={ai.includes('development')}>
              Development
            </FieldLabel>
            <Input id="nb-dev" value={development} onChange={(e) => edit('development', { development: e.target.value })} placeholder="e.g. Lapwings, Burleyfields, Stafford" />
          </div>
          <div className="col-span-2 space-y-1.5">
            <FieldLabel ai={ai.includes('journey')}>Journey</FieldLabel>
            <div className="grid grid-cols-2 gap-3">
              {(['rental', 'shared'] as Journey[]).map((j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => pickJourney(j)}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors',
                    journey === j ? (j === 'rental' ? 'border-rental-500 bg-rental-500/10' : 'border-shared-500 bg-shared-500/10') : 'hover:bg-muted/60',
                  )}
                >
                  <JourneyPill journey={j} />
                  <p className="mt-2 text-xs text-muted-foreground">{journeyPresets[j].proposition}</p>
                </button>
              ))}
            </div>
          </div>
          {preset && (
            <div className="fade-in col-span-2 grid grid-cols-3 gap-3 rounded-lg bg-muted/50 p-3 text-xs">
              <div>
                <div className="mb-1 font-semibold">Templates applied</div>
                <ul className="space-y-0.5 text-muted-foreground">
                  {preset.templates.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-1 font-semibold">Tone guidance</div>
                <ul className="space-y-0.5 text-muted-foreground">
                  {preset.toneGuidance.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-1 font-semibold">Required disclaimer</div>
                <p className="text-muted-foreground">{preset.disclaimer}</p>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nb-objective" ai={ai.includes('objective')}>
              Objective
            </FieldLabel>
            <Textarea id="nb-objective" value={objective} onChange={(e) => edit('objective', { objective: e.target.value })} rows={3} placeholder="What should this campaign achieve?" />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nb-audience" ai={ai.includes('audience')}>
              Target audience
            </FieldLabel>
            <Textarea id="nb-audience" value={audience} onChange={(e) => edit('audience', { audience: e.target.value })} rows={3} placeholder="Who are we talking to?" />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nb-headline" ai={ai.includes('headline')}>
              Master headline
            </FieldLabel>
            <Input id="nb-headline" value={headline} maxLength={90} onChange={(e) => edit('headline', { headline: e.target.value })} placeholder="e.g. Make your move to Lapwings" />
            <p className="text-[11px] text-muted-foreground">{headline.length}/60 characters. Every channel adapts from this line.</p>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="nb-messages" ai={ai.includes('messages')}>
              Key messages
            </FieldLabel>
            <Textarea id="nb-messages" value={messages} onChange={(e) => edit('messages', { messages: e.target.value })} rows={3} placeholder={'One per line, 3 or 4 work best'} />
          </div>
          <div className="col-span-2 space-y-1.5">
            <FieldLabel ai={ai.includes('channels')}>Channels</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {channels.map((c) => {
                const on = selected.includes(c.id)
                return (
                  <label key={c.id} className={cn('flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs', on && 'border-primary/50 bg-primary/8')}>
                    <Checkbox checked={on} onCheckedChange={(v) => edit('channels', { selected: v ? [...selected, c.id] : selected.filter((x) => x !== c.id) })} />
                    <ChannelIcon channel={c.id} className="size-3.5" />
                    {c.label}
                  </label>
                )
              })}
            </div>
          </div>
          <div className="space-y-1.5">
            <FieldLabel ai={ai.includes('priority')}>Priority</FieldLabel>
            <Select value={priority} onValueChange={(v) => edit('priority', { priority: v as Priority })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['High', 'Medium', 'Low'] as Priority[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Deadline</Label>
            <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={!valid} onClick={() => submit(false)}>
            Save draft
          </Button>
          <Button disabled={!valid} onClick={() => submit(true)}>
            <GitBranch /> Submit & auto-route
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function Briefs() {
  const { briefs, allAssets } = useScoped()
  const routeBrief = useStore((s) => s.routeBrief)
  const generateAssets = useStore((s) => s.generateAssets)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const id = params.get('open')
    if (id) {
      setOpenId(id)
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  const open = briefs.find((b) => b.id === openId) ?? null
  const openStatus = open ? briefStatus(open, allAssets) : null

  return (
    <div className="space-y-4">
      <PageHeader
        title="Structured Brief Builder"
        subtitle="Every campaign starts from the same structured brief, so nothing downstream has to guess."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> Create new brief
          </Button>
        }
      />
      <Callout>A standardised brief cuts clarification loops and rework downstream.</Callout>
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Campaign</TableHead>
              <TableHead>Journey</TableHead>
              <TableHead>Channels</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assigned to</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {briefs.map((b) => (
              <TableRow key={b.id} className="cursor-pointer" onClick={() => setOpenId(b.id)}>
                <TableCell className="pl-4">
                  <div className="flex items-center gap-1.5 font-medium">
                    {b.name}
                    {b.reusedFrom && <Recycle className="size-3.5 text-brand-500" aria-label="Reused" />}
                  </div>
                  <div className="text-xs text-muted-foreground">{b.development}</div>
                </TableCell>
                <TableCell>
                  <JourneyPill journey={b.journey} />
                </TableCell>
                <TableCell>
                  <ChannelIcons channels={b.channels} />
                </TableCell>
                <TableCell>
                  <PriorityBadge priority={b.priority} />
                </TableCell>
                <TableCell className="text-muted-foreground">{fmtDate(b.createdAt)}</TableCell>
                <TableCell>
                  <StatusBadge status={briefStatus(b, allAssets)} />
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <MemberAvatar id={b.ownerId} size="xs" />
                    <span className="text-xs">{member(b.ownerId).name}</span>
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-[520px] data-[side=right]:sm:max-w-[520px]">
          {open && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <StatusBadge status={openStatus!} />
                  {open.reusedFrom && <span className="text-xs text-brand-500">Reused from an approved campaign</span>}
                </div>
                <SheetTitle className="text-lg">{open.name}</SheetTitle>
                <SheetDescription>Structured brief · created {fmtDate(open.createdAt)}</SheetDescription>
              </SheetHeader>
              <div className="px-4">
                <BriefDetail brief={open} />
              </div>
              <SheetFooter>
                {openStatus === 'Draft' && (
                  <Button
                    onClick={() => {
                      routeBrief(open.id)
                      toast.success(routeMessage(open.journey))
                    }}
                  >
                    <GitBranch /> Route brief
                  </Button>
                )}
                {openStatus === 'Routed' && (
                  <Button
                    onClick={() => {
                      const n = generateAssets(open.id)
                      toast.success(`Generated ${n} channel assets from one brief`)
                      navigate(`/studio?brief=${open.id}`)
                    }}
                  >
                    <Sparkles /> Generate assets
                  </Button>
                )}
                {openStatus !== 'Draft' && openStatus !== 'Routed' && (
                  <Button variant="outline" onClick={() => navigate(`/studio?brief=${open.id}`)}>
                    View assets
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
      <NewBriefDialog open={creating} onOpenChange={setCreating} />
    </div>
  )
}
