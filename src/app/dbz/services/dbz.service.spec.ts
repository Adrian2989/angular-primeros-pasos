import { CHARACTER_STORAGE_KEY, DbzService } from './dbz.service';

describe('DbzService persistence and validation', () => {
  beforeEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));

  it('persists additions, edits and deletions across sessions', () => {
    let service = new DbzService();
    service.addCharacter({ name: '  Bulma  ', power: 0, id: 'untrusted-id' });
    service = new DbzService();
    const bulma = service.characters.find(c => c.name === 'Bulma')!;
    expect(bulma.id).not.toBe('untrusted-id');
    expect(service.updateCharacter({ ...bulma, power: 12 })).toBeTrue();
    service = new DbzService();
    expect(service.characters.find(c => c.id === bulma.id)?.power).toBe(12);
    service.deleteCharacterById(bulma.id!);
    expect(new DbzService().characters.some(c => c.id === bulma.id)).toBeFalse();
  });

  it('preserves an intentionally empty collection', () => {
    const service = new DbzService();
    service.characters.forEach(c => service.deleteCharacterById(c.id!));
    expect(new DbzService().characters).toEqual([]);
  });

  it('rejects invalid input without changing the saved data', () => {
    const service = new DbzService();
    const before = service.characters;
    for (const input of [
      { name: '   ', power: 1 }, { name: 'x'.repeat(81), power: 1 },
      { name: 'Goku', power: -1 }, { name: 'Goku', power: 1.5 },
      { name: 'Goku', power: NaN }, { name: 'Goku', power: Infinity },
      { name: 'Goku', power: Number.MAX_SAFE_INTEGER + 1 }
    ]) expect(service.addCharacter(input)).toBeFalse();
    expect(service.updateCharacter({ id: 'missing', name: 'Goku', power: 1 })).toBeFalse();
    expect(service.characters).toEqual(before);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('recovers from malformed storage and duplicate identifiers', () => {
    for (const value of ['broken json', '{}', '[{"name":"Goku","power":1}]',
      '[{"id":"same","name":"A","power":1},{"id":"same","name":"B","power":2}]']) {
      localStorage.setItem(CHARACTER_STORAGE_KEY, value);
      const service = new DbzService();
      expect(service.characters.length).toBe(3);
      expect(service.storageWarning).not.toBe('');
    }
  });

  it('keeps working and warns when storage is unavailable', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    const service = new DbzService();
    expect(service.addCharacter({ name: 'Bulma', power: 0 })).toBeTrue();
    expect(service.characters.some(c => c.name === 'Bulma')).toBeTrue();
    expect(service.storageWarning).toContain('sesión');
  });

  it('does not expose mutable internal records', () => {
    const service = new DbzService();
    service.characters[0].name = 'Changed outside service';
    expect(service.characters[0].name).toBe('Krillin');
  });
});
