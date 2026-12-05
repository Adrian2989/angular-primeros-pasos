import { Injectable } from '@angular/core';
import { v4 as uuid } from 'uuid';
import { Character } from '../interfaces/character.interface';
import { isValidCharacter } from '../validators/character-validation';

export { isValidCharacter } from '../validators/character-validation';

export const CHARACTER_STORAGE_KEY = 'dbz.characters.v1';
export const MAX_UNDO_DELETIONS = 20;

@Injectable({ providedIn: 'root' })
export class DbzService {
  public storageWarning = '';
  public storageConflict = false;
  public unreadableStorage = false;
  private pendingSave = false;
  get hasPendingSave(): boolean { return this.pendingSave; }
  private lastStoredValue: string | null = null;
  get unreadableStoredText(): string | null { return this.unreadableStorage ? this.lastStoredValue : null; }
  private canPersist = true;
  private items: Character[] = this.load();
  private deletions: { character: Character; index: number }[] = [];
  private revision = 0;
  get charactersRevision(): number { return this.revision; }
  get characters(): Character[] { return this.items.map(c => ({ ...c })); }
  get undoCount(): number { return this.deletions.length; }

  addCharacter(c: Character): boolean {
    return this.addCharacters([c]);
  }
  addCharacters(characters: Character[]): boolean {
    if (!characters.length || !characters.every(isValidCharacter)) return false;
    if (!this.checkForExternalChanges()) return false;
    const additions = characters.map(c => ({ id: uuid(), name: c.name.trim(), power: c.power }));
    this.items = [...this.items, ...additions];
    this.revision++;
    this.save();
    return true;
  }
  updateCharacter(c: Character): boolean {
    if (!isValidCharacter(c) || !this.items.some(item => item.id === c.id)) return false;
    if (!this.checkForExternalChanges()) return false;
    this.items = this.items.map(item => item.id === c.id
      ? { id: item.id, name: c.name.trim(), power: c.power } : item);
    this.revision++;
    this.save();
    return true;
  }
  deleteCharacterById(id: string): boolean {
    const index = this.items.findIndex(c => c.id === id);
    if (index === -1) return false;
    if (!this.checkForExternalChanges()) return false;
    this.deletions.push({ character: { ...this.items[index] }, index });
    if (this.deletions.length > MAX_UNDO_DELETIONS) this.deletions.shift();
    this.items = this.items.filter(c => c.id !== id);
    this.revision++;
    this.save();
    return true;
  }
  undoLastDeletion(): Character | null {
    if (!this.deletions.length || !this.checkForExternalChanges()) return null;
    const deleted = this.deletions.pop();
    if (!deleted) return null;
    this.items.splice(Math.min(deleted.index, this.items.length), 0, { ...deleted.character });
    this.revision++;
    this.save();
    return { ...deleted.character };
  }
  undoAllDeletions(): Character[] {
    if (!this.deletions.length || !this.checkForExternalChanges()) return [];
    const restored: Character[] = [];
    // Replay the same reverse order as individual undo actions, then persist once.
    while (this.deletions.length) {
      const deleted = this.deletions.pop()!;
      this.items.splice(Math.min(deleted.index, this.items.length), 0, { ...deleted.character });
      restored.push({ ...deleted.character });
    }
    this.revision++;
    this.save();
    return restored;
  }
  checkForExternalChanges(): boolean {
    if (this.storageConflict) return false;
    try {
      const current = localStorage.getItem(CHARACTER_STORAGE_KEY);
      this.canPersist = true;
      if (current !== this.lastStoredValue) {
        this.storageConflict = true;
        return false;
      }
    } catch {
      this.canPersist = false;
      this.storageWarning = 'No se puede comprobar el almacenamiento. Los cambios solo estarán en esta sesión.';
    }
    return true;
  }
  reloadFromStorage(): boolean {
    try {
      const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
      const latest = stored === null ? [] : this.parseStoredCharacters(stored);
      this.items = latest;
      this.revision++;
      this.lastStoredValue = stored;
      this.deletions = [];
      this.storageConflict = false;
      this.unreadableStorage = false;
      this.storageWarning = '';
      this.canPersist = true;
      this.pendingSave = false;
      return true;
    } catch {
      this.storageWarning = 'No se pudo cargar la versión guardada. Conserva una copia de tu equipo antes de cerrar la página.';
      return false;
    }
  }
  private parseStoredCharacters(stored: string): Character[] {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed) || !parsed.every(item => isValidCharacter(item)
      && typeof item.id === 'string' && item.id.length > 0)
      || new Set(parsed.map(item => item.id)).size !== parsed.length) {
      throw new Error('Invalid saved characters');
    }
    return parsed.map(item => ({ id: item.id, name: item.name.trim(), power: item.power }));
  }
  private load(): Character[] {
    try {
      const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
      this.lastStoredValue = stored;
      if (stored !== null) {
        try {
          return this.parseStoredCharacters(stored);
        } catch {
          this.unreadableStorage = true;
          this.storageConflict = true;
          this.storageWarning = 'El equipo guardado no se puede leer. Se muestran ejemplos sin modificar el contenido original.';
        }
      }
    } catch {
      this.storageWarning = 'No se pudieron cargar los datos guardados. Se muestran los personajes de ejemplo.';
    }
    return [
      { id: uuid(), name: 'Krillin', power: 1000 },
      { id: uuid(), name: 'Goku', power: 9500 },
      { id: uuid(), name: 'Vegeta', power: 7500 }
    ];
  }
  retrySave(): boolean {
    if (!this.pendingSave) return false;
    if (!this.checkForExternalChanges()) return false;
    this.save();
    return !this.pendingSave;
  }
  replaceUnreadableStorage(): boolean {
    if (!this.unreadableStorage) return false;
    try {
      // Only replace the exact content reviewed by the user, never a newer tab's data.
      if (localStorage.getItem(CHARACTER_STORAGE_KEY) !== this.lastStoredValue) {
        this.storageWarning = 'El contenido guardado cambió. Carga la versión guardada antes de continuar.';
        return false;
      }
      this.canPersist = true;
      this.save();
      if (this.pendingSave) return false;
      this.unreadableStorage = false;
      this.storageConflict = false;
      return true;
    } catch {
      this.storageWarning = 'No se pudo comprobar el contenido guardado. El original se conserva.';
      return false;
    }
  }
  private save(): void {
    this.pendingSave = true;
    if (!this.canPersist) return;
    try {
      const serialized = JSON.stringify(this.items);
      localStorage.setItem(CHARACTER_STORAGE_KEY, serialized);
      this.lastStoredValue = serialized;
      this.pendingSave = false;
      this.storageWarning = '';
    } catch {
      this.storageWarning = 'Los cambios solo están en esta sesión: el navegador no permitió guardarlos.';
    }
  }
}
