import { Component } from '@angular/core';
import { Character } from '../interfaces/character.interface';
import { DbzService } from '../services/dbz.service';

@Component({ selector: 'app-dbz-main-page', templateUrl: './main-page.component.html' })
export class MainPageComponent {
  public query = '';
  public selectedCharacter: Character | null = null;
  public message = '';
  constructor(private dbzService: DbzService) {}
  get characters(): Character[] { return this.dbzService.characters; }
  get filteredCharacters(): Character[] {
    const query = this.query.trim().toLocaleLowerCase('es');
    return this.characters.filter(c => c.name.toLocaleLowerCase('es').includes(query));
  }
  get storageWarning(): string { return this.dbzService.storageWarning; }
  get undoCount(): number { return this.dbzService.undoCount; }
  onDeleteCharacter(id: string): void {
    if (!this.dbzService.deleteCharacterById(id)) return;
    if (this.selectedCharacter?.id === id) this.selectedCharacter = null;
    this.message = 'Personaje eliminado. Puedes recuperarlo con Deshacer última eliminación.';
  }
  onUndoDeletion(): void {
    const restored = this.dbzService.undoLastDeletion();
    if (!restored) return;
    this.message = 'Se restauró ' + restored.name + '.';
    if (this.query.trim() && !restored.name.toLocaleLowerCase('es').includes(this.query.trim().toLocaleLowerCase('es'))) {
      this.message += ' Cambia la búsqueda para verlo en el listado.';
    }
  }
  onNewCharacter(c: Character): void {
    if (this.dbzService.addCharacter(c)) this.message = 'Personaje agregado.';
  }
  onUpdateCharacter(c: Character): void {
    if (this.dbzService.updateCharacter(c)) {
      this.selectedCharacter = null;
      this.message = 'Cambios guardados.';
    }
  }
}
