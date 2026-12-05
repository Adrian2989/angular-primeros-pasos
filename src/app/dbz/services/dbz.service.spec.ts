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

  it('rejects an outdated edit before overwriting another tab and resumes after explicit reload', () => {
    const first = new DbzService();
    first.addCharacter({ name: 'Bulma', power: 0 });
    const second = new DbzService();
    const goku = first.characters.find(c => c.name === 'Goku')!;
    second.updateCharacter({ ...goku, power: 123 });
    const latest = localStorage.getItem(CHARACTER_STORAGE_KEY);
    expect(first.updateCharacter({ ...goku, power: 456 })).toBeFalse();
    expect(first.storageConflict).toBeTrue();
    expect(first.characters.find(c => c.id === goku.id)?.power).toBe(9500);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(latest);
    expect(first.reloadFromStorage()).toBeTrue();
    expect(first.storageConflict).toBeFalse();
    expect(first.characters.find(c => c.id === goku.id)?.power).toBe(123);
    expect(first.updateCharacter({ ...goku, power: 456 })).toBeTrue();
    expect(new DbzService().characters.find(c => c.id === goku.id)?.power).toBe(456);
  });

  it('blocks additions, batch imports, deletions and undo without consuming history', () => {
    const first = new DbzService();
    first.deleteCharacterById(first.characters[0].id!);
    const second = new DbzService();
    second.addCharacter({ name: 'Bulma', power: 0 });
    const before = first.characters;
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    expect(first.addCharacter({ name: 'Trunks', power: 100 })).toBeFalse();
    expect(first.addCharacters([{ name: 'Gohan', power: 100 }])).toBeFalse();
    expect(first.deleteCharacterById(before[0].id!)).toBeFalse();
    expect(first.undoLastDeletion()).toBeNull();
    expect(first.undoCount).toBe(1);
    expect(first.characters).toEqual(before);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    expect(first.reloadFromStorage()).toBeTrue();
    expect(first.undoCount).toBe(0);
  });

  it('loads an empty team after another tab removes saved data', () => {
    const service = new DbzService();
    service.addCharacter({ name: 'Bulma', power: 0 });
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    expect(service.checkForExternalChanges()).toBeFalse();
    expect(service.reloadFromStorage()).toBeTrue();
    expect(service.characters).toEqual([]);
    expect(service.addCharacter({ name: 'Gohan', power: 10 })).toBeTrue();
    expect(new DbzService().characters.map(c => c.name)).toEqual(['Gohan']);
  });

  it('preserves the current team and conflict flag when the new saved data is malformed', () => {
    const service = new DbzService();
    const original = service.characters;
    for (const value of ['broken', '{}', '[{"id":"x","name":"A","power":-1}]']) {
      localStorage.setItem(CHARACTER_STORAGE_KEY, value);
      expect(service.checkForExternalChanges()).toBeFalse();
      expect(service.reloadFromStorage()).toBeFalse();
      expect(service.characters).toEqual(original);
      expect(service.storageConflict).toBeTrue();
      expect(service.storageWarning).toContain('No se pudo cargar');
      expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(value);
    }
    localStorage.setItem(CHARACTER_STORAGE_KEY, '[]');
    expect(service.reloadFromStorage()).toBeTrue();
    expect(service.characters).toEqual([]);
    expect(service.storageWarning).toBe('');
  });

  it('keeps changes in memory without writing when storage cannot be checked', () => {
    const service = new DbzService();
    const read = spyOn(Storage.prototype, 'getItem').and.throwError('Unavailable');
    const write = spyOn(Storage.prototype, 'setItem').and.callThrough();
    expect(service.addCharacter({ name: 'Bulma', power: 0 })).toBeTrue();
    expect(service.characters.some(c => c.name === 'Bulma')).toBeTrue();
    expect(service.storageWarning).toContain('solo estarán en esta sesión');
    expect(write).not.toHaveBeenCalled();
    read.and.callThrough();
    expect(service.addCharacter({ name: 'Gohan', power: 1 })).toBeTrue();
    expect(new DbzService().characters.some(c => c.name === 'Bulma')).toBeTrue();
  });

  it('retries the complete session after a write failure without changing identities or undo history', () => {
    const service = new DbzService();
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    service.addCharacter({ name: 'Bulma', power: 10 });
    service.updateCharacter({ ...service.characters[0], power: 42 });
    service.deleteCharacterById(service.characters[1].id!);
    const team = service.characters;
    expect(service.hasPendingSave).toBeTrue();
    expect(service.retrySave()).toBeFalse();
    expect(service.hasPendingSave).toBeTrue();
    expect(service.characters).toEqual(team);
    write.and.callThrough();
    expect(service.retrySave()).toBeTrue();
    expect(service.hasPendingSave).toBeFalse();
    expect(service.storageWarning).toBe('');
    expect(service.undoCount).toBe(1);
    expect(new DbzService().characters).toEqual(team);
    expect(service.undoLastDeletion()?.name).toBe('Goku');
  });

  it('does not write while reads are unavailable and can retry when they recover', () => {
    const service = new DbzService();
    const read = spyOn(Storage.prototype, 'getItem').and.throwError('Unavailable');
    const write = spyOn(Storage.prototype, 'setItem').and.callThrough();
    service.addCharacter({ name: 'Bulma', power: 0 });
    expect(service.hasPendingSave).toBeTrue();
    expect(service.retrySave()).toBeFalse();
    expect(write).not.toHaveBeenCalled();
    read.and.callThrough();
    expect(service.retrySave()).toBeTrue();
    expect(new DbzService().characters).toEqual(service.characters);
  });

  it('does not overwrite another tab when retrying pending changes and clears them only on reload', () => {
    const service = new DbzService();
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    service.addCharacter({ name: 'Trunks', power: 100 });
    const team = service.characters;
    write.and.callThrough();
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    expect(service.retrySave()).toBeFalse();
    expect(service.storageConflict).toBeTrue();
    expect(service.hasPendingSave).toBeTrue();
    expect(service.characters).toEqual(team);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    localStorage.setItem(CHARACTER_STORAGE_KEY, 'broken');
    expect(service.reloadFromStorage()).toBeFalse();
    expect(service.hasPendingSave).toBeTrue();
    localStorage.setItem(CHARACTER_STORAGE_KEY, stored!);
    expect(service.reloadFromStorage()).toBeTrue();
    expect(service.hasPendingSave).toBeFalse();
    expect(service.characters.some(c => c.name === 'Trunks')).toBeFalse();
    expect(service.characters.some(c => c.name === 'Bulma')).toBeTrue();
  });

  it('restores all deletions in one save while preserving identifiers, positions and later changes', () => {
    const service = new DbzService();
    const original = service.characters;
    service.deleteCharacterById(original[1].id!);
    service.deleteCharacterById(original[0].id!);
    service.updateCharacter({ ...original[2], power: 42 });
    service.addCharacter({ name: 'Bulma', power: 0 });
    const bulma = service.characters.find(c => c.name === 'Bulma')!;
    const write = spyOn(Storage.prototype, 'setItem').and.callThrough();
    const restored = service.undoAllDeletions();
    expect(restored).toEqual([original[0], original[1]]);
    expect(service.characters).toEqual([original[0], original[1], { ...original[2], power: 42 }, bulma]);
    expect(service.undoCount).toBe(0);
    expect(write).toHaveBeenCalledTimes(1);
    expect(new DbzService().characters).toEqual(service.characters);
    restored[0].name = 'Changed outside';
    expect(service.characters[0].name).toBe('Krillin');
    write.calls.reset();
    expect(service.undoAllDeletions()).toEqual([]);
    expect(write).not.toHaveBeenCalled();
  });

  it('restores only the deletions retained by the bounded history', () => {
    const service = new DbzService();
    service.addCharacters(Array.from({ length: MAX_UNDO_DELETIONS + 5 }, (_, index) => ({ name: 'Character ' + index, power: index })));
    const added = service.characters.slice(3);
    added.forEach(character => service.deleteCharacterById(character.id!));
    const restored = service.undoAllDeletions();
    expect(restored.length).toBe(MAX_UNDO_DELETIONS);
    expect(service.characters.slice(3)).toEqual(added.slice(5));
    expect(service.characters.some(c => c.id === added[0].id)).toBeFalse();
    expect(service.undoCount).toBe(0);
  });

  it('rejects a batch recovery without consuming history or overwriting another tab', () => {
    const service = new DbzService();
    service.deleteCharacterById(service.characters[0].id!);
    service.deleteCharacterById(service.characters[0].id!);
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    const team = service.characters;
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    const write = spyOn(Storage.prototype, 'setItem').and.callThrough();
    expect(service.undoAllDeletions()).toEqual([]);
    expect(service.storageConflict).toBeTrue();
    expect(service.characters).toEqual(team);
    expect(service.undoCount).toBe(2);
    expect(write).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('keeps a batch recovery in memory after a write failure and saves it on retry', () => {
    const service = new DbzService();
    const original = service.characters;
    service.deleteCharacterById(original[0].id!);
    service.deleteCharacterById(original[1].id!);
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    expect(service.undoAllDeletions().length).toBe(2);
    expect(service.characters).toEqual(original);
    expect(service.undoCount).toBe(0);
    expect(service.hasPendingSave).toBeTrue();
    expect(service.storageWarning).toContain('sesión');
    write.and.callThrough();
    expect(service.retrySave()).toBeTrue();
    expect(new DbzService().characters).toEqual(original);
  });

  it('does not write examples or unchanged data when there is no pending save', () => {
    const service = new DbzService();
    const write = spyOn(Storage.prototype, 'setItem').and.callThrough();
    expect(service.hasPendingSave).toBeFalse();
    expect(service.retrySave()).toBeFalse();
    expect(write).not.toHaveBeenCalled();
    service.addCharacter({ name: 'Bulma', power: 0 });
    expect(service.hasPendingSave).toBeFalse();
    write.calls.reset();
    expect(service.retrySave()).toBeFalse();
    expect(write).not.toHaveBeenCalled();
  });
});
