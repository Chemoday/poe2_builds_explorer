import type { BuildCategory, DetailLevel, ImproveReason, ProfileKey, SortMode } from '../types/atlas'

export interface Messages {
  kicker: string
  title: string
  subtitle: string
  subtitleMobile: string
  importBtn: string
  shareBtn: string
  shareBtnTitle: string
  shareCopied: string
  shareFailed: string
  all: string
  favorites: string
  classAll: string
  ascAll: string
  roundAll: string
  packAll: string
  packSearchPlaceholder: string
  packGroupClasses: string
  packGroupTopics: string
  packEmpty: string
  packClearTitle: string
  detailAll: string
  detailFull: string
  detailPartial: string
  detailBrief: string
  detailIncomplete: string
  sortLabel: string
  sortModes: Record<SortMode, string>
  searchPlaceholder: string
  viewFocus: string
  viewGrid: string
  filtersBtn: string
  filtersCloseBtn: string
  backToListBtn: string
  buildListHeading: string
  statsBuilds: string
  statsFull: string
  statsIncomplete: string
  statsTooltips: string
  statsFavs: string
  categories: Record<BuildCategory, string>
  matchAll: string
  matchAny: string
  matchModeTitle: string
  profileLabels: Record<ProfileKey, string>
  profileShortLabels: Record<ProfileKey, string>
  profileHints: Record<ProfileKey, { title: string; summary: string; scale: string[] }>
  scalingLabel: string
  scalingNotCalculable: string
  scalingNoteLabel: string
  scalingHint: { title: string; summary: string; scale: string[] }
  scalingBasisLabels: Record<'est' | 'pob2' | 'live', string>
  flowTitle: string
  mechanicsTitle: string
  caveatsTitle: string
  ratingsTitle: string
  ratingsHeaderTitle: string
  pricesTitle: string
  priceNoFeed: string
  priceFloorNote: string
  entitiesTitle: string
  linksTitle: string
  pobLinksLabel: string
  proximatePobLabel: string
  liveBuildsLabel: string
  guideLinksLabel: string
  pobTreeSectionTitle: string
  pobTreeMissing: string
  pobLocalCodeLabel: string
  downloadBuildBtn: string
  downloadBuildTitle: string
  guideTabs: Record<'overview' | 'skills' | 'gear' | 'tree' | 'prog' | 'dont', string>
  coreGems: string
  altGems: string
  altLabel: string
  emptyFilter: string
  loading: string
  loadErrorTitle: string
  loadErrorHint: string
  incompleteBanner: string
  missingSectionsLabel: string
  verifiedInGameYes: string
  verifiedInGameNo: string
  importTitle: string
  importHint: string
  importFileLabel: string
  importPastePlaceholder: string
  importApply: string
  importCancel: string
  importError: string
  importSuccess: string
  importedPacksTitle: string
  removePack: string
  exportPack: string
  resetFilters: string
  commentsTitle: string
  commentsShow: string
  commentsHide: string
  commentsUnconfigured: string
  commentsSignInHint: string
  commentsSignInGoogle: string
  commentsSigningIn: string
  commentsSignOut: string
  commentsSignedInAnon: string
  commentsNicknameLabel: string
  commentsNicknamePlaceholder: string
  commentTagLabel: string
  commentTags: Record<'note' | 'works' | 'outdated' | 'broken', string>
  commentPlaceholder: string
  commentsPost: string
  commentsPosting: string
  commentsLoading: string
  commentsEmpty: string
  commentsDelete: string
  commentEmpty: string
  commentTooLong: string
  voteLike: string
  voteDislike: string
  voteBroken: string
  voteSignInHint: string
  guideRequestBtn: string
  guideRequestedBtn: string
  guideRequestSignInHint: string
  guideRequestCancelHint: string
  improveBtn: string
  improveMenuTitle: string
  improveSignInHint: string
  improveWithdrawBtn: string
  improveRevLabel: string
  improveRulesPendingErr: string
  improveReasons: Record<ImproveReason, string>
  footerDb: string
  footerImg: string
  footerRepoLabel: string
  footerRepoUrl: string
}

export const MESSAGES: Messages = {
  kicker: 'PoE2 1.0.0–1.0.1 · Conquerors of Wraeclast · Unified Build Atlas',
  title: 'PoE2 Build Atlas',
  subtitle:
    'Hover any highlighted item, gem, support, keystone, or mechanic (click to pin). Use ←/→ or ↑/↓ to browse cards.',
  subtitleMobile: 'Tap any highlighted item, gem, support, keystone, or mechanic to inspect.',
  importBtn: '+ Import JSON',
  shareBtn: 'Share',
  shareBtnTitle: 'Copy direct link to this build',
  shareCopied: 'Copied',
  shareFailed: 'Copy failed',
  all: 'All',
  favorites: 'Favorites',
  classAll: 'Class: All',
  ascAll: 'Asc: Any',
  roundAll: 'Round: All',
  packAll: 'Pack: All',
  packSearchPlaceholder: 'Search packs…',
  packGroupClasses: 'Classes',
  packGroupTopics: 'Topics',
  packEmpty: 'No packs match.',
  packClearTitle: 'Clear pack filter',
  detailAll: 'Detail: All',
  detailFull: 'Full guide',
  detailPartial: 'Partial',
  detailBrief: 'Brief',
  detailIncomplete: 'Needs enrichment',
  sortLabel: 'Sort',
  sortModes: {
    default: 'Sort: Default',
    total: '★ Average score',
    clear: 'Clear / Mapping ↓',
    boss: 'Bossing ↓',
    surv: 'Survivability ↓',
    dmg: 'Damage / Synergy ↓',
    budget: 'Budget / Cheaper ↓',
    novelty: 'Novelty ↓',
    scaling: 'Scaling ↓',
    liked: 'Most liked ↓',
    commented: 'Most commented ↓',
    broken: 'Most reported broken ↓',
    fullRequested: 'Full requested ↓',
    improveRequested: 'Improve requested ↓',
  },
  searchPlaceholder: 'Search: Ice Nova, Shattered Moon, Liminal Coil, Deadeye…',
  viewFocus: 'Focus',
  viewGrid: 'Grid',
  filtersBtn: 'Filters',
  filtersCloseBtn: 'Done',
  backToListBtn: 'Back to list',
  buildListHeading: 'Build list',
  statsBuilds: 'Builds',
  statsFull: 'Full',
  statsIncomplete: 'Partial',
  statsTooltips: 'Tooltips',
  statsFavs: '★ Fav',
  categories: {
    popular: 'League Meta',
    elemental: 'Elemental',
    chaos: 'Chaos / Curse',
    physical: 'Physical',
    bow: 'Bow',
    spear: 'Spear',
    trigger: 'Trigger',
    staff: 'Staff / Minion',
    tech: 'Tech / Flasks',
  },
  matchAll: 'ALL',
  matchAny: 'ANY',
  matchModeTitle: 'Multi-category match mode (ALL = intersection, ANY = union)',
  profileLabels: {
    dmg: 'Damage',
    surv: 'Defense',
    clear: 'Clear',
    boss: 'Bossing',
    budget: 'Budget',
    novelty: 'Novelty',
  },
  profileShortLabels: {
    dmg: 'DMG',
    surv: 'DEF',
    clear: 'CLR',
    boss: 'BOS',
    budget: 'BDG',
    novelty: 'NOV',
  },
  profileHints: {
    dmg: {
      title: 'Damage / Synergy (1–5)',
      summary: 'Evaluates the starter core only. Text-only brief cards cap at 4; PoB2 or live proof unlocks 5.',
      scale: [
        '5 — Proven top scaling (PoB2 / live)',
        '4 — 2+ clean more multipliers',
        '3 — Working baseline + 1 synergy',
        '2 — Weak scaling, nerfed, or low base',
        '1 — Utility / tank-only concept',
      ],
    },
    surv: {
      title: 'Defense / Survivability (1–5)',
      summary: 'PoE2-aware: Chaos deals 2× to ES; Bleed/Poison bypass ES.',
      scale: [
        '5 — ≥30k EHP + Chaos ≥60% (or CI) + Bleed/Poison answer',
        '4 — 20–30k EHP, CI+ES, or 2 strong layers',
        '3 — 12–20k EHP or capped res + 1 layer + flasks',
        '2 — <12k EHP or clear hole (Chaos/Bleed/self-dmg)',
        '1 — Glass cannon without mitigation',
      ],
    },
    clear: {
      title: 'Clear / Mapping (1–5)',
      summary: 'Speed and smoothness across packs. Caps at 4 without live proof.',
      scale: [
        '5 — Screen-wide 1-click + high mobility (live proven)',
        '4 — Fast AoE / chain / explode, minimal setup',
        '3 — Average 2-button or short delay',
        '2 — Slow/narrow melee or heavy ramp',
        '1 — Pure bosser',
      ],
    },
    boss: {
      title: 'Bossing / Single-Target (1–5)',
      summary: 'Sustained single-target without corpses or pack density. Caps at 4 without PoB2/live proof.',
      scale: [
        '5 — Proven overlap / high ST w/o on-kill',
        '4 — Strong ST with reliable uptime',
        '3 — Solid, but positional / ramp / mana-gated',
        '2 — Drops off without on-kill or corpses',
        '1 — Pack-only clear',
      ],
    },
    budget: {
      title: 'Budget (higher = cheaper, 1–5)',
      summary: 'Measures the working starter core without chase luxuries (>~20 div upgrades excluded).',
      scale: [
        '5 — ≤1 div incl. confirmed starter rares',
        '4 — 1–5 div, or cheap uniques + ordinary rares',
        '3 — 5–10 div, or high ES + Spirit + +levels rares',
        '2 — 10–20 div mandatory core',
        '1 — >20 div mandatory core (Over budget)',
      ],
    },
    novelty: {
      title: 'Novelty / Rarity (1–5)',
      summary: 'Based on live combo rarity on the ladder (single-item checks cap at 4).',
      scale: [
        '5 — True Sleeper (0 live combo w/ control check)',
        '4 — Rare live combo or fresh 1.0.0–1.0.1 tech',
        '3 — Rare on ladder (<1%) or skill twist',
        '2 — Popular off-top (1–5% of ascendancy)',
        '1 — League Meta (≥5% of ascendancy / top archetype)',
      ],
    },
  },
  scalingLabel: 'Scaling',
  scalingNotCalculable: 'Cannot be calculated',
  scalingNoteLabel: 'What limits growth',
  scalingHint: {
    title: 'Scaling (optional, 1–5)',
    summary:
      'Optional upgrade potential (+20 div on top of starter at the same character level). Excluded from the star average.',
    scale: [
      '1–5 score: set only with a real comparison (2 PoB2 runs or 2 similar live builds)',
      'Bands (sqrt of DPS ratio × EHP ratio): 1 <1.15× · 2 1.15–1.3× · 3 1.3–1.6× · 4 1.6–2.2× · 5 ≥2.2×',
      'What limits growth: plain-English note without a number when no comparison was run',
      'Cannot be calculated: PoB2 cannot model the core mechanic reliably',
    ],
  },
  scalingBasisLabels: {
    est: 'est',
    pob2: 'PoB2',
    live: 'live',
  },
  flowTitle: 'Core Loop',
  mechanicsTitle: 'Mechanics & Synergies',
  caveatsTitle: 'Caveats / Verify In-Game',
  ratingsTitle: 'Qualitative Rating (no fake DPS)',
  ratingsHeaderTitle: 'Qualitative Rating',
  pricesTitle: 'Key Unique / Lineage Prices',
  priceNoFeed: 'no feed',
  priceFloorNote: 'floor / random roll',
  entitiesTitle: 'Referenced Entities',
  linksTitle: 'Reference Links / PoB',
  pobLinksLabel: 'PoB',
  proximatePobLabel: 'Proximate PoB',
  liveBuildsLabel: 'Live builds',
  guideLinksLabel: 'Guides',
  pobTreeSectionTitle: 'PoB2 & Full Tree',
  pobTreeMissing: 'No poe.ninja PoB link attached yet.',
  pobLocalCodeLabel: 'Local PoB2 code:',
  downloadBuildBtn: 'Download .build',
  downloadBuildTitle: 'Download PoE2 in-game Build Planner (.build) file',
  guideTabs: {
    overview: 'Overview',
    skills: 'Skills & Links',
    gear: 'Gear & Anoints',
    tree: 'Tree (BFS)',
    prog: 'Progression',
    dont: 'Avoid!',
  },
  coreGems: 'Core:',
  altGems: 'Alt:',
  altLabel: 'Alt:',
  emptyFilter: 'No cards match current filters.',
  loading: 'Loading PoE2 Build Atlas data…',
  loadErrorTitle: 'Failed to load atlas data',
  loadErrorHint:
    'Multi-file builds require HTTP (do not open via file://). Run "npm run dev" or "npm run serve" in my_tools/build_atlas/.',
  incompleteBanner: 'Brief card — ready for future agent enrichment.',
  missingSectionsLabel: 'Missing guide sections:',
  verifiedInGameYes: 'In-game verified',
  verifiedInGameNo: 'Theory / PoB only',
  importTitle: 'Import BuildPack JSON',
  importHint:
    'Load a BuildPack v1 JSON file (or a single BuildCard JSON). Imported packs persist in localStorage and auto-compute detailLevel.',
  importFileLabel: 'Choose .json file',
  importPastePlaceholder: 'Paste BuildPack v1 or single BuildCard JSON here…',
  importApply: 'Import Pack',
  importCancel: 'Close',
  importError: 'Invalid JSON pack:',
  importSuccess: 'Imported successfully:',
  importedPacksTitle: 'Imported Packs (localStorage)',
  removePack: 'Remove',
  exportPack: 'Export JSON',
  resetFilters: 'Reset filters',
  commentsTitle: 'Comments & In-Game Feedback',
  commentsShow: 'Show',
  commentsHide: 'Hide',
  commentsUnconfigured: 'Comments are not configured yet (set VITE_FIREBASE_* variables to enable Google Sign-In + Firestore).',
  commentsSignInHint: 'Sign in with Google for spam protection. Your Google name, email, and avatar are never shown or stored.',
  commentsSignInGoogle: 'Sign in with Google',
  commentsSigningIn: 'Signing in…',
  commentsSignOut: 'Sign out',
  commentsSignedInAnon: 'Verified privately · posting as',
  commentsNicknameLabel: 'Public nickname (optional):',
  commentsNicknamePlaceholder: 'Leave empty for anonymous alias',
  commentTagLabel: 'Comment tag',
  commentTags: {
    note: 'Note',
    works: 'Works in-game',
    outdated: 'Outdated',
    broken: 'Broken',
  },
  commentPlaceholder: 'Share test results, patch caveats, or questions… (optional when selecting a status tag)',
  commentsPost: 'Post',
  commentsPosting: 'Posting…',
  commentsLoading: 'Loading comments…',
  commentsEmpty: 'No comments yet — be the first to report in-game results.',
  commentsDelete: 'Delete',
  commentEmpty: 'Write a comment or pick a status tag (Works / Outdated / Broken).',
  commentTooLong: 'Comment must be 1000 characters or fewer.',
  voteLike: 'Like',
  voteDislike: 'Dislike',
  voteBroken: 'Not working',
  voteSignInHint: 'Sign in with Google to vote (private, never shown)',
  guideRequestBtn: 'Request full guide',
  guideRequestedBtn: 'Requested',
  guideRequestSignInHint: 'Sign in with Google to request a full guide (private, never shown)',
  guideRequestCancelHint: 'Click to withdraw your request',
  improveBtn: 'Improve',
  improveMenuTitle: 'What should we improve?',
  improveSignInHint: 'Sign in with Google to flag a card for improvement (private, never shown)',
  improveWithdrawBtn: 'Withdraw request',
  improveRevLabel: 'Rev',
  improveRulesPendingErr: 'Improve requests are not available yet. Please try again later.',
  improveReasons: {
    weak_damage: 'Weak damage',
    low_defense: 'Defense is low',
    slow_clear: 'Clear is low',
    weak_bossing: 'Weak bossing',
    bad_sustain: 'Sustain / mana issues',
    clunky_rotation: 'Clunky / hard to play',
    too_expensive: 'Too expensive',
    has_mistake: 'Has a mistake',
    unclear: 'Unclear how to build',
    new_twist: 'Wants a new twist',
  },
  footerDb: 'Entity & icon data generated from local poe2.sqlite (1.0.0) + patch overrides (1.0.0–1.0.1).',
  footerImg: 'Icons via cdn.poe2db.tw with offline SVG fallback.',
  footerRepoLabel: 'GitHub',
  footerRepoUrl: 'https://github.com/Chemoday/poe2_builds_explorer',
}

export function detailBadgeLabel(level: DetailLevel, missingCount: number, m: Messages): string {
  if (level === 'full') return m.detailFull
  if (level === 'partial') return `${m.detailPartial} ${5 - missingCount}/5`
  return m.detailBrief
}
