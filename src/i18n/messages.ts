import type { BuildCategory, DetailLevel, ProfileKey, SortMode } from '../types/atlas'

export interface Messages {
  kicker: string
  title: string
  subtitle: string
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
  detailAll: string
  detailFull: string
  detailPartial: string
  detailBrief: string
  detailIncomplete: string
  detailTrap: string
  sortLabel: string
  sortModes: Record<SortMode, string>
  searchPlaceholder: string
  viewFocus: string
  viewGrid: string
  statsBuilds: string
  statsFull: string
  statsIncomplete: string
  statsTraps: string
  statsTooltips: string
  statsFavs: string
  categories: Record<BuildCategory, string>
  matchAll: string
  matchAny: string
  matchModeTitle: string
  profileLabels: Record<ProfileKey, string>
  flowTitle: string
  mechanicsTitle: string
  caveatsTitle: string
  ratingsTitle: string
  pricesTitle: string
  priceNoFeed: string
  priceFloorNote: string
  entitiesTitle: string
  linksTitle: string
  pobLinksLabel: string
  liveBuildsLabel: string
  guideLinksLabel: string
  pobTreeSectionTitle: string
  pobTreeMissing: string
  pobLocalCodeLabel: string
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
  commentsTitleTrap: string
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
  footerDb: string
  footerImg: string
}

export const MESSAGES: Messages = {
  kicker: 'PoE2 1.0.0–1.0.1 · Conquerors of Wraeclast · Unified Build Atlas',
  title: 'PoE2 Build Atlas',
  subtitle:
    'Hover any highlighted item, gem, support, keystone, or mechanic (click to pin). Use ←/→ or ↑/↓ to browse cards.',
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
  detailAll: 'Detail: All',
  detailFull: 'Full guide',
  detailPartial: 'Partial',
  detailBrief: 'Brief',
  detailIncomplete: 'Needs enrichment',
  detailTrap: 'Warning',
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
    liked: 'Most liked ↓',
    commented: 'Most commented ↓',
    broken: 'Most reported broken ↓',
  },
  searchPlaceholder: 'Search: Ice Nova, Shattered Moon, Liminal Coil, Deadeye…',
  viewFocus: 'Focus',
  viewGrid: 'Grid',
  statsBuilds: 'Builds',
  statsFull: 'Full',
  statsIncomplete: 'Partial',
  statsTraps: 'Warnings',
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
    trap: 'Warnings',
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
  flowTitle: 'Core Loop',
  mechanicsTitle: 'Mechanics & Synergies',
  caveatsTitle: 'Caveats / Verify In-Game',
  ratingsTitle: 'Qualitative Rating (no fake DPS)',
  pricesTitle: 'Key Unique / Lineage Prices',
  priceNoFeed: 'no feed',
  priceFloorNote: 'floor / random roll',
  entitiesTitle: 'Referenced Entities',
  linksTitle: 'Reference Links / PoB',
  pobLinksLabel: 'PoB',
  liveBuildsLabel: 'Live builds',
  guideLinksLabel: 'Guides',
  pobTreeSectionTitle: 'PoB2 & Full Tree',
  pobTreeMissing: 'No poe.ninja PoB link attached yet.',
  pobLocalCodeLabel: 'Local PoB2 code:',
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
  commentsTitleTrap: 'Comments & Warning Verification',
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
  footerDb: 'Entity & icon data generated from local poe2.sqlite (1.0.0) + patch overrides (1.0.0–1.0.1).',
  footerImg: 'Icons via cdn.poe2db.tw with offline SVG fallback.',
}

export function detailBadgeLabel(level: DetailLevel, missingCount: number, m: Messages): string {
  if (level === 'full') return m.detailFull
  if (level === 'partial') return `${m.detailPartial} ${5 - missingCount}/5`
  if (level === 'trap') return m.detailTrap
  return m.detailBrief
}
