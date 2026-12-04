import { isValidCharacter, validateCharacter, MAX_CHARACTER_POWER } from './character-validation';

describe('Character validation rules', () => {
  it('accepts normalized name boundaries, zero and the maximum safe power', () => {
    expect(isValidCharacter({ name: ' x ', power: 0 })).toBeTrue();
    expect(isValidCharacter({ name: ' ' + 'x'.repeat(80) + ' ', power: MAX_CHARACTER_POWER })).toBeTrue();
    expect(validateCharacter({ name: 'Bulma', power: 0 })).toEqual({ name: null, power: null });
  });
  it('rejects empty, whitespace-only and oversized names independently of power', () => {
    for (const name of ['', '  ', null, 123, 'x'.repeat(81)]) {
      const errors = validateCharacter({ name, power: 0 });
      expect(errors.name).not.toBeNull();
      expect(errors.power).toBeNull();
    }
  });
  it('rejects missing, nonnumeric, fractional, negative and unsafe powers', () => {
    for (const power of [null, undefined, '10', NaN, Infinity, -1, 0.5, MAX_CHARACTER_POWER + 1]) {
      const character = { name: 'Goku', power };
      expect(validateCharacter(character).power).not.toBeNull();
      expect(validateCharacter(character).name).toBeNull();
      expect(isValidCharacter(character)).toBeFalse();
    }
  });
  it('rejects values that are not character objects without throwing', () => {
    for (const value of [null, undefined, false, 42, 'Goku', [], {}]) {
      expect(isValidCharacter(value)).toBeFalse();
      expect(validateCharacter(value).name).not.toBeNull();
      expect(validateCharacter(value).power).not.toBeNull();
    }
  });
});
