function normalizeSearchText(value: string): string {
  // Keep the Spanish letter ñ distinct while removing accent marks for searching.
  return value.toLocaleLowerCase('es').normalize('NFD')
    .replace(/n\u0303/g, 'ñ').replace(/[\u0300-\u036f]/g, '');
}

export function createCharacterNameMatcher(query: string): (name: string) => boolean {
  const terms = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
  return name => {
    const normalizedName = normalizeSearchText(name);
    return terms.every(term => normalizedName.includes(term));
  };
}
