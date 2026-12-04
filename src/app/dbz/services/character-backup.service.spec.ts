import { CharacterBackupService, MAX_BACKUP_BYTES, MAX_BACKUP_CHARACTERS } from './character-backup.service';
import { CHARACTER_STORAGE_KEY, DbzService } from './dbz.service';

describe('Character backups', () => {
  let dbz: DbzService;
  let backup: CharacterBackupService;
  const encode = (characters: unknown) => JSON.stringify({ format: 'dbz-characters', version: 1, characters });
  beforeEach(() => {
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    dbz = new DbzService();
    backup = new CharacterBackupService(dbz);
  });
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));

  it('round-trips a downloaded team without replacing existing characters or identifiers', () => {
    const original = dbz.characters;
    const restored = backup.parse(backup.serialize());
    expect(restored.length).toBe(3);
    expect(restored[0].id).toBeUndefined();
    expect(backup.restore(restored)).toBeTrue();
    const all = new DbzService().characters;
    expect(all.slice(0, 3)).toEqual(original);
    expect(all.slice(3).map(c => c.name)).toEqual(original.map(c => c.name));
    expect(new Set(all.map(c => c.id)).size).toBe(6);
  });

  it('rejects malformed, incompatible, and partially invalid backups without mutation', () => {
    const original = dbz.characters;
    for (const text of ['{', 'null', '[]', '{}',
      JSON.stringify({ format: 'other', version: 1, characters: [] }),
      JSON.stringify({ format: 'dbz-characters', version: 2, characters: [] }),
      encode({ name: 'A', power: 1 }),
      encode([{ name: 'A', power: 1 }, { name: 'B', power: -1 }])]) {
      expect(() => backup.parse(text)).toThrowError();
    }
    expect(backup.restore([{ name: 'A', power: 1 }, { name: 'B', power: -1 }])).toBeFalse();
    expect(dbz.characters).toEqual(original);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('limits file size and collection size', () => {
    expect(() => backup.parse(' '.repeat(MAX_BACKUP_BYTES + 1))).toThrowError(/1 MiB/);
    const characters = Array.from({ length: MAX_BACKUP_CHARACTERS + 1 }, () => ({ name: 'A', power: 0 }));
    expect(() => backup.parse(encode(characters))).toThrowError(/10000/);
  });

  it('discards imported ids and extra fields, trims names, and accepts zero power', () => {
    expect(backup.parse(encode([{ id: 'existing-id', name: ' Bulma ', power: 0, extra: 'ignored' }]))).toEqual([
      { name: 'Bulma', power: 0 }
    ]);
  });

  it('exports and previews an empty team without adding anything', () => {
    dbz.characters.forEach(c => dbz.deleteCharacterById(c.id!));
    expect(backup.parse(backup.serialize())).toEqual([]);
    expect(backup.restore([])).toBeFalse();
    expect(new DbzService().characters).toEqual([]);
  });
});
