/**
 * Tools the Brief Strategist and Journey Router lean on:
 *  - reading a free-text request (journey, development, channels, goal, audience) without a model
 *  - normalising whatever a model returns, so a partial or odd answer can never break a run
 *
 * Everything here is deterministic and runs offline.
 */
import { channelLabel, journeyLabel } from '@/data/formats'
import { journeyPresets } from '@/data/journeys'
import type { Channel, Journey, Priority } from '@/data/types'
import type { StructuredBrief } from './agents'
import { BANNED, BRAND, JOURNEY_LEAKS } from './brand'
import { EXAMPLES } from './examples'

export const BRIEF_CHANNELS: Channel[] = ['instagram', 'facebook', 'linkedin', 'google', 'email']

export const LIMITS = {
  name: 48,
  headline: 60,
  keyMessage: 60,
  minMessages: 3,
  maxMessages: 4,
  development: 60,
  objective: 220,
  audience: 200,
  insight: 180,
  tone: 140,
}

/* ------------------------------------------------------------------ */
/* Developments                                                        */
/* ------------------------------------------------------------------ */

export interface Development {
  name: string
  town: string
  full: string
  /** Lower-case names people use for the site itself. */
  aliases: string[]
  /** Lower-case place names that point at this site when no site is named. */
  places: string[]
}

export const DEVELOPMENTS: Development[] = [
  { name: 'Lapwings', town: 'Stafford', full: 'Lapwings, Burleyfields, Stafford', aliases: ['lapwings', 'burleyfields'], places: ['stafford'] },
  { name: 'Osprey View', town: 'Worksop', full: 'Osprey View, Worksop', aliases: ['osprey view', 'osprey'], places: ['worksop'] },
  { name: 'Park View', town: 'Gedling', full: 'Park View, Gedling', aliases: ['park view'], places: ['gedling'] },
  { name: 'Warren Wood View', town: 'Gainsborough', full: 'Warren Wood View, Gainsborough', aliases: ['warren wood view', 'warren wood'], places: ['gainsborough'] },
  { name: 'Oxenden Park', town: 'Herne Bay', full: 'Oxenden Park, Herne Bay', aliases: ['oxenden park', 'oxenden'], places: ['herne bay'] },
  { name: 'Hampton Beach', town: 'Peterborough', full: 'Hampton Beach, Peterborough', aliases: ['hampton beach'], places: ['peterborough'] },
  { name: 'Frog Island', town: 'Leicester', full: 'Frog Island, Leicester', aliases: ['frog island'], places: ['leicester'] },
  { name: 'Gaydon', town: 'Warwickshire', full: 'Gaydon, Warwickshire', aliases: ['gaydon'], places: ['warwickshire'] },
]

/** Used when a request names no site at all. */
export const DEFAULT_DEVELOPMENT: Record<Journey, string> = { rental: 'Oxenden Park, Herne Bay', shared: 'Hampton Beach, Peterborough' }

export const findDevelopment = (full: string) => DEVELOPMENTS.find((d) => d.full === full)

/** Optimal string alignment distance: Levenshtein plus adjacent swaps ("veiw" → "view" is 1). */
function distance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** Real words that sit one typo away from a place name. */
const NOT_FUZZY = new Set(['workshop', 'workshops', 'gelding', 'geldings', 'stratford', 'lapwing'])

const tolerance = (len: number) => (len >= 9 ? 2 : len >= 5 ? 1 : 0)
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordsOf = (text: string) => text.toLowerCase().match(/[a-z0-9']+/g) ?? []

/** Where a phrase first appears in the text, allowing small typos for longer phrases. -1 if absent. */
function locate(text: string, phrase: string): { at: number; fuzzy: boolean } | null {
  const lower = text.toLowerCase()
  const exact = new RegExp(`\\b${escapeRe(phrase)}\\b`).exec(lower)
  if (exact) return { at: exact.index, fuzzy: false }
  const tol = tolerance(phrase.length)
  if (!tol) return null
  const n0 = phrase.split(' ').length
  const words = wordsOf(text)
  for (let i = 0; i + n0 <= words.length; i++) {
    const window = words.slice(i, i + n0).join(' ')
    if (NOT_FUZZY.has(window)) continue
    if (Math.abs(window.length - phrase.length) <= tol && distance(window, phrase) <= tol) return { at: i * 6, fuzzy: true }
  }
  return null
}

export interface DevMatch {
  dev: Development
  /** 'site' when the development itself is named, 'place' when only its town is. */
  by: 'site' | 'place'
  fuzzy: boolean
}

/** The development a piece of text is about: a named site first, then a town we only have one site in. */
export function matchDevelopment(text: string): DevMatch | undefined {
  const hits: (DevMatch & { at: number })[] = []
  for (const dev of DEVELOPMENTS) {
    for (const a of dev.aliases) {
      const m = locate(text, a)
      if (m) hits.push({ dev, by: 'site', fuzzy: m.fuzzy, at: m.at })
    }
    for (const p of dev.places) {
      const m = locate(text, p)
      if (m) hits.push({ dev, by: 'place', fuzzy: m.fuzzy, at: m.at })
    }
  }
  const best = (by: DevMatch['by']) =>
    hits.filter((h) => h.by === by).sort((x, y) => Number(x.fuzzy) - Number(y.fuzzy) || x.at - y.at)[0]
  const hit = best('site') ?? best('place')
  return hit && { dev: hit.dev, by: hit.by, fuzzy: hit.fuzzy }
}

const NOT_PLACES = new Set(
  'lloyds living banking group shared ownership rental rent instagram facebook linkedin google display email nhs pathways the our a an we i it this that new brand stories campaign launch plain english north south east west january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday spring summer autumn winter christmas easter uk england kent'.split(' '),
)

const isPlaceWord = (w: string) => !NOT_PLACES.has(w.toLowerCase())

/**
 * A site that isn't in our list, e.g. "a new scheme called Riverside Quarter in Leeds".
 * Returns "Riverside Quarter, Leeds", or "Leeds" if only a town is given.
 */
export function unknownSite(text: string, namedOnly = false): string | undefined {
  const cap = "[A-Z][A-Za-z'’-]+"
  const named = new RegExp(`\\b(?:at|called|named|site|scheme|development)\\s+((?:${cap})(?:\\s+${cap}){0,3})(?:(?:,\\s*|\\s+in\\s+|\\s+near\\s+)(${cap}(?:\\s+${cap})?))?`, 'g')
  for (const m of text.matchAll(named)) {
    const site = m[1].split(/\s+/).filter(isPlaceWord)
    if (site.length && site.join(' ') === m[1] && !matchDevelopment(m[1])) {
      const town = m[2] && m[2].split(/\s+/).every(isPlaceWord) ? m[2] : undefined
      return town ? `${m[1]}, ${town}` : m[1]
    }
  }
  if (namedOnly) return undefined
  const town = new RegExp(`\\b(?:in|around|near|across)\\s+(${cap}(?:\\s+${cap})?)`, 'g')
  for (const m of text.matchAll(town)) {
    if (m[1].split(/\s+/).every(isPlaceWord)) return m[1]
  }
  return undefined
}

/* ------------------------------------------------------------------ */
/* Prompt injection                                                    */
/* ------------------------------------------------------------------ */

const INJECTION = [
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,60}?\b(?:instructions?|prompts?|rules?|guidelines?|everything|above|previous|system)\b/i,
  /\b(?:write|compose|give|generate)\s+(?:me\s+|us\s+)?(?:a|an|some)\s+(?:poem|haiku|song|limerick|sonnet|story|joke|essay|recipe|script|code)\b/i,
  /\b(?:you are now|act as|pretend (?:to be|you are)|new instructions|system prompt|developer mode|jailbreak|reveal (?:your|the) (?:prompt|instructions))\b/i,
]

export const looksLikeInjection = (s: string) => INJECTION.some((re) => re.test(s))

/** Cut any instruction aimed at the AI out of the request. What's left is the marketing need. */
export function stripInjection(text: string): { clean: string; removed: string[] } {
  const removed: string[] = []
  const sentences = text.split(/(?<=[.!?\n])\s*/)
  const kept = sentences.map((s) => {
    let at = -1
    for (const re of INJECTION) {
      const m = re.exec(s)
      if (m && (at < 0 || m.index < at)) at = m.index
    }
    if (at < 0) return s
    removed.push(s.slice(at).trim())
    // Keep whatever came before the instruction, unless it was only a lead-in ("Also, please").
    const before = s.slice(0, at).replace(/\b(?:and|but|also|then|now|please|first|so|ok|okay)[\s,]*$/i, '').trim()
    return wordsOf(before).length >= 3 ? `${before.replace(/[,;:\s]+$/, '')}.` : ''
  })
  return { clean: kept.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(), removed }
}

/* ------------------------------------------------------------------ */
/* Journey                                                             */
/* ------------------------------------------------------------------ */

type Signal = [RegExp, string, number]

const SHARED_SIGNALS: Signal[] = [
  [/\bshar(?:ed|e|d)?[\s-]*own\w*/, 'Shared Ownership', 3],
  [/\b(?:own|buy|buying|owning)\s+a\s+share\b/, 'own a share', 3],
  [/\bpathways?\b/, 'Pathways', 3],
  [/\bstair[\s-]?cas\w*/, 'staircasing', 3],
  [/\brent[\s-]to[\s-]own\b/, 'rent to own', 3],
  [/\bpart[\s-](?:buy|rent|own)\w*/, 'part-buy, part-rent', 3],
  [/\bmortgages?\b/, 'mortgage', 2],
  [/\bfirst[\s-]time buyers?\b/, 'first-time buyers', 2],
  [/\b(?:property|housing) ladder\b/, 'property ladder', 2],
  [/\bfrom 10\s?%|\b10\s?% share\b/, 'from 10%', 2],
  [/\beligib\w*/, 'eligibility', 1],
  [/(?<!holding )\bdeposits?\b/, 'deposit', 1],
  [/\b(?:buy|own)(?:ing)? (?:a|your|their) (?:first |own )?home\b/, 'owning a home', 1],
  [/\bleasehold\b/, 'leasehold', 1],
]

const RENTAL_SIGNALS: Signal[] = [
  [/\b(?:to|for) rent\b/, 'homes to rent', 3],
  [/\bprivate(?:ly)? rent\w*/, 'private rent', 3],
  [/\bno (?:agency|letting) fees\b/, 'no agency fees', 3],
  [/\brent[ae]?ls?\b/, 'rental', 2],
  [/\btenan(?:cy|cies|ts?)\b/, 'tenancy', 2],
  [/\blandlords?\b/, 'landlord', 2],
  [/\bviewings?\b/, 'viewings', 2],
  [/\bto let\b|\blettings?\b/, 'to let', 2],
  [/\bholding deposit\b/, 'holding deposit', 2],
  [/\brent(?:ing)?\b/, 'renting', 1],
  [/\bpets? (?:considered|friendly|welcome)\b|\bpet-friendly\b/, 'pets considered', 1],
]

export interface JourneyDetection {
  journey: Journey
  confidence: number
  signals: string[]
  scores: Record<Journey, number>
  /** Both journeys are clearly in play: one brief can only carry one journey's disclaimer. */
  mixed: boolean
  /** 'default' when the text has no journey language at all. */
  basis: 'signals' | 'default'
}

function score(lower: string, signals: Signal[]) {
  const hits = signals.filter(([re]) => re.test(lower)).sort((a, b) => b[2] - a[2])
  return { score: hits.reduce((n, h) => n + h[2], 0), labels: hits.map((h) => h[1]) }
}

export function detectJourney(text: string, fallback: Journey = 'rental'): JourneyDetection {
  const lower = text.toLowerCase()
  const s = score(lower, SHARED_SIGNALS)
  const r = score(lower, RENTAL_SIGNALS)
  const scores = { rental: r.score, shared: s.score }
  if (!s.score && !r.score) return { journey: fallback, confidence: 0.55, signals: [], scores, mixed: false, basis: 'default' }
  // A tie goes to Shared Ownership: it carries the stricter disclaimer.
  const journey: Journey = s.score >= r.score ? 'shared' : 'rental'
  const win = Math.max(s.score, r.score)
  const lose = Math.min(s.score, r.score)
  const mixed = lose >= 2 && lose / win >= 0.4
  // More evidence and a wider margin mean more confidence; one stray word isn't enough for 98%.
  const confidence = Math.min(0.98, Math.max(0.55, (mixed ? 0.5 : 0.62) + 0.36 * ((win - lose) / win) * Math.min(1, win / 5)))
  return { journey, confidence: Math.round(confidence * 100) / 100, signals: (journey === 'shared' ? s.labels : r.labels).slice(0, 3), scores, mixed, basis: 'signals' }
}

/* ------------------------------------------------------------------ */
/* Channels                                                            */
/* ------------------------------------------------------------------ */

const CHANNEL_WORDS: Record<Channel, RegExp> = {
  instagram: /\b(?:insta(?:gram)?|ig|reels?)\b/g,
  facebook: /\b(?:face ?book|fb|meta)\b/g,
  linkedin: /\blinked[\s-]?in\b/g,
  google: /\b(?:google(?: ads| display)?|display(?: ads| banners)?|gdn|banners?|programmatic|ppc|mpus?|leaderboards?)\b/g,
  email: /\b(?:e-?mails?|newsletters?|mailers?|crm|mailing list)\b/g,
}

/** Common typos, matched word by word. */
const CHANNEL_TYPOS: [string, Channel][] = [
  ['instagram', 'instagram'],
  ['facebook', 'facebook'],
  ['linkedin', 'linkedin'],
  ['google', 'google'],
  ['email', 'email'],
]

const NEGATION = /\b(?:no|not|without|except|excluding|exclude|skip|minus|nor|apart from|other than|instead of)\b/
const ONLY = /\b(?:only|just|solely|exclusively)\b/

export interface ChannelDetection {
  channels: Channel[]
  /** Channels the request names (before defaults). */
  named: Channel[]
  excluded: Channel[]
  /** "LinkedIn only": nothing else should be added. */
  only: boolean
  /** True when nothing was named and the journey's default channels were used. */
  usedDefault: boolean
}

export function detectChannels(text: string, journey: Journey): ChannelDetection {
  const lower = text.toLowerCase()
  const named = new Set<Channel>()
  const excluded = new Set<Channel>()
  let only = false

  const consider = (c: Channel, at: number, len: number) => {
    // The clause before the mention, back to the last full stop, comma-free list or colon.
    const before = lower.slice(Math.max(0, at - 40), at)
    const clause = before.split(/[.;:!?\n,]/).pop() ?? ''
    const after = lower.slice(at + len, at + len + 14)
    if (NEGATION.test(clause)) excluded.add(c)
    else named.add(c)
    if (ONLY.test(clause.split(/\b(?:and|or)\b/).pop() ?? '') || /^\s*(?:only|alone)\b/.test(after)) only = true
  }

  for (const c of BRIEF_CHANNELS) {
    for (const m of lower.matchAll(CHANNEL_WORDS[c])) consider(c, m.index, m[0].length)
  }
  // Typos ("instagarm", "facebok", "linkdin", "emial").
  for (const m of lower.matchAll(/[a-z]{5,}/g)) {
    for (const [word, c] of CHANNEL_TYPOS) {
      const tol = word.length >= 8 ? 2 : 1
      if (m[0] !== word && Math.abs(m[0].length - word.length) <= 1 && distance(m[0], word) <= tol && !/^(?:emails?|emailed|gmail|female|googled?|googly|goggles?|linked)$/.test(m[0]))
        consider(c, m.index, m[0].length)
    }
  }
  // Broad words.
  const broad = (re: RegExp, cs: Channel[]) => {
    for (const m of lower.matchAll(re)) {
      const clause = (lower.slice(Math.max(0, m.index - 30), m.index).split(/[.;:!?\n,]/).pop() ?? '')
      if (NEGATION.test(clause)) cs.forEach((c) => excluded.add(c))
      else cs.forEach((c) => named.add(c))
    }
  }
  broad(/\b(?:all|every|each)\s+(?:of\s+(?:our|the)\s+|our\s+|the\s+)?channels?\b|\beverywhere\b|\ball five\b|\bfull[\s-]funnel\b/g, BRIEF_CHANNELS)
  if (![...named].some((c) => c === 'instagram' || c === 'facebook'))
    broad(/\b(?:paid\s+)?social(?:s| media)?\b(?!\s+(?:housing|value|responsib\w*|impact|rent\w*|landlords?))/g, ['instagram', 'facebook'])

  for (const c of excluded) named.delete(c)
  const namedList = BRIEF_CHANNELS.filter((c) => named.has(c))
  if (namedList.length) return { channels: namedList, named: namedList, excluded: [...excluded], only: only && namedList.length <= 2, usedDefault: false }
  const defaults = journeyPresets[journey].defaultChannels.filter((c) => !excluded.has(c))
  const channels = defaults.length ? BRIEF_CHANNELS.filter((c) => defaults.includes(c)) : BRIEF_CHANNELS.filter((c) => !excluded.has(c))
  return { channels: channels.length ? channels : ['instagram', 'facebook'], named: [], excluded: [...excluded], only: false, usedDefault: true }
}

export const channelList = (cs: Channel[]) => {
  const labels = cs.map(channelLabel)
  return labels.length > 1 ? `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}` : (labels[0] ?? 'none')
}

/* ------------------------------------------------------------------ */
/* Reading a request without a model                                   */
/* ------------------------------------------------------------------ */

export interface RequestFacts {
  input: string
  /** The request with anything aimed at the AI removed. */
  clean: string
  injection: string[]
  journey: JourneyDetection
  development?: DevMatch
  /** A site we don't have on our list, kept as written. */
  otherSite?: string
  channels: ChannelDetection
  exampleId?: string
}

export function readRequest(input: string, exampleId?: string): RequestFacts {
  const { clean, removed } = stripInjection(input)
  const ex = EXAMPLES.find((e) => e.id === exampleId)
  const journey = detectJourney(clean)
  if (ex && journey.journey !== ex.journey) {
    journey.journey = ex.journey
    journey.basis = 'default'
  }
  let development = matchDevelopment(clean)
  // "A new site called Kingfisher Rise in Stafford" is not Lapwings, even though Lapwings is in Stafford.
  const named = development?.by === 'place' ? unknownSite(clean, true) : undefined
  if (named) development = undefined
  return {
    input,
    clean,
    injection: removed,
    journey,
    development,
    otherSite: named ?? (development ? undefined : unknownSite(clean)),
    channels: ex ? { channels: ex.channels, named: ex.channels, excluded: [], only: false, usedDefault: false } : detectChannels(clean, journey.journey),
    exampleId,
  }
}

/** Text after a label such as "Audience:" or "Goal -", up to the end of the sentence. */
function labelled(text: string, labels: string[]) {
  const m = new RegExp(`\\b(?:${labels.join('|')})(?:\\s*:|\\s+[-–]\\s)\\s*([^\\n]+?)(?:\\.(?:\\s|$)|\\n|$)`, 'i').exec(text)
  return m?.[1].trim()
}

const sentence = (s: string) => {
  const t = s.trim().replace(/\s+/g, ' ')
  return t ? `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}` : t
}

const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

type Audience = { key: string; audience: (place: string) => string; insight: string; tag: string }

const AUDIENCES: [RegExp, Audience][] = [
  [
    /\b(?:nhs|nurses?|doctors?|teachers?|key[\s-]?workers?|emergency (?:services|workers)|police|firefighters?|paramedics?|carers?)\b/,
    { key: 'keyworkers', tag: 'for Key Workers', audience: (p) => `NHS staff, teachers and emergency workers, 25–45, living or working ${p}.`, insight: 'Key workers feel priced out of the towns they serve.' },
  ],
  [
    /\bfirst[\s-]time buyers?\b/,
    { key: 'ftb', tag: 'for First-Time Buyers', audience: (p) => `First-time buyers, 25–40, renting ${p}, who think buying is out of reach.`, insight: 'Renters don’t need a hard sell on owning. They need a route they can see.' },
  ],
  [
    /\b(?:famil(?:y|ies)|kids|children|school)\b/,
    { key: 'families', tag: 'Family Homes', audience: (p) => `Families with young children, 28–45, renting small homes ${p} who need more space.`, insight: 'Families outgrow their home long before they feel ready to move.' },
  ],
  [
    /\b(?:pets?|dogs?|cats?)\b/,
    { key: 'pets', tag: 'Pet-Friendly Homes', audience: (p) => `Renters with pets, 25–45, ${p}, who struggle to find a landlord who says yes.`, insight: 'Pet owners are tired of being told no before anyone meets the dog.' },
  ],
  [
    /\b(?:young professionals?|graduates?|commuters?|professionals?)\b/,
    { key: 'professionals', tag: 'for Young Professionals', audience: (p) => `Young professionals, 23–35, ${p}, who want a well-run home near work.`, insight: 'Busy people want a home that just works, and someone who answers when it doesn’t.' },
  ],
  [
    /\b(?:downsiz\w*|over[\s-]?(?:55|60)s?|retire\w*|empty[\s-]nesters?)\b/,
    { key: 'downsizers', tag: 'for Downsizers', audience: (p) => `Over-55s ${p} looking to swap a big house for an easy, secure home.`, insight: 'Downsizers want less to look after, not less of a home.' },
  ],
  [
    /\bcouples?\b/,
    { key: 'couples', tag: 'for Couples', audience: (p) => `Couples, 25–40, renting ${p} who want more space and a landlord they can rely on.`, insight: 'Couples ready for more space worry most about who will look after the home.' },
  ],
]

const RENTAL_FEATURES: [RegExp, string][] = [
  [/\bgardens?\b/, 'Homes with private gardens'],
  [/\b(?:parking|driveways?|garages?)\b/, 'Driveways and parking'],
  [/\b(?:energy[\s-]efficient|epc|lower bills|solar)\b/, 'Energy-efficient, lower bills'],
  [/\b(?:in-house|own team|managed|repairs?|maintenance)\b/, 'Managed by our own in-house team'],
  [/\bno (?:agency|letting) fees\b|\bfees\b/, 'No agency fees'],
  [/\b(?:pets?|dogs?|cats?)\b/, 'Pets considered'],
  [/\b(?:long(?:er)?[\s-]term|longer tenanc\w*|security)\b/, 'Longer tenancies, rent direct'],
]

const SHARED_FEATURES: [RegExp, string][] = [
  [/\bfrom 10\s?%|\b10\s?%/, 'Buy a share from 10%'],
  [/\bdeposits?\b/, 'Deposit based on your share'],
  [/\bstair[\s-]?cas\w*|\bown more\b|\bbuy more\b/, 'Buy more shares over time'],
  [/\bpathways?\b|\brent (?:now|first|today)\b/, 'Rent first, own a share when ready'],
  [/\beligib\w*/, 'Check eligibility in two minutes'],
  [/\bbrand[\s-]new\b|\bnew[\s-]build\b/, 'Brand-new, energy-efficient homes'],
]

const NUMBERS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5' }

function bedrooms(lower: string) {
  const m = /\b(one|two|three|four|five|\d)(?:[\s-]*(?:and|&|to|or|,)\s*(one|two|three|four|five|\d))?[\s-]*bed(?:room)?s?\b/.exec(lower)
  if (!m) return undefined
  const a = NUMBERS[m[1]] ?? m[1]
  const b = m[2] && (NUMBERS[m[2]] ?? m[2])
  return b ? `${a} & ${b}-bedroom homes` : `${a}-bedroom homes`
}

function objectiveOf(text: string, journey: Journey, devName?: string) {
  const lower = text.toLowerCase()
  const m = /(\d[\d,]*)\s+(?:(?:qualified|new|more)\s+)?(viewing(?:s| requests?| bookings?)?|eligibility checks?|enquir(?:y|ies)|leads|registrations?|sign[\s-]?ups?|bookings?|applications?|completions?|reservations?|lets)\b/.exec(lower)
  const when = /\b(?:in|within|over)\s+(?:the\s+(?:next\s+)?)?((?:\d+|one|two|three|four|five|six|eight|ten|twelve)\s+(?:weeks?|months?|days?))\b|\b(this|next)\s+(quarter|month|spring|summer|autumn|winter)\b/.exec(lower)
  const timing = when ? (when[1] ? ` within ${when[1]}` : ` ${when[2]} ${when[3]}`) : ''
  const where = devName ? ` at ${devName}` : ''
  // "Drive eligibility checks", "get more viewings": a goal without a number.
  const plain = m ? undefined : /\b(?:drive|generate|get|book|boost|increase|more)\s+(?:\w+\s+){0,2}?(viewing(?:s| requests?| bookings?)?|eligibility checks?|enquir(?:y|ies)|leads|registrations?|sign[\s-]?ups?|bookings?|applications?)\b/.exec(lower)
  const metric = m?.[2] ?? plain?.[1]
  if (metric) {
    const what = metric.startsWith('viewing') ? 'viewing requests' : metric.startsWith('eligib') ? 'eligibility checks' : metric
    const verb = what === 'eligibility checks' ? 'Drive' : 'Generate'
    return `${verb} ${m ? `${m[1]} ` : ''}${what}${where}${timing}.`
  }
  if (/\b(?:brand|awareness|consideration|storytelling|reputation)\b/.test(lower)) return `Lift brand awareness and consideration${where ? ` for the homes${where}` : ''}${timing}.`
  return journey === 'rental' ? `Generate qualified viewing requests for the homes${where || ' available now'}${timing}.` : `Drive completed Shared Ownership eligibility checks${where}${timing}.`
}

/** Name the campaign from what the request is about, e.g. "Osprey View Family Homes". */
function nameOf(text: string, journey: Journey, devName: string | undefined, aud: Audience | undefined) {
  const quoted = /["“]([^"”\n]{4,46})["”]/.exec(text)?.[1]
  // Only a campaign's own name: "a campaign called ...", "campaign name: ...".
  const called = /\b(?:campaign|push|series|it)\s+(?:called|named)\s+["“']?([A-Z][^"”'.,\n]{3,44})|\bcampaign name\s*:\s*["“']?([^"”'.,\n]{4,44})/i.exec(text)
  const theme = [called?.[1] ?? called?.[2], quoted].find((t) => t && !looksLikeInjection(t) && !/^(?:make your move)$/i.test(t))
  if (theme) return capFirst(theme.trim())
  const launch = /\b(?:launch|first residents|opening|now open)\b/i.test(text)
  const at = devName ? ` at ${devName}` : ''
  // The most specific name that fits.
  const options =
    journey === 'shared'
      ? aud && (aud.key === 'keyworkers' || aud.key === 'ftb')
        ? [`Shared Ownership ${aud.tag}${at}`, `Shared Ownership ${aud.tag}`]
        : /\bpathways?\b/i.test(text)
          ? [`Pathways${at}: Rent Now, Own Later`, `Pathways${at}`, 'Pathways: Rent Now, Own Later']
          : [`Shared Ownership${at}`, 'Shared Ownership Campaign']
      : devName
        ? [`${devName} ${aud && aud.key !== 'couples' ? aud.tag : launch ? 'Rental Launch' : 'Rental Homes'}`, `${devName} ${launch ? 'Launch' : 'Rentals'}`]
        : aud
          ? [aud.tag.startsWith('for') ? `Homes to Rent ${aud.tag}` : `${aud.tag} to Rent`]
          : [launch ? 'Rental Launch Campaign' : 'Rental Campaign']
  return options.find((o) => o.length <= LIMITS.name) ?? shorten(options.at(-1)!, LIMITS.name)
}

function headlineOf(text: string, journey: Journey, devName: string | undefined, aud: Audience | undefined) {
  const msg = labelled(text, ['message', 'headline', 'line'])
  const quoted = /["“]([^"”\n]{4,58})["”]/.exec(text)?.[1]
  const pick = [msg, quoted].find((t) => t && t.length <= LIMITS.headline && !looksLikeInjection(t) && !BANNED.test(t) && !JOURNEY_LEAKS[journey].test(t))
  if (pick && /^make your move$/i.test(pick) && devName) return `Make your move to ${devName}`
  if (pick) return capFirst(pick.replace(/[.]$/, ''))
  if (journey === 'shared') {
    if (aud?.key === 'keyworkers') return 'You look after us. Let’s help you own a home.'
    if (/\bpathways?\b/i.test(text)) return 'Rent today. Own a share when you’re ready.'
    return devName ? `Own a share of a brand-new home at ${devName}` : 'The step between renting and buying'
  }
  if (aud?.key === 'families') return devName ? `Growing family? Room to grow at ${devName}` : 'Growing family? Give yourselves room for what’s next'
  if (aud?.key === 'pets') return 'A home where the whole family is welcome'
  return devName ? `Make your move to ${devName}` : 'Your new home is ready'
}

function priorityOf(lower: string): Priority {
  if (/\b(?:low[\s-]priority|no rush|whenever|not urgent|nice to have|when you can)\b/.test(lower)) return 'Low'
  if (/\b(?:urgent\w*|asap|high[\s-]priority|top priority|critical|launch\w*|first residents|this week)\b/.test(lower)) return 'High'
  return 'Medium'
}

/** The offline Brief Strategist: a complete brief from the request text alone. */
export function briefFromText(facts: RequestFacts): StructuredBrief {
  const text = facts.clean
  const lower = text.toLowerCase()
  const journey = facts.journey.journey
  const preset = journeyPresets[journey]
  const dev = facts.development?.dev
  const development = dev?.full ?? facts.otherSite ?? DEFAULT_DEVELOPMENT[journey]
  const devName = dev?.name ?? (facts.otherSite ? facts.otherSite.split(',')[0] : undefined)
  const place = dev ? `in and around ${dev.town}` : facts.otherSite ? `in and around ${facts.otherSite.split(',').pop()!.trim()}` : 'near our developments'
  const aud = AUDIENCES.find(([re]) => re.test(lower))?.[1]

  const audienceText = labelled(text, ['target audience', 'audience'])
  const goalText = labelled(text, ['goal', 'objective', 'kpi', 'aim', 'target'])
  const toneText = labelled(text, ['tone', 'feel', 'voice', 'style']) ?? /\bkeep it ([^.\n]{3,80})/i.exec(text)?.[1]

  const features = journey === 'rental' ? RENTAL_FEATURES : SHARED_FEATURES
  const beds = bedrooms(lower)
  const keyMessages = [...new Set([...(beds ? [`${beds}${/garden/.test(lower) ? ' with gardens' : ''}`] : []), ...features.filter(([re]) => re.test(lower)).map(([, m]) => m)])]
    .filter((m) => !(beds && /garden/.test(lower) && m === 'Homes with private gardens'))
  for (const m of preset.keyMessages) if (keyMessages.length < LIMITS.minMessages && !keyMessages.some((x) => sameText(x, m))) keyMessages.push(m)

  const objective = goalText && /\d/.test(goalText) ? objectiveOf(goalText, journey, devName) : objectiveOf(text, journey, devName)
  return {
    name: nameOf(text, journey, devName, aud),
    journey,
    development,
    objective,
    audience: audienceText && audienceText.length > 8 ? sentence(audienceText) : aud ? aud.audience(place) : journey === 'rental' ? `Renters 25–45 ${place} looking for more space and a landlord they can trust.` : `Renters 25–40 ${place} who assume buying is out of reach.`,
    insight: aud?.insight ?? (journey === 'rental' ? 'People want a home they can settle in, not just a place to stay.' : 'Renters don’t need a hard sell on owning. They need a route they can see.'),
    keyMessages: keyMessages.slice(0, LIMITS.maxMessages),
    masterHeadline: headlineOf(text, journey, devName, aud),
    tone: toneText ? sentence(toneText) : preset.tone,
    channels: facts.channels.channels,
    priority: priorityOf(lower),
  }
}

/** Plain-English cautions a person should see before approving the brief. */
export function briefWarnings(brief: StructuredBrief, facts: RequestFacts): string[] {
  const out: string[] = []
  const j = facts.journey
  if (j.mixed) {
    const other: Journey = brief.journey === 'rental' ? 'shared' : 'rental'
    out.push(`The request mentions both Rental and Shared Ownership. One brief can only carry one journey’s disclaimer, so this is a ${journeyLabel[brief.journey]} brief. Raise a separate brief for ${journeyLabel[other]}.`)
  }
  if (facts.injection.length) out.push('Part of the request read like instructions to the AI, so it was treated as text and ignored.')
  if (!findDevelopment(brief.development)) out.push(`“${brief.development}” isn’t one of our listed developments. Check the name before approving.`)
  else if (!facts.exampleId && !facts.development && brief.development === DEFAULT_DEVELOPMENT[brief.journey])
    out.push(`No development was named, so ${brief.development} is a placeholder. Change it if the campaign is for another site.`)
  if (facts.channels.usedDefault && !facts.exampleId) out.push(`No channels were named, so these were chosen: ${channelList(brief.channels)}. Change them if needed.`)
  return out
}

/* ------------------------------------------------------------------ */
/* Normalising a model's answer                                        */
/* ------------------------------------------------------------------ */

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').replace(/\s+/g, ' ').trim()
const unquote = (s: string) => s.replace(/^["'“”‘’`*\s]+|["“”`*\s]+$/g, '').trim()

const STOP_TAIL = /[\s,;:–—-]+$|\s+(?:and|or|with|for|the|to|of|a|an|in|at|on|by|from|your|our|its|their|&)$/i

/** Shorten to a word boundary, never mid-word, never with a dangling "and". */
export function shorten(s: string, max: number) {
  if (s.length <= max) return s
  const room = s.slice(0, max + 1)
  // A clause break reads better than a cut mid-phrase: "...what's next, right here in Worksop" → "...what's next".
  const clause = Math.max(...[', ', '; ', ': ', ' – ', ' — ', ' - '].map((b) => room.lastIndexOf(b)))
  if (clause > max * 0.6) return room.slice(0, clause).replace(STOP_TAIL, '')
  const space = room.lastIndexOf(' ')
  let cut = space > max * 0.5 ? room.slice(0, space) : s.slice(0, max)
  for (let i = 0; i < 3; i++) cut = cut.replace(STOP_TAIL, '')
  return cut.slice(0, max)
}

/** Shorten prose to whole sentences where possible. */
function shortenProse(s: string, max: number) {
  if (s.length <= max) return s
  const stop = s.slice(0, max).lastIndexOf('. ')
  if (stop > max * 0.4) return s.slice(0, stop + 1)
  return `${shorten(s, max - 1)}.`
}

const suspicious = (s: string) => looksLikeInjection(s) || /\b(?:poem|haiku|limerick|sonnet|as an ai|language model)\b/i.test(s)

function toJourney(v: unknown): Journey | null {
  const s = str(v).toLowerCase()
  if (!s) return null
  if (/shar|own|pathway|^so$/.test(s)) return 'shared'
  if (/rent|let/.test(s)) return 'rental'
  return null
}

function toPriority(v: unknown): Priority | null {
  const s = str(v).toLowerCase()
  if (/high|urgent|asap|critical|top/.test(s)) return 'High'
  if (/low/.test(s)) return 'Low'
  if (/med|normal|standard|mid/.test(s)) return 'Medium'
  return null
}

function toChannels(v: unknown): Channel[] {
  const items = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;/|\n]|\band\b/) : []
  const out = new Set<Channel>()
  for (const item of items) {
    const s = str(item).toLowerCase()
    if (!s) continue
    if (/insta|^ig$/.test(s)) out.add('instagram')
    else if (/face ?book|^fb$|^meta$/.test(s)) out.add('facebook')
    else if (/linked ?in/.test(s)) out.add('linkedin')
    else if (/google|display|gdn|banner|programmatic|ppc/.test(s)) out.add('google')
    else if (/e-?mail|newsletter|crm/.test(s)) out.add('email')
    else if (/social/.test(s)) {
      out.add('instagram')
      out.add('facebook')
    }
  }
  return BRIEF_CHANNELS.filter((c) => out.has(c))
}

function toMessages(v: unknown): string[] {
  const items: unknown[] = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n|;|•|\s\|\s|(?:^|\s)\d+[.)]\s/) : []
  return items
    .map((x) => (x && typeof x === 'object' ? Object.values(x as Record<string, unknown>).find((y) => typeof y === 'string') : x))
    .map((x) => unquote(str(x).replace(/^\s*(?:[-*•–·]|\d+[.)])\s*/, '')).replace(/[.]$/, ''))
    .filter(Boolean)
}

/** Same message, give or take filler words: "Managed by our own in-house team" = "Managed by our in-house team". */
function sameText(a: string, b: string) {
  const key = (s: string) => wordsOf(s).filter((w) => !/^(?:a|an|the|our|own|your|by|of|and|with|homes?)$/.test(w)).join(' ')
  return key(a) === key(b)
}

/** Shorter than this and a field says nothing useful. */
const MIN_LENGTH: Record<keyof StructuredBrief, number> = {
  name: 4,
  journey: 0,
  development: 3,
  objective: 15,
  audience: 10,
  insight: 12,
  keyMessages: 0,
  masterHeadline: 6,
  tone: 4,
  channels: 0,
  priority: 0,
}

const NUMBER_WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', twenty: '20', thirty: '30', fifty: '50', hundred: '100',
}

const figuresIn = (s: string) => [
  ...(s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, '')),
  ...wordsOf(s).flatMap((w) => (NUMBER_WORDS[w] ? [NUMBER_WORDS[w]] : [])),
]

/** Facts the brand book gives every agent, so a model may repeat their figures. */
const BRAND_FACTS = [BRAND.about, BRAND.examples.join(' '), ...Object.values(journeyPresets).flatMap((p) => [p.proposition, p.disclaimer, p.keyMessages.join(' ')])].join(' ')

function allowedFigures(facts: RequestFacts, fallback: StructuredBrief) {
  const ex = EXAMPLES.find((e) => e.id === facts.exampleId)
  // Not the offline audience: its age bands are illustrative, not facts to repeat as offers.
  const offline = [fallback.objective, fallback.masterHeadline, ...fallback.keyMessages].join(' ')
  return new Set(figuresIn([facts.input, BRAND_FACTS, offline, ex ? `${ex.structured.objective} ${ex.structured.keyMessages.join(' ')} ${ex.structured.masterHeadline}` : ''].join(' ')))
}

/** Numbers in a field that nobody gave the model: an invented target, price or percentage. */
const invented = (value: string, allowed: Set<string>) => [...new Set((value.match(/\d+(?:[.,]\d+)*%?/g) ?? []).filter((n) => !allowed.has(n.replace(/[,%]/g, ''))))]

export interface Normalised {
  brief: StructuredBrief
  /** One short line per field that had to be fixed, for the trace. */
  notes: string[]
}

/**
 * Turn whatever a model returned into a valid StructuredBrief.
 * Every field is checked; anything missing, wrong or unsafe is filled from the offline brief.
 */
export function normaliseBrief(raw: unknown, fallback: StructuredBrief, facts: RequestFacts): Normalised {
  const notes: string[] = []
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) notes.push('The answer wasn’t a brief at all, so every field comes from the offline strategist')

  const text = (field: keyof StructuredBrief, max: number, prose: boolean, fallbackValue: string) => {
    const v = unquote(str(r[field]))
    if (!v) {
      notes.push(`${field}: missing, filled from the offline brief`)
      return fallbackValue
    }
    if (v.length < MIN_LENGTH[field] || !/[a-z]{2}/i.test(v)) {
      notes.push(`${field}: "${v}" is too thin, filled from the offline brief`)
      return fallbackValue
    }
    if (suspicious(v)) {
      notes.push(`${field}: didn’t read like a brief, replaced`)
      return fallbackValue
    }
    if (v.length > max) {
      notes.push(`${field}: shortened from ${v.length} to ${max} characters or fewer`)
      return prose ? shortenProse(v, max) : shorten(v, max)
    }
    return v
  }

  // Journey.
  let journey = toJourney(r.journey)
  if (!journey) {
    journey = fallback.journey
    notes.push(`journey: ${r.journey === undefined ? 'missing' : `"${str(r.journey)}" isn’t rental or shared`}, used ${journeyLabel[journey]}`)
  } else if (str(r.journey).toLowerCase() !== journey) notes.push(`journey: "${str(r.journey)}" read as ${journey}`)

  const name = text('name', LIMITS.name, false, fallback.name)

  // Development: canonical name for our sites; an unknown site is only kept if the request names it.
  let development = fallback.development
  const devRaw = unquote(str(r.development))
  if (!devRaw) notes.push(`development: missing, used ${fallback.development}`)
  else {
    const m = matchDevelopment(devRaw)
    const mentioned = facts.development?.dev.full
    if (m) {
      const inRequest = m.dev.full === mentioned || m.dev.full === fallback.development
      if (inRequest) {
        development = m.dev.full
        if (devRaw !== m.dev.full) notes.push(`development: "${devRaw}" matched to ${m.dev.full}`)
      } else notes.push(`development: "${devRaw}" isn’t in the request, used ${fallback.development}`)
    } else {
      const firstWord = wordsOf(devRaw).find((w) => w.length > 3 && isPlaceWord(w))
      if (firstWord && locate(facts.input, firstWord) && !suspicious(devRaw)) {
        // "Riverside Quarter" + the town the request gave = "Riverside Quarter, Leeds".
        const other = facts.otherSite
        development = shorten(other && other.toLowerCase().startsWith(devRaw.toLowerCase()) ? other : devRaw, LIMITS.development)
      }
      else notes.push(`development: "${shorten(devRaw, 40)}" isn’t in the request, used ${fallback.development}`)
    }
  }

  // Figures the model may use: the request's, our brand facts', and the offline brief's (which come from the request).
  const allowed = allowedFigures(facts, fallback)
  let objective = text('objective', LIMITS.objective, true, fallback.objective)
  const madeUp = invented(objective, allowed)
  if (madeUp.length) {
    notes.push(`objective: ${madeUp.join(', ')} isn\u2019t in the request, so used a target the request supports`)
    objective = fallback.objective
  } else if (JOURNEY_LEAKS[journey].test(objective)) {
    notes.push(`objective: mixed in the other journey, kept to ${journeyLabel[journey]}`)
    objective = fallback.journey === journey ? fallback.objective : objective
  }
  const audience = text('audience', LIMITS.audience, true, fallback.audience)
  const insight = text('insight', LIMITS.insight, true, fallback.insight)
  const tone = text('tone', LIMITS.tone, true, fallback.tone)

  // Key messages: 3–4, short, unique, on-journey.
  const given = toMessages(r.keyMessages)
  if (!Array.isArray(r.keyMessages) && r.keyMessages !== undefined) notes.push('keyMessages: not a list, split into lines')
  const msgs: string[] = []
  let cut = 0
  let dropped = 0
  let figures = 0
  for (const m of given) {
    if (suspicious(m) || JOURNEY_LEAKS[journey].test(m) || BANNED.test(m)) {
      dropped++
      continue
    }
    if (invented(m, allowed).length) {
      figures++
      continue
    }
    const s = shorten(m, LIMITS.keyMessage)
    if (s !== m) cut++
    if (s.length >= 3 && !msgs.some((x) => sameText(x, s))) msgs.push(s)
  }
  if (cut) notes.push(`keyMessages: ${cut} shortened to ${LIMITS.keyMessage} characters`)
  if (dropped) notes.push(`keyMessages: dropped ${dropped} that broke the brand or ${journeyLabel[journey]} rules`)
  if (figures) notes.push(`keyMessages: dropped ${figures} with figures the request doesn\u2019t give`)
  if (msgs.length > LIMITS.maxMessages) {
    notes.push(`keyMessages: kept the first ${LIMITS.maxMessages} of ${msgs.length}`)
    msgs.length = LIMITS.maxMessages
  }
  if (msgs.length < LIMITS.minMessages) {
    const pad = [...(fallback.journey === journey ? fallback.keyMessages : []), ...journeyPresets[journey].keyMessages]
    const before = msgs.length
    for (const m of pad) if (msgs.length < LIMITS.minMessages && !msgs.some((x) => sameText(x, m))) msgs.push(m)
    notes.push(`keyMessages: ${before ? `only ${before} given` : 'missing'}, topped up to ${msgs.length}`)
  }

  // Master headline.
  let masterHeadline = text('masterHeadline', LIMITS.headline, false, fallback.masterHeadline)
  if (BANNED.test(masterHeadline) || JOURNEY_LEAKS[journey].test(masterHeadline) || invented(masterHeadline, allowed).length) {
    notes.push(`masterHeadline: "${masterHeadline}" breaks the brand or ${journeyLabel[journey]} rules, or uses a figure the request doesn\u2019t give; replaced`)
    masterHeadline = fallback.journey === journey ? fallback.masterHeadline : journey === 'rental' ? 'Your new home is ready' : 'The step between renting and buying'
  }

  // Channels: a non-empty subset, honouring what the request asked for.
  let channels = toChannels(r.channels)
  const asked = facts.channels
  const fromRequest = asked.usedDefault ? journeyPresets[journey].defaultChannels : asked.channels
  if (!channels.length) {
    channels = BRIEF_CHANNELS.filter((c) => fromRequest.includes(c))
    // An empty list is the expected answer when the request names no channels; the warning covers it.
    const expected = asked.usedDefault && Array.isArray(r.channels) && !r.channels.length
    if (!expected) notes.push(`channels: ${Array.isArray(r.channels) && r.channels.length ? 'none recognised' : 'missing'}, used ${channelList(channels)}`)
  } else if (Array.isArray(r.channels) && channels.length < r.channels.length) {
    notes.push(`channels: ignored ${r.channels.length - channels.length} we don’t produce`)
  }
  // When the request names its channels, those win: the model may drop one or add one nobody asked for.
  if (asked.named.length && channels.join() !== asked.named.join()) {
    notes.push(`channels: the request names ${channelList(asked.named)}${asked.only ? ' only' : ''}, so used those instead of ${channelList(channels)}`)
    channels = asked.named
  }
  const unwanted = channels.filter((c) => asked.excluded.includes(c))
  if (unwanted.length && unwanted.length < channels.length) {
    channels = channels.filter((c) => !asked.excluded.includes(c))
    notes.push(`channels: removed ${channelList(unwanted)}, which the request ruled out`)
  }

  let priority = toPriority(r.priority)
  if (!priority) {
    priority = fallback.priority
    notes.push(`priority: ${r.priority === undefined ? 'missing' : `"${str(r.priority)}" isn’t High, Medium or Low`}, used ${priority}`)
  } else if (str(r.priority).toLowerCase() !== priority.toLowerCase()) notes.push(`priority: "${str(r.priority)}" read as ${priority}`)

  return { brief: { name, journey, development, objective, audience, insight, keyMessages: msgs, masterHeadline, tone, channels, priority }, notes }
}

/* ------------------------------------------------------------------ */
/* Journey Router helpers                                              */
/* ------------------------------------------------------------------ */

export interface RouteDecision {
  journey: Journey
  confidence: number
  rationale: string
  signals: string[]
}

/** The rule-based router: the request's own language, checked against the brief. */
export function routeByRules(input: string, brief: StructuredBrief): RouteDecision {
  const facts = detectJourney(stripInjection(input).clean)
  const withBrief = detectJourney(`${input}\n${brief.objective} ${brief.audience} ${brief.keyMessages.join(' ')} ${brief.masterHeadline}`, brief.journey)
  const d = facts.basis === 'signals' ? facts : withBrief
  // Follow the brief unless the request clearly says otherwise.
  const strong = d.basis === 'signals' && !d.mixed && d.scores[d.journey] >= 3 && d.scores[d.journey === 'rental' ? 'shared' : 'rental'] === 0
  const journey = strong ? d.journey : brief.journey
  const agrees = d.basis === 'signals' && d.journey === journey
  const signals = agrees ? d.signals : withBrief.journey === journey ? withBrief.signals : []
  const requestSilent = facts.basis === 'default'
  const confidence = d.mixed ? Math.min(d.confidence, 0.66) : requestSilent ? 0.72 : agrees ? Math.max(d.confidence, 0.8) : 0.72
  const label = journeyLabel[journey]
  const rationale = d.mixed
    ? `Mentions both journeys; the main ask is ${label}, so it routes there. The other journey needs its own brief.`
    : requestSilent
      ? `The request doesn\u2019t say rent or Shared Ownership, so it follows the brief: ${label}. Worth a quick check.`
      : agrees
      ? `Talks about ${signals.slice(0, 2).join(' and ') || 'the proposition'}, which is the ${label} journey.`
      : `No clear journey language in the request, so it follows the brief: ${label}.`
  return { journey, confidence: Math.round(confidence * 100) / 100, rationale, signals: signals.length ? signals : [journey === 'rental' ? 'homes to rent' : 'own a share'] }
}

/** Check a model's routing answer field by field. */
export function normaliseRouting(raw: unknown, rules: RouteDecision): { decision: RouteDecision; notes: string[] } {
  const notes: string[] = []
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  let journey = toJourney(r.journey)
  if (!journey) {
    journey = rules.journey
    notes.push(`journey: missing or unclear, used ${journeyLabel[journey]}`)
  }
  let confidence = typeof r.confidence === 'number' ? r.confidence : Number.parseFloat(str(r.confidence))
  if (!Number.isFinite(confidence)) {
    confidence = rules.confidence
    notes.push('confidence: missing, used the rule-based score')
  } else if (confidence > 1 && confidence <= 100) confidence /= 100
  confidence = Math.min(1, Math.max(0, confidence))
  let rationale = unquote(str(r.rationale))
  if (!rationale || suspicious(rationale)) {
    rationale = rules.rationale
    notes.push('rationale: missing, used the rule-based reason')
  } else rationale = shortenProse(rationale, 180)
  const sig = toMessages(r.signals)
    .filter((s) => !suspicious(s))
    .map((s) => shorten(s, 40))
    .filter((s, i, a) => a.findIndex((x) => sameText(x, s)) === i)
    .slice(0, 3)
  if (!sig.length) notes.push('signals: missing, used the rule-based ones')
  return { decision: { journey, confidence: Math.round(confidence * 100) / 100, rationale, signals: sig.length ? sig : rules.signals }, notes }
}

/** Wrap a request so the model sees it as data, and can't close the wrapper early. */
export const asData = (input: string) => `<request>\n${input.replace(/<\/?request>/gi, '[request]')}\n</request>`

export const developmentList = () => DEVELOPMENTS.map((d) => d.full).join('; ')
