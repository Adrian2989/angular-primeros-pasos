import { AfterViewChecked, Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { Character } from '../interfaces/character.interface';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { AddCharacterComponent } from '../components/add-character/add-character.component';
import { ListComponent } from '../components/list/list.component';
import { createCharacterNameMatcher } from '../utils/character-search';

type CharacterSort = 'original' | 'name-asc' | 'name-desc' | 'power-asc' | 'power-desc';

@Component({ selector: 'app-dbz-main-page', templateUrl: './main-page.component.html' })
export class MainPageComponent implements AfterViewChecked, OnDestroy {
  public query = '';
  public sortBy: CharacterSort = 'original';
  public selectedCharacter: Character | null = null;
  public message = '';
  public saveVersion = 0;
  public readonly pageSize = 20;
  private requestedPage = 1;
  @ViewChild(AddCharacterComponent) characterForm?: AddCharacterComponent;
  @ViewChild(ListComponent) characterList?: ListComponent;
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('pageSummary') pageSummary?: ElementRef<HTMLParagraphElement>;
  private focusAfterRender: { kind: 'form' } | { kind: 'page' } | { kind: 'list'; id?: string } | null = null;
  private focusRequest = 0;
  private destroyed = false;
  private readonly nameOrder = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  constructor(private dbzService: DbzService) {}
  ngAfterViewChecked(): void {
    const target = this.focusAfterRender;
    this.focusAfterRender = null;
    if (!target) return;
    const request = ++this.focusRequest;
    // Blurring a form control changes its touched state; wait until Angular has finished checking the view.
    Promise.resolve().then(() => {
      if (this.destroyed || request !== this.focusRequest) return;
      if (target.kind === 'form') this.characterForm?.focusName();
      else if (target.kind === 'page') this.pageSummary?.nativeElement.focus();
      else if (!this.characterList?.focusEditButton(target.id)) this.searchInput?.nativeElement.focus();
    });
  }
  ngOnDestroy(): void { this.destroyed = true; }
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.characterForm?.hasUnsavedChanges && !this.hasPendingSave) return;
    event.preventDefault();
    event.returnValue = '';
  }
  private confirmDiscardChanges(includePendingTeam = false): boolean {
    const hasDraft = !!this.characterForm?.hasUnsavedChanges;
    const hasPendingTeam = includePendingTeam && this.hasPendingSave;
    if (!hasDraft && !hasPendingTeam) return true;
    const warning = hasPendingTeam
      ? 'Hay cambios del equipo que solo están en esta sesión.'
        + (hasDraft ? ' También hay un borrador sin guardar en el formulario.' : '')
        + ' Cargar la versión guardada descartará estos cambios. Puedes cancelar y descargar una copia JSON del equipo antes de continuar. ¿Quieres descartarlos y cargar la versión guardada?'
      : 'Hay cambios sin guardar en el formulario. ¿Quieres descartarlos y continuar?';
    const discard = window.confirm(warning);
    if (!discard) this.focusAfterRender = hasDraft ? { kind: 'form' } : { kind: 'page' };
    return discard;
  }
  onEditCharacter(character: Character): void {
    if (character.id && this.selectedCharacter?.id === character.id) {
      this.focusAfterRender = { kind: 'form' };
      return;
    }
    if (!this.confirmDiscardChanges()) return;
    this.selectedCharacter = { ...character };
    this.focusAfterRender = { kind: 'form' };
  }
  onCancelEditing(): void {
    if (!this.confirmDiscardChanges()) return;
    this.returnToCharacter(this.selectedCharacter?.id);
    this.selectedCharacter = null;
  }
  onQueryChange(query: string): void {
    this.query = query;
    this.requestedPage = 1;
  }
  onSortChange(sort: CharacterSort): void {
    this.sortBy = sort;
    this.requestedPage = 1;
  }
  get listView(): { characters: Character[]; total: number; matches: number; page: number; pages: number; pageOptions: number[]; first: number; last: number } {
    const matches = this.filteredCharacters;
    const pages = Math.max(1, Math.ceil(matches.length / this.pageSize));
    const page = Math.min(this.requestedPage, pages);
    const offset = (page - 1) * this.pageSize;
    return {
      characters: matches.slice(offset, offset + this.pageSize),
      total: this.characters.length,
      matches: matches.length,
      page,
      pages,
      pageOptions: Array.from({ length: pages }, (_, index) => index + 1),
      first: matches.length ? offset + 1 : 0,
      last: Math.min(offset + this.pageSize, matches.length)
    };
  }
  goToPage(page: number): void {
    if (!Number.isSafeInteger(page)) return;
    this.requestedPage = Math.max(1, Math.min(page, this.listView.pages));
    this.focusAfterRender = { kind: 'page' };
  }
  private returnToCharacter(id?: string): void {
    const index = this.filteredCharacters.findIndex(character => character.id === id);
    if (index >= 0) this.requestedPage = Math.floor(index / this.pageSize) + 1;
    this.focusAfterRender = { kind: 'list', id };
  }
  get characters(): Character[] { return this.dbzService.characters; }
  get filteredCharacters(): Character[] {
    const matchesName = createCharacterNameMatcher(this.query);
    const characters = this.characters.filter(c => matchesName(c.name));
    switch (this.sortBy) {
      case 'name-asc': return characters.sort((a, b) => this.nameOrder.compare(a.name, b.name));
      case 'name-desc': return characters.sort((a, b) => this.nameOrder.compare(b.name, a.name));
      case 'power-asc': return characters.sort((a, b) => a.power - b.power);
      case 'power-desc': return characters.sort((a, b) => b.power - a.power);
      default: return characters;
    }
  }
  get storageWarning(): string { return this.dbzService.storageWarning; }
  get hasPendingSave(): boolean { return this.dbzService.hasPendingSave; }
  onRetrySave(): void {
    this.message = this.dbzService.retrySave()
      ? 'El equipo pendiente se guardó en este navegador.'
      : 'No se pudo guardar el equipo pendiente. Revisa el aviso de almacenamiento.';
  }
  get storageConflict(): boolean { return this.dbzService.storageConflict; }
  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent): void {
    if (event.key !== CHARACTER_STORAGE_KEY && event.key !== null) return;
    try { if (event.storageArea !== localStorage) return; }
    catch { return; }
    this.dbzService.checkForExternalChanges();
  }
  onReloadStoredCharacters(): void {
    if (!this.confirmDiscardChanges(true)) return;
    if (!this.dbzService.reloadFromStorage()) return;
    this.selectedCharacter = null;
    this.saveVersion++;
    this.requestedPage = 1;
    this.focusAfterRender = { kind: 'list' };
    this.message = 'Se cargó la versión guardada. El formulario y el historial de eliminaciones se reiniciaron.';
  }
  get undoCount(): number { return this.dbzService.undoCount; }
  onDeleteCharacter(id: string): void {
    if (this.selectedCharacter?.id === id && !this.confirmDiscardChanges()) return;
    if (!this.dbzService.deleteCharacterById(id)) return;
    this.requestedPage = this.listView.page;
    this.focusAfterRender = { kind: 'page' };
    if (this.selectedCharacter?.id === id) this.selectedCharacter = null;
    this.message = 'Personaje eliminado. Puedes recuperarlo con Deshacer última eliminación.';
  }
  onUndoDeletion(): void {
    const restored = this.dbzService.undoLastDeletion();
    if (!restored) return;
    this.message = 'Se restauró ' + restored.name + '.';
    this.returnToCharacter(restored.id);
    if (!createCharacterNameMatcher(this.query)(restored.name)) {
      this.message += ' Cambia la búsqueda para verlo en el listado.';
    }
  }
  onNewCharacter(c: Character): void {
    if (this.dbzService.addCharacter(c)) {
      this.saveVersion++;
      this.message = 'Personaje agregado.';
    }
  }
  onUpdateCharacter(c: Character): void {
    if (this.dbzService.updateCharacter(c)) {
      this.selectedCharacter = null;
      this.saveVersion++;
      this.returnToCharacter(c.id);
      this.message = 'Cambios guardados.';
    }
  }
}
