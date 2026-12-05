import { Injectable } from '@angular/core';
import { Character } from '../interfaces/character.interface';
import { DbzService, isValidCharacter } from './dbz.service';

export const MAX_BACKUP_BYTES = 1024 * 1024;
export const MAX_BACKUP_CHARACTERS = 10000;

@Injectable({ providedIn: 'root' })
export class CharacterBackupService {
  constructor(private dbz: DbzService) {}
  get teamRevision(): number { return this.dbz.charactersRevision; }

  serialize(): string {
    const characters = this.dbz.characters.map(({ name, power }) => ({ name, power }));
    const text = JSON.stringify({ format: 'dbz-characters', version: 1, characters }, null, 2);
    this.parse(text);
    return text;
  }

  serializeParts(characters: readonly Character[] = this.dbz.characters): string[] {
    const prefix = '{"format":"dbz-characters","version":1,"characters":[';
    const suffix = ']}';
    const overhead = new Blob([prefix, suffix]).size;
    const parts: string[] = [];
    let records: string[] = [];
    let bytes = overhead;
    for (const character of characters) {
      if (!isValidCharacter(character)) throw new Error('El equipo contiene personajes no válidos.');
      const record = JSON.stringify({ name: character.name.trim(), power: character.power });
      const recordBytes = new Blob([record]).size;
      if (overhead + recordBytes > MAX_BACKUP_BYTES) throw new Error('Un personaje supera el límite de la copia.');
      if (records.length && (records.length === MAX_BACKUP_CHARACTERS || bytes + 1 + recordBytes > MAX_BACKUP_BYTES)) {
        parts.push(prefix + records.join(',') + suffix);
        records = [];
        bytes = overhead;
      }
      bytes += (records.length ? 1 : 0) + recordBytes;
      records.push(record);
    }
    if (records.length || !parts.length) parts.push(prefix + records.join(',') + suffix);
    return parts;
  }

  parse(text: string): Character[] {
    if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error('El archivo supera el límite de 1 MiB.');
    let data: unknown;
    try { data = JSON.parse(text); }
    catch { throw new Error('El archivo no contiene JSON válido.'); }
    if (!data || typeof data !== 'object') throw new Error('El formato de la copia no es válido.');
    const backup = data as { format?: unknown; version?: unknown; characters?: unknown };
    if (backup.format !== 'dbz-characters' || backup.version !== 1) {
      throw new Error('Esta copia tiene un formato o una versión no compatible.');
    }
    if (!Array.isArray(backup.characters) || backup.characters.length > MAX_BACKUP_CHARACTERS
      || !backup.characters.every(isValidCharacter)) {
      throw new Error('La copia debe contener hasta 10000 personajes con nombre y poder válidos.');
    }
    return backup.characters.map(({ name, power }) => ({ name: name.trim(), power }));
  }

  planImport(characters: readonly Character[], skipDuplicates: boolean): { characters: Character[]; skipped: number } {
    const candidates = characters.map(({ name, power }) => ({ name: name.trim(), power }));
    if (!skipDuplicates) return { characters: candidates, skipped: 0 };
    const key = (character: Character) => JSON.stringify([character.name.trim(), character.power]);
    const seen = new Set(this.dbz.characters.map(key));
    const additions = candidates.filter(character => {
      const identity = key(character);
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
    return { characters: additions, skipped: candidates.length - additions.length };
  }

  restore(characters: Character[]): boolean {
    return this.dbz.addCharacters(characters);
  }
}
