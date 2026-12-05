import { CHARACTER_STORAGE_KEY, DbzService } from './dbz.service';

describe('Protection of unreadable saved teams', () => {
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));

  it('does not overwrite unreadable saved content with examples after an addition', () => {
    const original = '{"characters": "incomplete';
    localStorage.setItem(CHARACTER_STORAGE_KEY, original);
    const service = new DbzService();
    const examples = service.characters;
    expect(service.addCharacter({ name: 'Bulma', power: 0 })).toBeFalse();
    expect(service.characters).toEqual(examples);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(original);
  });

  it('protects invalid schemas and duplicate ids, including an empty stored string', () => {
    for (const text of ['', '{}', '[{"name":"A","power":1}]',
      '[{"id":"x","name":"A","power":1},{"id":"x","name":"B","power":2}]']) {
      localStorage.setItem(CHARACTER_STORAGE_KEY, text);
      const service = new DbzService();
      const example = service.characters[0];
      expect(service.unreadableStorage).toBeTrue();
      expect(service.unreadableStoredText).toBe(text);
      expect(service.updateCharacter({ ...example, power: 42 })).toBeFalse();
      expect(service.deleteCharacterById(example.id!)).toBeFalse();
      expect(service.addCharacters([{ name: 'Imported', power: 1 }])).toBeFalse();
      expect(service.retrySave()).toBeFalse();
      expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(text);
    }
  });

  it('resumes after explicitly replacing the unreadable content', () => {
    localStorage.setItem(CHARACTER_STORAGE_KEY, 'broken');
    const service = new DbzService();
    const examples = service.characters;
    expect(service.replaceUnreadableStorage()).toBeTrue();
    expect(service.unreadableStorage).toBeFalse();
    expect(service.storageConflict).toBeFalse();
    expect(service.unreadableStoredText).toBeNull();
    expect(new DbzService().characters).toEqual(examples);
    expect(service.addCharacter({ name: 'Bulma', power: 0 })).toBeTrue();
    expect(service.replaceUnreadableStorage()).toBeFalse();
    expect(new DbzService().characters.length).toBe(4);
  });

  it('refuses to replace a newer version and allows loading the repaired team', () => {
    localStorage.setItem(CHARACTER_STORAGE_KEY, 'broken');
    const service = new DbzService();
    const latest = '[{"id":"fixed","name":"Bulma","power":0}]';
    localStorage.setItem(CHARACTER_STORAGE_KEY, latest);
    expect(service.replaceUnreadableStorage()).toBeFalse();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(latest);
    expect(service.unreadableStoredText).toBe('broken');
    expect(service.reloadFromStorage()).toBeTrue();
    expect(service.unreadableStorage).toBeFalse();
    expect(service.storageConflict).toBeFalse();
    expect(service.characters).toEqual([{ id: 'fixed', name: 'Bulma', power: 0 }]);
  });

  it('keeps the original protected after read or write failures during replacement', () => {
    localStorage.setItem(CHARACTER_STORAGE_KEY, 'broken');
    const service = new DbzService();
    const read = spyOn(Storage.prototype, 'getItem').and.throwError('Unavailable');
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Full');
    expect(service.replaceUnreadableStorage()).toBeFalse();
    expect(write).not.toHaveBeenCalled();
    read.and.callThrough();
    expect(service.replaceUnreadableStorage()).toBeFalse();
    expect(service.unreadableStorage).toBeTrue();
    expect(service.storageConflict).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe('broken');
    expect(service.addCharacter({ name: 'Bulma', power: 0 })).toBeFalse();
    write.and.callThrough();
    expect(service.replaceUnreadableStorage()).toBeTrue();
  });

  it('preserves intentionally empty teams and leaves normal startup unchanged', () => {
    localStorage.setItem(CHARACTER_STORAGE_KEY, '[]');
    const empty = new DbzService();
    expect(empty.characters).toEqual([]);
    expect(empty.unreadableStorage).toBeFalse();
    expect(empty.replaceUnreadableStorage()).toBeFalse();
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    const fresh = new DbzService();
    expect(fresh.unreadableStorage).toBeFalse();
    expect(fresh.addCharacter({ name: 'Bulma', power: 0 })).toBeTrue();
  });
});
