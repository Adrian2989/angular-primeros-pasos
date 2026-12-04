import { CHARACTER_STORAGE_KEY, DbzService, MAX_UNDO_DELETIONS } from './dbz.service';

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

  it('restores consecutive deletions in reverse order with original data and positions', () => {
    const service = new DbzService();
    const original = service.characters;
    service.deleteCharacterById(original[1].id!);
    service.deleteCharacterById(original[0].id!);
    expect(service.undoCount).toBe(2);
    expect(service.undoLastDeletion()).toEqual(original[0]);
    expect(service.characters).toEqual([original[0], original[2]]);
    expect(service.undoLastDeletion()).toEqual(original[1]);
    expect(new DbzService().characters).toEqual(original);
    expect(service.undoCount).toBe(0);
    expect(service.undoLastDeletion()).toBeNull();
  });

  it('preserves later additions and edits when undoing a deletion', () => {
    const service = new DbzService();
    const original = service.characters;
    service.deleteCharacterById(original[1].id!);
    service.updateCharacter({ ...original[0], power: 42 });
    service.addCharacters([{ name: 'Bulma', power: 0 }, { name: 'Trunks', power: 100 }]);
    const restored = service.undoLastDeletion()!;
    expect(service.characters.map(c => c.name)).toEqual(['Krillin', 'Goku', 'Vegeta', 'Bulma', 'Trunks']);
    expect(service.characters[0].power).toBe(42);
    restored.name = 'External mutation';
    expect(service.characters[1]).toEqual(original[1]);
  });

  it('does not change history or storage when deleting a missing character', () => {
    const service = new DbzService();
    const save = spyOn(Storage.prototype, 'setItem').and.callThrough();
    expect(service.deleteCharacterById('missing')).toBeFalse();
    expect(service.undoCount).toBe(0);
    expect(save).not.toHaveBeenCalled();
    const id = service.characters[0].id!;
    service.deleteCharacterById(id);
    expect(service.deleteCharacterById(id)).toBeFalse();
    expect(service.undoCount).toBe(1);
  });

  it('bounds the deletion history and does not persist it across reloads', () => {
    const service = new DbzService();
    service.addCharacters(Array.from({ length: MAX_UNDO_DELETIONS + 1 }, (_, i) => ({ name: 'Character ' + i, power: i })));
    const added = service.characters.slice(3);
    added.forEach(c => service.deleteCharacterById(c.id!));
    expect(service.undoCount).toBe(MAX_UNDO_DELETIONS);
    for (let i = 0; i < MAX_UNDO_DELETIONS; i++) expect(service.undoLastDeletion()).not.toBeNull();
    expect(service.undoLastDeletion()).toBeNull();
    expect(service.characters.some(c => c.id === added[0].id)).toBeFalse();
    service.deleteCharacterById(service.characters[0].id!);
    expect(new DbzService().undoCount).toBe(0);
  });

  it('recovers in memory and warns if storage fails while undoing', () => {
    const service = new DbzService();
    const original = service.characters;
    service.deleteCharacterById(original[0].id!);
    spyOn(Storage.prototype, 'setItem').and.throwError('Storage unavailable');
    expect(service.undoLastDeletion()).toEqual(original[0]);
    expect(service.characters).toEqual(original);
    expect(service.storageWarning).toContain('sesión');
  });
});
