import { createCharacterNameMatcher } from './character-search';

describe('Character name search', () => {
  it('matches case and accents in composed and decomposed names and queries', () => {
    for (const name of ['José del Río', 'JOSE\u0301 DEL RI\u0301O']) {
      for (const query of ['rio jose', 'RÍO JOSÉ', 'RI\u0301O JOSE\u0301']) {
        expect(createCharacterNameMatcher(query)(name)).toBeTrue();
      }
    }
    expect(createCharacterNameMatcher('u a e i o')('Ü Á É Í Ó')).toBeTrue();
  });

  it('requires every partial term, ignores repeated whitespace and treats punctuation literally', () => {
    expect(createCharacterNameMatcher('  ku\tson\n ')('Son Goku')).toBeTrue();
    expect(createCharacterNameMatcher('son vegeta')('Son Goku')).toBeFalse();
    expect(createCharacterNameMatcher(' \n\t ')('Goku')).toBeTrue();
    expect(createCharacterNameMatcher('')('')).toBeTrue();
    expect(createCharacterNameMatcher('.*')('Goku')).toBeFalse();
    expect(createCharacterNameMatcher('(jose)')('Capitán (José)')).toBeTrue();
  });

  it('keeps ñ distinct from n in both Unicode representations', () => {
    for (const query of ['ñu', 'ÑU', 'N\u0303U']) {
      expect(createCharacterNameMatcher(query)('Señor Ñu')).toBeTrue();
      expect(createCharacterNameMatcher(query)('Senor Nu')).toBeFalse();
    }
    expect(createCharacterNameMatcher('senor')('Señor Ñu')).toBeFalse();
    expect(createCharacterNameMatcher('señor')('Sen\u0303or Ñu')).toBeTrue();
  });
});
