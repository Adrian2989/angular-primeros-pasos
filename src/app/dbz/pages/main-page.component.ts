import { AfterViewChecked, Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { Character } from '../interfaces/character.interface';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { AddCharacterComponent } from '../components/add-character/add-character.component';
import { ListComponent } from '../components/list/list.component';
import { createCharacterNameMatcher } from '../utils/character-search';

type CharacterSort = 'original' | 'name-asc' | 'name-desc' | 'power-asc' | 'power-desc';
interface CharacterProjection {
  revision: number;
  query: string;
  sortBy: CharacterSort;
  minimum: number | null;
  maximum: number | null;
  total: number;
  characters: readonly Character[];
}

@Component({ selector: 'app-dbz-main-page', templateUrl: './main-page.component.html' })
export class MainPageComponent implements AfterViewChecked, OnDestroy {
  public query = '';
  public sortBy: CharacterSort = 'original';
  public minimumPower = '';
  public maximumPower = '';
  public powerFilterError = '';
  public invalidPowerLimit: 'minimum' | 'maximum' | null = null;
  public appliedPowerRange: { minimum: number | null; maximum: number | null } | null = null;
  public selectedCharacter: Character | null = null;
  public recentSavedCharacter: Character | null = null;
  public message = '';
  public saveVersion = 0;
  public readonly pageSize = 20;
  public readonly filteredCharactersForBackup = (): readonly Character[] => this.filteredCharacters;
  get filteredBackupCount(): number { return this.characterProjection.characters.length; }
  private requestedPage = 1;
  @ViewChild(AddCharacterComponent) characterForm?: AddCharacterComponent;
  @ViewChild(ListComponent) characterList?: ListComponent;
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('pageSummary') pageSummary?: ElementRef<HTMLParagraphElement>;
  @ViewChild('minimumPowerInput') minimumPowerInput?: ElementRef<HTMLInputElement>;
  @ViewChild('maximumPowerInput') maximumPowerInput?: ElementRef<HTMLInputElement>;
  private focusAfterRender: { kind: 'form' } | { kind: 'page' } | { kind: 'list'; id?: string } | null = null;
  private focusRequest = 0;
  private destroyed = false;
  private readonly nameOrder = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  private cachedProjection: CharacterProjection | null = null;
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
  ngOnDestroy(): void { this.destroyed = true; this.cachedProjection = null; }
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
  onDiscardCharacterDraft(): void {
    if (!this.characterForm || (!this.characterForm.hasUnsavedChanges && !this.characterForm.submitted)) return;
    if (!this.confirmDiscardChanges()) return;
    this.saveVersion++;
    this.focusAfterRender = { kind: 'form' };
    this.message = this.selectedCharacter
      ? 'Se descartó el borrador y se restauraron los valores del personaje seleccionado. El equipo no se modificó.'
      : 'Se descartó el borrador. El equipo no se modificó.';
  }
  onQueryChange(query: string): void {
    this.query = query;
    this.requestedPage = 1;
  }
  onSortChange(sort: CharacterSort): void {
    this.sortBy = sort;
    this.requestedPage = 1;
  }
  onApplyPowerRange(): void {
    const parseLimit = (value: string): number | null | undefined => {
      const text = value.trim();
      if (!text) return null;
      if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) return undefined;
      return Number(text);
    };
    const minimum = parseLimit(this.minimumPower);
    const maximum = parseLimit(this.maximumPower);
    this.powerFilterError = '';
    this.invalidPowerLimit = null;
    if (minimum === undefined || maximum === undefined) {
      this.powerFilterError = 'Usa números enteros de 0 a 9007199254740991, o deja el límite vacío.';
      this.invalidPowerLimit = minimum === undefined ? 'minimum' : 'maximum';
    } else if (minimum !== null && maximum !== null && minimum > maximum) {
      this.powerFilterError = 'El poder máximo debe ser igual o mayor que el mínimo.';
      this.invalidPowerLimit = 'maximum';
    } else {
      this.appliedPowerRange = minimum === null && maximum === null ? null : { minimum, maximum };
      this.requestedPage = 1;
      this.focusAfterRender = { kind: 'page' };
      return;
    }
    const input = this.invalidPowerLimit === 'minimum' ? this.minimumPowerInput : this.maximumPowerInput;
    input?.nativeElement.focus();
  }
  onClearPowerRange(): void {
    this.minimumPower = '';
    this.maximumPower = '';
    this.appliedPowerRange = null;
    this.powerFilterError = '';
    this.invalidPowerLimit = null;
    this.requestedPage = 1;
    this.focusAfterRender = { kind: 'page' };
  }
  private matchesPowerRange(character: Character): boolean {
    const range = this.appliedPowerRange;
    return !range || ((range.minimum === null || character.power >= range.minimum)
      && (range.maximum === null || character.power <= range.maximum));
  }
  get listView(): { characters: Character[]; total: number; matches: number; page: number; pages: number; pageOptions: number[]; first: number; last: number } {
    const projection = this.characterProjection;
    const matches = projection.characters;
    const pages = Math.max(1, Math.ceil(matches.length / this.pageSize));
    const page = Math.min(this.requestedPage, pages);
    const offset = (page - 1) * this.pageSize;
    return {
      characters: matches.slice(offset, offset + this.pageSize).map(character => ({ ...character })),
      total: projection.total,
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
    const index = this.characterProjection.characters.findIndex(character => character.id === id);
    if (index >= 0) this.requestedPage = Math.floor(index / this.pageSize) + 1;
    this.focusAfterRender = { kind: 'list', id };
  }
  get characters(): Character[] { return this.dbzService.characters; }
  get filteredCharacters(): Character[] {
    return this.characterProjection.characters.map(character => ({ ...character }));
  }
  private get characterProjection(): CharacterProjection {
    const revision = this.dbzService.charactersRevision;
    const minimum = this.appliedPowerRange?.minimum ?? null;
    const maximum = this.appliedPowerRange?.maximum ?? null;
    const cached = this.cachedProjection;
    if (cached && cached.revision === revision && cached.query === this.query && cached.sortBy === this.sortBy
      && cached.minimum === minimum && cached.maximum === maximum) return cached;
    const matchesName = createCharacterNameMatcher(this.query);
    const team = this.characters;
    const characters = team.filter(c => matchesName(c.name) && this.matchesPowerRange(c));
    switch (this.sortBy) {
      case 'name-asc': characters.sort((a, b) => this.nameOrder.compare(a.name, b.name)); break;
      case 'name-desc': characters.sort((a, b) => this.nameOrder.compare(b.name, a.name)); break;
      case 'power-asc': characters.sort((a, b) => a.power - b.power); break;
      case 'power-desc': characters.sort((a, b) => b.power - a.power); break;
    }
    const projection = { revision, query: this.query, sortBy: this.sortBy, minimum, maximum,
      total: team.length, characters };
    this.cachedProjection = projection;
    return projection;
  }
  get storageWarning(): string { return this.dbzService.storageWarning; }
  get hasPendingSave(): boolean { return this.dbzService.hasPendingSave; }
  onRetrySave(): void {
    this.message = this.dbzService.retrySave()
      ? 'El equipo pendiente se guardó en este navegador.'
      : 'No se pudo guardar el equipo pendiente. Revisa el aviso de almacenamiento.';
  }
  get storageConflict(): boolean { return this.dbzService.storageConflict; }
  get unreadableStorage(): boolean { return this.dbzService.unreadableStorage; }
  onDownloadUnreadableStorage(): void {
    const text = this.dbzService.unreadableStoredText;
    if (text === null) return;
    let url: string | undefined;
    try {
      url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'dbz-contenido-original.txt';
      document.body.appendChild(anchor);
      try { anchor.click(); } finally { anchor.remove(); }
      this.message = 'Se solicitó la descarga del contenido original. Comprueba que el archivo se guardó antes de reemplazarlo.';
    } catch {
      this.message = 'No se pudo descargar el contenido original. Se conserva en el navegador.';
    } finally {
      if (url) {
        const objectUrl = url;
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    }
  }
  onReplaceUnreadableStorage(): void {
    if (!this.unreadableStorage) return;
    if (!window.confirm('Esta acción reemplazará el contenido ilegible guardado por los personajes de ejemplo que se muestran. Descarga primero el contenido original si necesitas recuperarlo. ¿Quieres reemplazarlo?')) return;
    if (!this.dbzService.replaceUnreadableStorage()) {
      this.message = 'No se pudo reemplazar el contenido. Revisa el aviso de almacenamiento.';
      return;
    }
    this.message = 'Se guardaron los personajes de ejemplo. Ya puedes modificar el equipo.';
    this.focusAfterRender = { kind: 'page' };
  }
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
    this.recentSavedCharacter = null;
    this.saveVersion++;
    this.requestedPage = 1;
    this.focusAfterRender = { kind: 'list' };
    this.message = 'Se cargó la versión guardada. El formulario y el historial de eliminaciones se reiniciaron.';
  }
  get undoCount(): number { return this.dbzService.undoCount; }
  onDeleteCharacter(id: string): void {
    if (this.selectedCharacter?.id === id && !this.confirmDiscardChanges()) return;
    if (!this.dbzService.deleteCharacterById(id)) return;
    if (this.recentSavedCharacter?.id === id) this.recentSavedCharacter = null;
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
    if (!createCharacterNameMatcher(this.query)(restored.name) || !this.matchesPowerRange(restored)) {
      this.message += ' Cambia la búsqueda o el rango de poder para verlo en el listado.';
    }
  }
  onUndoAllDeletions(): void {
    const restored = this.dbzService.undoAllDeletions();
    if (!restored.length) return;
    const matchesName = createCharacterNameMatcher(this.query);
    const visible = restored.filter(character => matchesName(character.name) && this.matchesPowerRange(character));
    this.returnToCharacter(visible[0]?.id);
    this.message = 'Se restauraron ' + restored.length + ' personajes del historial de eliminaciones.';
    if (visible.length < restored.length) this.message += ' Algunos quedan ocultos por la búsqueda o el rango de poder.';
  }
  onNewCharacter(c: Character): void {
    if (this.dbzService.addCharacter(c)) {
      const characters = this.characters;
      this.recentSavedCharacter = characters[characters.length - 1];
      this.saveVersion++;
      this.message = 'Personaje agregado.';
    }
  }
  onUpdateCharacter(c: Character): void {
    if (this.dbzService.updateCharacter(c)) {
      this.recentSavedCharacter = { ...c, name: c.name.trim() };
      this.selectedCharacter = null;
      this.saveVersion++;
      this.returnToCharacter(c.id);
      this.message = 'Cambios guardados.';
    }
  }
  onRevealSavedCharacter(): void {
    const character = this.characters.find(item => item.id === this.recentSavedCharacter?.id);
    if (!character) {
      this.recentSavedCharacter = null;
      return;
    }
    this.query = '';
    this.onClearPowerRange();
    this.returnToCharacter(character.id);
    this.message = 'Mostrando a ' + character.name + '. Se quitaron la búsqueda y el rango de poder.';
  }
}
