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

  it('plans additions by omitting existing and repeated file records without modifying either source', () => {
    const original = dbz.characters;
    const candidates = backup.parse(encode([
      { name: ' Goku ', power: 9500 }, { name: 'Bulma', power: 0 },
      { name: ' Bulma ', power: 0 }, { name: 'Trunks', power: 10 }
    ]));
    const plan = backup.planImport(candidates, true);
    expect(plan).toEqual({ characters: [{ name: 'Bulma', power: 0 }, { name: 'Trunks', power: 10 }], skipped: 2 });
    plan.characters[0].name = 'Changed';
    expect(candidates[1].name).toBe('Bulma');
    expect(dbz.characters).toEqual(original);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('preserves differences in power, case and accents and compares names without surrounding spaces', () => {
    dbz.addCharacter({ name: 'José', power: 1 });
    const plan = backup.planImport([
      { name: ' Goku ', power: 9500 }, { name: 'Goku', power: 0 },
      { name: 'goku', power: 9500 }, { name: 'Jose', power: 1 }, { name: 'José', power: 1 }
    ], true);
    expect(plan.skipped).toBe(2);
    expect(plan.characters).toEqual([
      { name: 'Goku', power: 0 }, { name: 'goku', power: 9500 }, { name: 'Jose', power: 1 }
    ]);
  });

  it('allows intentional duplicate imports with fresh identifiers when skipping is disabled', () => {
    const original = dbz.characters;
    const plan = backup.planImport([{ name: ' Goku ', power: 9500 }, { name: 'Goku', power: 9500 }], false);
    expect(plan.skipped).toBe(0);
    expect(plan.characters.length).toBe(2);
    expect(backup.restore(plan.characters)).toBeTrue();
    expect(dbz.characters.slice(0, 3)).toEqual(original);
    expect(dbz.characters.slice(3).map(c => c.name)).toEqual(['Goku', 'Goku']);
    expect(new Set(dbz.characters.map(c => c.id)).size).toBe(5);
  });

  it('rechecks additions against later team edits and deletions', () => {
    const candidates = [{ name: 'Bulma', power: 0 }];
    expect(backup.planImport(candidates, true).characters.length).toBe(1);
    dbz.addCharacter(candidates[0]);
    expect(backup.planImport(candidates, true).characters.length).toBe(0);
    const bulma = dbz.characters.find(c => c.name === 'Bulma')!;
    dbz.updateCharacter({ ...bulma, power: 1 });
    expect(backup.planImport(candidates, true).characters.length).toBe(1);
    dbz.updateCharacter(bulma);
    dbz.deleteCharacterById(bulma.id!);
    expect(backup.planImport(candidates, true).characters.length).toBe(1);
  });

  it('splits at the character limit without losing order, repeated records or names', () => {
    const team = Array.from({ length: MAX_BACKUP_CHARACTERS + 1 }, (_, index) => ({
      id: 'id-' + index, name: index < 2 ? 'Repetido' : 'Personaje ' + index, power: index < 2 ? 0 : index
    }));
    const read = spyOnProperty(dbz, 'characters', 'get').and.returnValue(team.slice(0, MAX_BACKUP_CHARACTERS));
    expect(backup.serializeParts().length).toBe(1);
    read.and.returnValue(team);
    const parts = backup.serializeParts();
    expect(parts.length).toBe(2);
    expect(parts.map(part => backup.parse(part).length)).toEqual([MAX_BACKUP_CHARACTERS, 1]);
    expect(parts.flatMap(part => backup.parse(part))).toEqual(team.map(({ name, power }) => ({ name, power })));
    expect(parts.every(part => new Blob([part]).size <= MAX_BACKUP_BYTES)).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('splits by encoded byte size before the character limit and round-trips Unicode and escaped text', () => {
    const team = Array.from({ length: 5000 }, (_, index) => ({
      name: '龍'.repeat(76) + String(index).padStart(4, '0'), power: index
    }));
    team[0].name = 'Capitán "José" / Río\n🙂';
    spyOnProperty(dbz, 'characters', 'get').and.returnValue(team);
    const parts = backup.serializeParts();
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every(part => new Blob([part]).size <= MAX_BACKUP_BYTES)).toBeTrue();
    expect(parts.every(part => backup.parse(part).length <= MAX_BACKUP_CHARACTERS)).toBeTrue();
    expect(parts.flatMap(part => backup.parse(part))).toEqual(team);
  });

  it('exports and previews an empty team without adding anything', () => {
    dbz.characters.forEach(c => dbz.deleteCharacterById(c.id!));
    expect(backup.parse(backup.serialize())).toEqual([]);
    expect(backup.serializeParts().map(part => backup.parse(part))).toEqual([[]]);
    expect(backup.restore([])).toBeFalse();
    expect(new DbzService().characters).toEqual([]);
  });
});
