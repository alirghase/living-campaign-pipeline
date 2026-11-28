export type Journey = 'rental' | 'shared'
export type JourneyFilter = 'all' | Journey

export type Channel = 'facebook' | 'instagram' | 'linkedin' | 'google' | 'email'

export type FormatId =
  | 'ig-post'
  | 'ig-story'
  | 'fb-banner'
  | 'li-post'
  | 'gd-leaderboard'
  | 'gd-mpu'
  | 'email-header'

export type Priority = 'High' | 'Medium' | 'Low'

export type BriefStatus = 'Draft' | 'Routed' | 'In Production' | 'In Review' | 'Approved' | 'Live'

export type AssetStage = 'creation' | 'qa' | 'approval' | 'approved' | 'published'

export type CheckStatus = 'pass' | 'warn' | 'fail'
export type QaState = 'not-run' | CheckStatus

export type ReviewType = 'brand' | 'business' | 'risk'
export type ReviewStatus = 'pending' | 'in-review' | 'approved' | 'changes' | 'rejected'

export type Tool = 'Firefly' | 'Figma AI' | 'Copilot' | 'Gemini'

export type DeliveryStatus = 'Scheduled' | 'Live' | 'Paused'

export type Role =
  | 'Campaign Lead'
  | 'Brand Manager'
  | 'Business Reviewer'
  | 'Risk Officer'
  | 'Content Designer'
  | 'Creative Lead'
  | 'Journey Owner (Rental)'
  | 'Journey Owner (Shared Ownership)'

export interface TeamMember {
  id: string
  name: string
  initials: string
  role: Role
  color: string
}

export interface Format {
  id: FormatId
  label: string
  short: string
  channel: Channel
  width: number
  height: number
  maxHeadline: number
}

export interface Brief {
  id: string
  name: string
  journey: Journey
  development: string
  objective: string
  audience: string
  journeyContext: string
  keyMessages: string[]
  tone: string
  masterHeadline: string
  formats: FormatId[]
  constraints: string[]
  channels: Channel[]
  priority: Priority
  status: BriefStatus
  ownerId: string
  createdAt: number
  routedAt?: number
  deadline: number
  slaHours: number
  reusedFrom?: string
  /** Id of the agent run that wrote this brief. */
  runId?: string
}

export interface CheckResult {
  id: string
  label: string
  status: CheckStatus
  detail: string
}

export interface Review {
  status: ReviewStatus
  reviewerId: string
  startedAt?: number
  at?: number
  comment?: string
}

export interface AuditEntry {
  at: number
  actorId: string
  action: string
}

export interface Asset {
  id: string
  briefId: string
  journey: Journey
  format: FormatId
  channel: Channel
  headlines: string[]
  body: string
  cta: string
  variant: number
  version: number
  tool: Tool
  stage: AssetStage
  qaState: QaState
  qa: CheckResult[] | null
  /** Seeded QA outcome the next scan reports, cleared by a fix. */
  qaOutcome: CheckStatus
  firstPassQa: boolean
  revisions: number
  approvalRounds: number
  createdAt: number
  qaAt?: number
  submittedAt?: number
  submittedBy?: string
  slaDue?: number
  reviews: Record<ReviewType, Review>
  approvedAt?: number
  approvedBy?: string
  publishedAt?: number
  deliveryStatus?: DeliveryStatus
  reused: boolean
  audit: AuditEntry[]
  /** Generated key visual (data URL). Falls back to the brand illustration. */
  image?: string
  imagePrompt?: string
  /** Id of the agent run that produced this asset. */
  runId?: string
  /** How the agent team made this asset, for reviewers downstream. Only on agent-made assets. */
  provenance?: AgentProvenance
}

/** Where an agent-made key visual came from. */
export type VisualSource = 'gemini' | 'pollinations' | 'upload' | 'illustration'

export interface AgentStepRecord {
  agent: string
  name: string
  summary?: string
  startedAt?: number
  endedAt?: number
}

export interface AgentFix {
  at: number
  /** Who did the repair: the agents themselves, or a person giving direction. */
  by: 'agents' | 'person'
  /** QA sent it back, an agent repaired it, or a person gave direction. */
  kind: 'sent-back' | 'repaired' | 'direction'
  text: string
  detail?: string[]
}

export interface AgentProvenance {
  runId: string
  mode: 'live' | 'demo'
  models: { text: string; image: string }
  visualSource: VisualSource
  /** Why Gemini could not make the photo, if it couldn't. */
  imageBlocked?: string
  /** The QA agent's comment on this asset. */
  qaNotes?: string
  /** The QA agent's checks as they stood at hand-off (the asset's own checks are cleared if it goes back for changes). */
  qa?: CheckResult[]
  /** The Art Director's creative concept. */
  concept?: string
  /** Which of the copywriter's options the person picked (0 = the agent's recommendation). */
  pickedOption: number
  /** Times the QA agent sent this asset back and it was repaired. */
  selfRepairs: number
  /** Times a person directed a change before hand-off. */
  humanEdits: number
  fixes: AgentFix[]
  steps: AgentStepRecord[]
  startedAt: number
  readyAt: number
  handedOffAt: number
}

/** One agent run that was handed to people, kept for Measurement. */
export interface AgentRunSummary {
  runId: string
  briefId: string
  name: string
  journey: Journey
  mode: 'live' | 'demo'
  startedAt: number
  /** When the agents finished and the work was ready for people. */
  readyAt: number
  handedOffAt: number
  assets: number
  checksPassed: number
  checksTotal: number
  /** Assets that cleared QA without the agents having to repair them. */
  firstPass: number
  /** QA send-backs the agents repaired themselves. */
  fixes: number
  calls: number
  tokens: number
  images: number
  visualSource: VisualSource
}
