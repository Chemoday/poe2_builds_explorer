import type { BuildCategory, DetailLevel, Locale, ProfileKey, SortMode } from '../types/atlas'

export interface Messages {
  kicker: string
  title: string
  subtitle: string
  importBtn: string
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
  footerDb: string
  footerImg: string
}

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    kicker: 'PoE2 1.0.0–1.0.1 · Conquerors of Wraeclast · Unified Build Atlas',
    title: 'PoE2 Build Atlas',
    subtitle:
      'Hover any highlighted item, gem, support, keystone, or mechanic (click to pin). Use ←/→ or ↑/↓ to browse cards.',
    importBtn: '+ Import JSON',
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
    footerDb: 'Entity & icon data generated from local poe2.sqlite (1.0.0) + patch overrides (1.0.0–1.0.1).',
    footerImg: 'Icons via cdn.poe2db.tw with offline SVG fallback.',
  },
  ru: {
    kicker: 'PoE2 1.0.0–1.0.1 · Conquerors of Wraeclast · Единый атлас билдов',
    title: 'PoE2 Build Atlas',
    subtitle:
      'Наводи на любую подсвеченную вещь, гем, саппорт, Keystone или механику (клик закрепляет карточку). Переключение: ←/→ или ↑/↓.',
    importBtn: '+ Импорт JSON',
    all: 'Все',
    favorites: 'Избранное',
    classAll: 'Класс: Все',
    ascAll: 'Asc: Любая',
    roundAll: 'Раунд: Все',
    packAll: 'Пак: Все',
    detailAll: 'Полнота: Все',
    detailFull: 'Полный гайд',
    detailPartial: 'Частичный',
    detailBrief: 'Краткий',
    detailIncomplete: 'На доработку',
    detailTrap: 'Предупреждение',
    sortLabel: 'Сорт',
    sortModes: {
      default: 'Сорт: По умолчанию',
      total: '★ Средний балл',
      clear: 'Клир / маппинг ↓',
      boss: 'Боссинг ↓',
      surv: 'Выживаемость ↓',
      dmg: 'Урон / синергия ↓',
      budget: 'Бюджет / дешевле ↓',
      novelty: 'Новизна ↓',
    },
    searchPlaceholder: 'Поиск: Ice Nova, Shattered Moon, Liminal Coil, Deadeye…',
    viewFocus: 'Фокус',
    viewGrid: 'Сетка',
    statsBuilds: 'Билдов',
    statsFull: 'Полных',
    statsIncomplete: 'Partial',
    statsTraps: 'Предупреждения',
    statsTooltips: 'Тултипов',
    statsFavs: '★ Избр.',
    categories: {
      popular: 'League Meta',
      elemental: 'Elemental',
      chaos: 'Chaos / Curse',
      physical: 'Physical',
      bow: 'Bow',
      spear: 'Spear',
      trigger: 'Trigger',
      staff: 'Staff / Minion',
      tech: 'Tech / Флаконы',
      trap: 'Предупреждения',
    },
    profileLabels: {
      dmg: 'Урон',
      surv: 'Защита',
      clear: 'Клир',
      boss: 'Боссинг',
      budget: 'Бюджет',
      novelty: 'Новизна',
    },
    flowTitle: 'Как работает связка',
    mechanicsTitle: 'Механики и синергии',
    caveatsTitle: 'Что проверить / подводные камни',
    ratingsTitle: 'Качественная оценка (без выдуманного DPS)',
    pricesTitle: 'Ориентиры цен (уники / lineage)',
    priceNoFeed: 'нет фида',
    priceFloorNote: 'пол / случ. ролл',
    entitiesTitle: 'Сущности карточки',
    linksTitle: 'Ссылки / PoB',
    guideTabs: {
      overview: 'Обзор',
      skills: 'Скиллы и линки',
      gear: 'Экипировка и Anoint',
      tree: 'Дерево (BFS)',
      prog: 'Прогрессия',
      dont: 'Не брать!',
    },
    coreGems: 'Основа:',
    altGems: 'Альт.:',
    altLabel: 'Альт.:',
    emptyFilter: 'По текущим фильтрам ничего не найдено.',
    loading: 'Загрузка данных PoE2 Build Atlas…',
    loadErrorTitle: 'Не удалось загрузить данные атласа',
    loadErrorHint:
      'Multi-file сборка требует HTTP (не открывайте через file://). Запустите "npm run dev" или "npm run serve" в my_tools/build_atlas/.',
    incompleteBanner: 'Краткая карточка — помечена для будущего дополнения агентом.',
    missingSectionsLabel: 'Нет разделов гайда:',
    verifiedInGameYes: 'Проверено в игре',
    verifiedInGameNo: 'Теория / PoB',
    importTitle: 'Импорт BuildPack JSON',
    importHint:
      'Загрузите файл BuildPack v1 (или одну карточку BuildCard). Импорт сохраняется в localStorage и сам вычисляет detailLevel.',
    importFileLabel: 'Выбрать .json файл',
    importPastePlaceholder: 'Вставьте JSON BuildPack v1 или BuildCard…',
    importApply: 'Импортировать',
    importCancel: 'Закрыть',
    importError: 'Некорректный JSON:',
    importSuccess: 'Успешно импортировано:',
    importedPacksTitle: 'Импортированные паки (localStorage)',
    removePack: 'Удалить',
    exportPack: 'Экспорт JSON',
    resetFilters: 'Сбросить фильтры',
    footerDb: 'Данные сущностей и иконок из локальной БД poe2.sqlite (1.0.0) + оверрайды (1.0.0–1.0.1).',
    footerImg: 'Изображения: cdn.poe2db.tw с оффлайн SVG-fallback.',
  },
}

export function detailBadgeLabel(level: DetailLevel, missingCount: number, m: Messages): string {
  if (level === 'full') return m.detailFull
  if (level === 'partial') return `${m.detailPartial} ${5 - missingCount}/5`
  if (level === 'trap') return m.detailTrap
  return m.detailBrief
}
