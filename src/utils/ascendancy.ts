const ASC_SHORT: Record<string, string> = {
  'Disciple of Varashta': 'Varashta',
  'Gemling Legionnaire': 'Gemling',
  'Acolyte of Chayula': 'Chonk',
}

export function shortAscendancy(name: string): string {
  return ASC_SHORT[name] ?? name
}
