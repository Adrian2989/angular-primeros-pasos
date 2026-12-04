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
  onDeleteCharacter(id: string): void {
    this.dbzService.deleteCharacterById(id);
    if (this.selectedCharacter?.id === id) this.selectedCharacter = null;
    this.message = 'Personaje eliminado.';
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
