import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DbzModule } from '../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { MainPageComponent } from './main-page.component';
import { CharacterBackupService } from '../services/character-backup.service';

describe('Character manager user flows', () => {
  let fixture: ComponentFixture<MainPageComponent>;
  let root: HTMLElement;
  beforeEach(async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    await TestBed.configureTestingModule({ imports: [DbzModule] }).compileComponents();
    fixture = TestBed.createComponent(MainPageComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));
  async function input(selector: string, value: string): Promise<void> {
    const element = root.querySelector(selector) as HTMLInputElement;
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function submit(): Promise<void> {
    root.querySelector('dbz-add-character form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function sort(value: string): Promise<void> {
    const select = root.querySelector('#character-sort') as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function applyPowerRange(minimum: string, maximum: string): Promise<void> {
    await input('#minimum-power', minimum);
    await input('#maximum-power', maximum);
    root.querySelector('#power-filter')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  function names(): (string | null)[] {
    return Array.from(root.querySelectorAll('dbz-list li strong')).map(element => element.textContent);
  }
  function seedTeam(count: number): void {
    const service = TestBed.inject(DbzService);
    service.characters.forEach(character => service.deleteCharacterById(character.id!));
    if (count) service.addCharacters(Array.from({ length: count }, (_, index) => ({
      name: 'Personaje ' + String(index + 1).padStart(3, '0'), power: index + 1
    })));
    fixture.detectChanges();
  }

  it('does not reread ten thousand saved characters while typing a draft or paging through unchanged results', async () => {
    seedTeam(10000);
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    const read = spyOnProperty(TestBed.inject(DbzService), 'characters', 'get').and.callThrough();
    await input('#character-name', 'Borrador sin guardar');
    fixture.componentInstance.goToPage(500);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(names().length).toBe(20);
    expect(names()[0]).toBe('Personaje 9981');
    expect(root.querySelector('#page-summary')?.textContent).toContain('Mostrando 9981 a 10000 de 10000');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador sin guardar');
    expect(read).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('refreshes results once per search, sort or applied range while ignoring unsubmitted and invalid limits', async () => {
    const read = spyOnProperty(TestBed.inject(DbzService), 'characters', 'get').and.callThrough();
    await input('#character-search', 'go');
    expect(names()).toEqual(['Goku']);
    expect(read.calls.count()).toBe(1);
    await sort('power-desc');
    expect(read.calls.count()).toBe(2);
    await applyPowerRange('8000', '10000');
    expect(names()).toEqual(['Goku']);
    expect(read.calls.count()).toBe(3);
    await applyPowerRange('20000', '10000');
    expect(names()).toEqual(['Goku']);
    expect(read.calls.count()).toBe(3);
    await input('#character-search', '');
    expect(read.calls.count()).toBe(4);
    fixture.componentInstance.onClearPowerRange();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(names()).toEqual(['Goku', 'Vegeta', 'Krillin']);
    expect(read.calls.count()).toBe(5);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('refreshes the sorted view after team changes, imports, undo and explicit reload', async () => {
    const dbz = TestBed.inject(DbzService);
    await sort('power-desc');
    const expectNames = (expected: string[]) => {
      fixture.detectChanges();
      expect(names()).toEqual(expected);
      expect(fixture.componentInstance.listView.total).toBe(expected.length);
    };
    dbz.addCharacter({ name: 'Bulma', power: 10000 });
    expectNames(['Bulma', 'Goku', 'Vegeta', 'Krillin']);
    const bulma = dbz.characters.find(character => character.name === 'Bulma')!;
    dbz.updateCharacter({ ...bulma, power: 1 });
    expectNames(['Goku', 'Vegeta', 'Krillin', 'Bulma']);
    const goku = dbz.characters.find(character => character.name === 'Goku')!;
    const vegeta = dbz.characters.find(character => character.name === 'Vegeta')!;
    dbz.deleteCharacterById(goku.id!);
    dbz.deleteCharacterById(vegeta.id!);
    expectNames(['Krillin', 'Bulma']);
    dbz.undoLastDeletion();
    expectNames(['Vegeta', 'Krillin', 'Bulma']);
    dbz.undoAllDeletions();
    expectNames(['Goku', 'Vegeta', 'Krillin', 'Bulma']);
    TestBed.inject(CharacterBackupService).restore([{ name: 'Gohan', power: 20000 }]);
    expectNames(['Gohan', 'Goku', 'Vegeta', 'Krillin', 'Bulma']);
    localStorage.setItem(CHARACTER_STORAGE_KEY, '[{"id":"new","name":"Bulma","power":0}]');
    dbz.checkForExternalChanges();
    fixture.componentInstance.onReloadStoredCharacters();
    expectNames(['Bulma']);
  });

  it('does not let consumers mutate the cached results or the saved team through public snapshots', () => {
    const component = fixture.componentInstance;
    const original = TestBed.inject(DbzService).characters;
    const filtered = component.filteredCharacters;
    filtered[0].name = 'Changed outside';
    filtered.splice(1);
    const view = component.listView;
    view.characters[0].power = 42;
    view.characters.splice(0);
    expect(component.filteredCharacters).toEqual(original);
    expect(component.listView.characters).toEqual(original);
    fixture.detectChanges();
    expect(names()).toEqual(original.map(character => character.name));
    expect(TestBed.inject(DbzService).characters).toEqual(original);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('shows session-only changes immediately and keeps unchanged results after rejected edits or save retries', () => {
    const dbz = TestBed.inject(DbzService);
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    dbz.addCharacter({ name: 'Bulma', power: 0 });
    fixture.detectChanges();
    expect(names()).toEqual(['Krillin', 'Goku', 'Vegeta', 'Bulma']);
    expect(dbz.hasPendingSave).toBeTrue();
    const read = spyOnProperty(dbz, 'characters', 'get').and.callThrough();
    expect(dbz.updateCharacter({ id: 'missing', name: 'Gohan', power: 1 })).toBeFalse();
    write.and.callThrough();
    expect(dbz.retrySave()).toBeTrue();
    fixture.detectChanges();
    expect(names()).toEqual(['Krillin', 'Goku', 'Vegeta', 'Bulma']);
    expect(read).not.toHaveBeenCalled();
    expect(new DbzService().characters.some(character => character.name === 'Bulma')).toBeTrue();
  });
  async function page(direction: 'next' | 'previous'): Promise<void> {
    (root.querySelector('#' + direction + '-page') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function jumpToPage(number: number): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    const select = root.querySelector('#character-page') as HTMLSelectElement;
    select.value = Array.from(select.options).find(option => option.textContent?.trim() === String(number))!.value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function pageEdge(edge: 'first' | 'last'): Promise<void> {
    (root.querySelector('#' + edge + '-page') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  it('jumps directly to a selected page and the boundaries without changing saved data', async () => {
    seedTeam(85);
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    expect((root.querySelector('#first-page') as HTMLButtonElement).disabled).toBeTrue();
    await jumpToPage(4);
    expect(names()[0]).toBe('Personaje 061');
    expect(names().length).toBe(20);
    expect(root.querySelector('#page-summary')?.textContent).toContain('Mostrando 61 a 80 de 85');
    expect(document.activeElement).toBe(root.querySelector('#page-summary'));
    await pageEdge('last');
    expect(names()).toEqual(['Personaje 081', 'Personaje 082', 'Personaje 083', 'Personaje 084', 'Personaje 085']);
    expect((root.querySelector('#last-page') as HTMLButtonElement).disabled).toBeTrue();
    expect((root.querySelector('#next-page') as HTMLButtonElement).disabled).toBeTrue();
    expect((root.querySelector('#character-page') as HTMLSelectElement).selectedOptions[0].textContent?.trim()).toBe('5');
    await pageEdge('first');
    expect(names()[0]).toBe('Personaje 001');
    expect((root.querySelector('#previous-page') as HTMLButtonElement).disabled).toBeTrue();
    expect((root.querySelector('#first-page') as HTMLButtonElement).disabled).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('keeps direct navigation in sync with filtered and sorted results and hides it for one page', async () => {
    seedTeam(101);
    await jumpToPage(6);
    await sort('power-desc');
    expect(fixture.componentInstance.listView.page).toBe(1);
    await jumpToPage(3);
    expect(names()[0]).toBe('Personaje 061');
    await input('#character-search', 'Personaje 1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const select = root.querySelector('#character-page') as HTMLSelectElement;
    expect(select.options.length).toBe(2);
    expect(select.selectedOptions[0].textContent?.trim()).toBe('1');
    await pageEdge('last');
    expect(names()[0]).toBe('Personaje 001');
    expect(fixture.componentInstance.query).toBe('Personaje 1');
    expect(fixture.componentInstance.sortBy).toBe('power-desc');
    await input('#character-search', 'Personaje 101');
    fixture.detectChanges();
    expect(root.querySelector('#character-page')).toBeNull();
    expect(root.querySelector('#first-page')).toBeNull();
    expect(root.querySelector('#last-page')).toBeNull();
    expect(names()).toEqual(['Personaje 101']);
    await input('#character-search', 'No existe');
    fixture.detectChanges();
    expect(root.querySelector('#character-page')).toBeNull();
    expect(names()).toEqual([]);
  });

  it('updates page choices after deletion and undo at the end of the team', async () => {
    seedTeam(41);
    await pageEdge('last');
    (root.querySelector('[aria-label="Eliminar a Personaje 041"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    let select = root.querySelector('#character-page') as HTMLSelectElement;
    expect(select.options.length).toBe(2);
    expect(select.selectedOptions[0].textContent?.trim()).toBe('2');
    expect(names().length).toBe(20);
    const undo = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Deshacer última eliminación')!;
    undo.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    select = root.querySelector('#character-page') as HTMLSelectElement;
    expect(select.options.length).toBe(3);
    expect(select.selectedOptions[0].textContent?.trim()).toBe('3');
    expect(names()).toEqual(['Personaje 041']);
  });

  it('preserves an edited draft while jumping directly and moving to the page boundaries', async () => {
    seedTeam(61);
    (root.querySelector('[aria-label="Editar a Personaje 001"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Borrador pendiente');
    await input('#character-power', '42');
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    await jumpToPage(3);
    await pageEdge('last');
    await pageEdge('first');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador pendiente');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('42');
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Personaje 001');
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeTrue();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('searches accented names by unordered words across sorted pages without changing names or a draft', async () => {
    seedTeam(45);
    const service = TestBed.inject(DbzService);
    service.characters.forEach(character => service.updateCharacter({
      ...character, name: character.name.replace('Personaje', 'Guardián Gokú')
    }));
    fixture.detectChanges();
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    await input('#character-name', 'Borrador pendiente');
    await input('#character-search', ' GOKU   guardian ');
    await sort('power-desc');
    expect(fixture.componentInstance.listView.matches).toBe(45);
    await jumpToPage(3);
    expect(names()).toEqual(['Guardián Gokú 005', 'Guardián Gokú 004', 'Guardián Gokú 003', 'Guardián Gokú 002', 'Guardián Gokú 001']);
    await input('#character-search', '045 guardian goku');
    fixture.detectChanges();
    expect(names()).toEqual(['Guardián Gokú 045']);
    expect(fixture.componentInstance.listView.page).toBe(1);
    expect(root.querySelector('#character-search')?.getAttribute('aria-describedby')).toBe('search-help');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador pendiente');
    expect(window.confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('returns focus to an edited match with the new search rules and to search when the name stops matching', async () => {
    TestBed.inject(DbzService).addCharacter({ name: 'José del Río', power: 10 });
    await input('#character-search', 'rio jose');
    fixture.detectChanges();
    (root.querySelector('[aria-label="Editar a José del Río"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '42');
    await submit();
    expect(names()).toEqual(['José del Río']);
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a José del Río"]'));
    (root.querySelector('[aria-label="Editar a José del Río"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'José de la Montaña');
    await submit();
    expect(names()).toEqual([]);
    expect(document.activeElement).toBe(root.querySelector('#character-search'));
    expect(new DbzService().characters.some(c => c.name === 'José de la Montaña')).toBeTrue();
  });

  it('restores an accented search match without incorrectly reporting that it is hidden', async () => {
    TestBed.inject(DbzService).addCharacter({ name: 'José del Río', power: 10 });
    await input('#character-search', 'rio jose');
    fixture.detectChanges();
    (root.querySelector('[aria-label="Eliminar a José del Río"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const undo = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Deshacer última eliminación')!;
    undo.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toEqual(['José del Río']);
    expect(fixture.componentInstance.message).toBe('Se restauró José del Río.');
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a José del Río"]'));
    expect(fixture.componentInstance.query).toBe('rio jose');
  });

  function createPendingStorageConflict() {
    const service = TestBed.inject(DbzService);
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    service.addCharacter({ name: 'Trunks', power: 100 });
    service.deleteCharacterById(service.characters[0].id!);
    const team = service.characters;
    write.and.callThrough();
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    service.checkForExternalChanges();
    fixture.detectChanges();
    return { stored: localStorage.getItem(CHARACTER_STORAGE_KEY), team };
  }

  it('protects a pending team with a clean form until replacing it is explicitly confirmed', async () => {
    const { stored, team } = createPendingStorageConflict();
    const service = TestBed.inject(DbzService);
    (window.confirm as jasmine.Spy).and.returnValue(false);
    const reload = root.querySelector('#reload-stored-characters') as HTMLButtonElement;
    reload.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    const warning = (window.confirm as jasmine.Spy).calls.mostRecent().args[0];
    expect(warning).toContain('cambios del equipo');
    expect(warning).toContain('copia JSON');
    expect(warning).not.toContain('borrador');
    expect(service.characters).toEqual(team);
    expect(service.undoCount).toBe(1);
    expect(service.hasPendingSave).toBeTrue();
    expect(service.storageConflict).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    expect(document.activeElement).toBe(root.querySelector('#page-summary'));
    expect(TestBed.inject(CharacterBackupService).parse(TestBed.inject(CharacterBackupService).serialize()).some(c => c.name === 'Trunks')).toBeTrue();
    (window.confirm as jasmine.Spy).and.returnValue(true);
    reload.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toContain('Bulma');
    expect(names()).not.toContain('Trunks');
    expect(service.undoCount).toBe(0);
    expect(service.hasPendingSave).toBeFalse();
    expect(service.storageConflict).toBeFalse();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('uses one warning for both a pending team and an invalid form draft and preserves both on cancel', async () => {
    const { team } = createPendingStorageConflict();
    await input('#character-name', 'Borrador de Gohan');
    await input('#character-power', '0.5');
    (window.confirm as jasmine.Spy).and.returnValue(false);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    const warning = (window.confirm as jasmine.Spy).calls.mostRecent().args[0];
    expect(warning).toContain('cambios del equipo');
    expect(warning).toContain('borrador sin guardar');
    expect(TestBed.inject(DbzService).characters).toEqual(team);
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador de Gohan');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('0.5');
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
    (window.confirm as jasmine.Spy).and.returnValue(true);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('');
    expect(fixture.componentInstance.hasPendingSave).toBeFalse();
  });

  it('keeps pending data, the form and undo history when an approved reload fails', async () => {
    const { stored, team } = createPendingStorageConflict();
    await input('#character-name', 'Borrador pendiente');
    localStorage.setItem(CHARACTER_STORAGE_KEY, 'broken JSON');
    const version = fixture.componentInstance.saveVersion;
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const service = TestBed.inject(DbzService);
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(service.characters).toEqual(team);
    expect(service.hasPendingSave).toBeTrue();
    expect(service.storageConflict).toBeTrue();
    expect(service.undoCount).toBe(1);
    expect(service.storageWarning).toContain('No se pudo cargar');
    expect(fixture.componentInstance.saveVersion).toBe(version);
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador pendiente');
    localStorage.setItem(CHARACTER_STORAGE_KEY, stored!);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(service.hasPendingSave).toBeFalse();
    expect(service.undoCount).toBe(0);
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
  });

  it('does not ask to discard a saved team or pending data while merely editing and cancelling a clean form', async () => {
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    const service = TestBed.inject(DbzService);
    service.addCharacter({ name: 'Trunks', power: 100 });
    fixture.detectChanges();
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const cancel = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(service.hasPendingSave).toBeTrue();
    write.and.callThrough();
    (root.querySelector('#retry-save') as HTMLButtonElement).click();
    fixture.detectChanges();
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    service.checkForExternalChanges();
    fixture.detectChanges();
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(names()).toContain('Trunks');
    expect(names()).toContain('Bulma');
  });

  it('combines inclusive power limits with search, sorting and whole-team pagination without changing saved data', async () => {
    seedTeam(85);
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    await input('#character-search', 'personaje');
    await sort('power-desc');
    await jumpToPage(4);
    await applyPowerRange('21', '65');
    expect(fixture.componentInstance.listView.matches).toBe(45);
    expect(fixture.componentInstance.listView.page).toBe(1);
    expect(names()[0]).toBe('Personaje 065');
    expect(names().length).toBe(20);
    expect(document.activeElement).toBe(root.querySelector('#page-summary'));
    await pageEdge('last');
    expect(names()).toEqual(['Personaje 025', 'Personaje 024', 'Personaje 023', 'Personaje 022', 'Personaje 021']);
    expect(root.querySelector('#applied-power-range')?.textContent).toContain('desde 21 hasta 65');
    expect(TestBed.inject(CharacterBackupService).parse(TestBed.inject(CharacterBackupService).serialize()).length).toBe(85);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('supports zero, exact values, either open limit and the largest safe integer', async () => {
    const service = TestBed.inject(DbzService);
    service.addCharacters([{ name: 'Bulma', power: 0 }, { name: 'Máximo', power: Number.MAX_SAFE_INTEGER }]);
    fixture.detectChanges();
    await applyPowerRange('0', '0');
    expect(names()).toEqual(['Bulma']);
    await applyPowerRange('', '0');
    expect(names()).toEqual(['Bulma']);
    await applyPowerRange(String(Number.MAX_SAFE_INTEGER), '');
    expect(names()).toEqual(['Máximo']);
    await applyPowerRange(' 07500 ', '07500');
    expect(names()).toEqual(['Vegeta']);
    await applyPowerRange('', '');
    expect(names().length).toBe(5);
    expect(root.querySelector('#applied-power-range')?.textContent).toContain('Sin filtro de poder');
  });

  it('rejects invalid limits while preserving the applied range and focusing the invalid field', async () => {
    await applyPowerRange('5000', '10000');
    const original = names();
    for (const value of ['-1', '1.5', '1e3', 'Infinity', 'abc', '9007199254740992']) {
      await applyPowerRange(value, '10000');
      expect(names()).withContext(value).toEqual(original);
      expect(root.querySelector('#power-filter-error')?.textContent).toContain('Se conserva el rango');
      expect(root.querySelector('#minimum-power')?.getAttribute('aria-invalid')).toBe('true');
      expect(root.querySelector('#minimum-power')?.getAttribute('aria-describedby')).toContain('power-filter-error');
      expect(document.activeElement).toBe(root.querySelector('#minimum-power'));
      expect((root.querySelector('#minimum-power') as HTMLInputElement).value).toBe(value);
    }
    await applyPowerRange('5000', '-1');
    expect(names()).toEqual(original);
    expect(document.activeElement).toBe(root.querySelector('#maximum-power'));
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('keeps the previous range for reversed limits and applies corrected limits only on submit', async () => {
    await applyPowerRange('5000', '10000');
    await input('#minimum-power', '10000');
    await input('#maximum-power', '5000');
    expect(names()).toEqual(['Goku', 'Vegeta']);
    root.querySelector('#power-filter')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toEqual(['Goku', 'Vegeta']);
    expect(root.querySelector('#power-filter-error')?.textContent).toContain('igual o mayor');
    expect(document.activeElement).toBe(root.querySelector('#maximum-power'));
    await applyPowerRange('10000', '10000');
    expect(root.querySelector('#power-filter-error')).toBeNull();
    expect(names()).toEqual([]);
    expect(fixture.componentInstance.listView.matches).toBe(0);
    expect(root.querySelector('#page-summary')?.textContent).toContain('Mostrando 0 a 0 de 0');
  });

  it('clears only the power range while preserving search, order and an edited draft', async () => {
    seedTeam(41);
    (root.querySelector('[aria-label="Editar a Personaje 001"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Borrador pendiente');
    await input('#character-search', 'personaje');
    await sort('power-desc');
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    await applyPowerRange('21', '41');
    await pageEdge('last');
    (root.querySelector('#clear-power-filter') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.listView.page).toBe(1);
    expect(fixture.componentInstance.listView.matches).toBe(41);
    expect(fixture.componentInstance.query).toBe('personaje');
    expect(fixture.componentInstance.sortBy).toBe('power-desc');
    expect((root.querySelector('#minimum-power') as HTMLInputElement).value).toBe('');
    expect((root.querySelector('#maximum-power') as HTMLInputElement).value).toBe('');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador pendiente');
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Personaje 001');
    expect(window.confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('saves an edited character outside the applied power range and returns focus to search', async () => {
    TestBed.inject(DbzService).addCharacter({ name: 'Bulma', power: 10 });
    fixture.detectChanges();
    await applyPowerRange('0', '10');
    (root.querySelector('[aria-label="Editar a Bulma"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '11');
    await submit();
    expect(names()).toEqual([]);
    expect(document.activeElement).toBe(root.querySelector('#character-search'));
    expect(new DbzService().characters.find(c => c.name === 'Bulma')?.power).toBe(11);
  });

  it('restores a character outside the power range and explains how to reveal it', async () => {
    TestBed.inject(DbzService).addCharacter({ name: 'Bulma', power: 10 });
    fixture.detectChanges();
    await applyPowerRange('0', '10');
    (root.querySelector('[aria-label="Eliminar a Bulma"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await applyPowerRange('20', '30');
    const undo = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Deshacer última eliminación')!;
    undo.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toEqual([]);
    expect(fixture.componentInstance.message).toContain('rango de poder');
    expect(document.activeElement).toBe(root.querySelector('#character-search'));
    expect(new DbzService().characters.some(c => c.name === 'Bulma')).toBeTrue();
    (root.querySelector('#clear-power-filter') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toContain('Bulma');
  });

  it('reveals a newly added character hidden by filters on its correct sorted page without writing data', async () => {
    expect(root.querySelector('#reveal-saved-character')).toBeNull();
    seedTeam(85);
    await sort('power-asc');
    await input('#character-search', 'No coincide');
    await applyPowerRange('0', '10');
    await input('#character-name', 'Nuevo personaje');
    await input('#character-power', '100');
    await submit();
    expect(names()).toEqual([]);
    const reveal = root.querySelector('#reveal-saved-character') as HTMLButtonElement;
    expect(reveal.textContent).toContain('Mostrar a Nuevo personaje');
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    reveal.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.query).toBe('');
    expect(fixture.componentInstance.appliedPowerRange).toBeNull();
    expect((root.querySelector('#minimum-power') as HTMLInputElement).value).toBe('');
    expect((root.querySelector('#maximum-power') as HTMLInputElement).value).toBe('');
    expect(fixture.componentInstance.sortBy).toBe('power-asc');
    expect(fixture.componentInstance.listView.page).toBe(5);
    expect(names()).toContain('Nuevo personaje');
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Nuevo personaje"]'));
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('reveals an edited character outside the range while preserving another character draft', async () => {
    TestBed.inject(DbzService).addCharacter({ name: 'Bulma', power: 10 });
    fixture.detectChanges();
    await applyPowerRange('0', '10');
    (root.querySelector('[aria-label="Editar a Bulma"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '11');
    await submit();
    expect(names()).toEqual([]);
    await input('#character-name', 'Borrador de Trunks');
    await input('#character-power', '0.5');
    await input('#minimum-power', '-1');
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    (root.querySelector('#reveal-saved-character') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(names()).toContain('Bulma');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador de Trunks');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('0.5');
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeTrue();
    expect(fixture.componentInstance.selectedCharacter).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Bulma"]'));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('keeps the previous saved shortcut after a rejected save and allows revealing it during a conflict', async () => {
    await input('#character-name', 'Bulma');
    await submit();
    new DbzService().addCharacter({ name: 'Gohan', power: 10 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    await input('#character-name', 'Trunks');
    await submit();
    expect(fixture.componentInstance.storageConflict).toBeTrue();
    expect(root.querySelector('#reveal-saved-character')?.textContent).toContain('Bulma');
    expect(root.querySelector('#reveal-saved-character')?.textContent).not.toContain('Trunks');
    await input('#character-search', 'No coincide');
    (root.querySelector('#reveal-saved-character') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toContain('Bulma');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Trunks');
    expect(fixture.componentInstance.storageConflict).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('removes the shortcut when that character is deleted but keeps it on unrelated deletions', async () => {
    await input('#character-name', 'Bulma');
    await submit();
    (root.querySelector('[aria-label="Eliminar a Krillin"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('#reveal-saved-character')?.textContent).toContain('Bulma');
    (root.querySelector('[aria-label="Eliminar a Bulma"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('#reveal-saved-character')).toBeNull();
    const undo = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Deshacer última eliminación')!;
    undo.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).toContain('Bulma');
    expect(root.querySelector('#reveal-saved-character')).toBeNull();
  });

  it('retains the shortcut after a failed reload and removes it after loading another version', async () => {
    await input('#character-name', 'Bulma');
    await submit();
    new DbzService().addCharacter({ name: 'Gohan', power: 10 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    TestBed.inject(DbzService).checkForExternalChanges();
    fixture.detectChanges();
    localStorage.setItem(CHARACTER_STORAGE_KEY, 'broken');
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('#reveal-saved-character')?.textContent).toContain('Bulma');
    localStorage.setItem(CHARACTER_STORAGE_KEY, stored!);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('#reveal-saved-character')).toBeNull();
    expect(names()).toContain('Gohan');
  });

  it('recovers all available deletions from the button while preserving a character draft', async () => {
    const button = root.querySelector('#undo-all-deletions') as HTMLButtonElement;
    expect(button.disabled).toBeTrue();
    const original = TestBed.inject(DbzService).characters;
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (root.querySelector('[aria-label="Eliminar a Krillin"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await input('#character-name', 'Borrador de Bulma');
    await input('#character-power', '0.5');
    expect(button.disabled).toBeFalse();
    expect(button.textContent).toContain('Recuperar todas (2)');
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(TestBed.inject(DbzService).characters).toEqual(original);
    expect(names()).toEqual(['Krillin', 'Goku', 'Vegeta']);
    expect(fixture.componentInstance.message).toContain('Se restauraron 2 personajes');
    expect(button.disabled).toBeTrue();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador de Bulma');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('0.5');
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Krillin"]'));
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('keeps filters and order, reveals a matching restored character and explains hidden recoveries', async () => {
    seedTeam(61);
    const service = TestBed.inject(DbzService);
    service.reloadFromStorage();
    const team = service.characters;
    service.deleteCharacterById(team[60].id!);
    service.deleteCharacterById(team[0].id!);
    fixture.detectChanges();
    await input('#character-search', 'personaje');
    await sort('power-asc');
    await applyPowerRange('20', '61');
    (root.querySelector('#undo-all-deletions') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(service.characters).toEqual(team);
    expect(fixture.componentInstance.query).toBe('personaje');
    expect(fixture.componentInstance.sortBy).toBe('power-asc');
    expect(fixture.componentInstance.appliedPowerRange).toEqual({ minimum: 20, maximum: 61 });
    expect(fixture.componentInstance.listView.page).toBe(3);
    expect(names()).toContain('Personaje 061');
    expect(names()).not.toContain('Personaje 001');
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Personaje 061"]'));
    expect(fixture.componentInstance.message).toContain('Algunos quedan ocultos');
  });

  it('preserves the entire recovery history if another tab changes before the batch button is clicked', async () => {
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (root.querySelector('[aria-label="Eliminar a Krillin"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const team = TestBed.inject(DbzService).characters;
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    const button = root.querySelector('#undo-all-deletions') as HTMLButtonElement;
    expect(button.disabled).toBeFalse();
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.storageConflict).toBeTrue();
    expect(fixture.componentInstance.undoCount).toBe(2);
    expect(TestBed.inject(DbzService).characters).toEqual(team);
    expect(button.disabled).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('adds, searches, edits and deletes through the rendered controls', async () => {
    await input('#character-name', 'Bulma');
    await input('#character-power', '0');
    await submit();
    expect(root.querySelectorAll('li').length).toBe(4);
    await input('#character-search', '  BULMA ');
    expect(root.querySelectorAll('li').length).toBe(1);
    (root.querySelector('[aria-label="Editar a Bulma"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '25');
    await submit();
    expect(root.querySelector('li')!.textContent).toContain('25');
    (root.querySelector('[aria-label="Eliminar a Bulma"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('li').length).toBe(0);
    expect(root.textContent).toContain('No hay personajes para mostrar');
  });
  it('shows validation feedback and preserves the collection', async () => {
    await input('#character-name', '   ');
    await input('#character-power', '-2');
    await submit();
    expect(root.querySelector('#character-error')?.getAttribute('role')).toBe('alert');
    expect(root.querySelectorAll('li').length).toBe(3);
  });
  it('cancels editing without modifying the original character', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Modified');
    const cancel = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Cancelar'))!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.characters.some(c => c.name === 'Goku')).toBeTrue();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('');
  });

  it('enables undo after deletion and restores the rendered list', () => {
    const undo = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Deshacer última eliminación'))!;
    expect(undo.disabled).toBeTrue();
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('dbz-list li').length).toBe(2);
    expect(undo.disabled).toBeFalse();
    undo.click();
    fixture.detectChanges();
    const rows = root.querySelectorAll('dbz-list li');
    expect(rows.length).toBe(3);
    expect(rows[1].textContent).toContain('Goku');
    expect(undo.disabled).toBeTrue();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Se restauró Goku.');
  });

  it('explains when a restored character is hidden by the current search', async () => {
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await input('#character-search', 'Vegeta');
    const undo = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Deshacer última eliminación'))!;
    undo.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('dbz-list li').length).toBe(1);
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Cambia la búsqueda');
    await input('#character-search', '');
    expect(root.querySelectorAll('dbz-list li').length).toBe(3);
  });

  it('sorts by name and numeric power in both directions through the dropdown', async () => {
    await sort('name-asc');
    expect(names()).toEqual(['Goku', 'Krillin', 'Vegeta']);
    await sort('name-desc');
    expect(names()).toEqual(['Vegeta', 'Krillin', 'Goku']);
    await sort('power-asc');
    expect(names()).toEqual(['Krillin', 'Vegeta', 'Goku']);
    await sort('power-desc');
    expect(names()).toEqual(['Goku', 'Vegeta', 'Krillin']);
  });

  it('combines search with sorting and handles an empty result', async () => {
    TestBed.inject(DbzService).addCharacters([{ name: 'Gohan', power: 500 }, { name: 'Bulma', power: 0 }]);
    await input('#character-search', '  GO ');
    await sort('power-desc');
    expect(names()).toEqual(['Goku', 'Gohan']);
    await input('#character-search', 'not found');
    expect(names()).toEqual([]);
    expect(root.textContent).toContain('No hay personajes para mostrar');
    await input('#character-search', '');
    expect(names()).toEqual(['Goku', 'Vegeta', 'Krillin', 'Gohan', 'Bulma']);
  });

  it('restores the original order without modifying memory or saved data', async () => {
    const service = TestBed.inject(DbzService);
    service.addCharacter({ name: 'Bulma', power: 0 });
    const original = service.characters;
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    await sort('name-desc');
    expect(service.characters).toEqual(original);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    await sort('original');
    expect(names()).toEqual(original.map(c => c.name));
    expect(new DbzService().characters).toEqual(original);
  });

  it('uses Spanish name ordering, natural numbers and stable ties', async () => {
    const service = TestBed.inject(DbzService);
    service.characters.forEach(c => service.deleteCharacterById(c.id!));
    service.addCharacters([
      { name: 'bulma', power: 5 }, { name: 'Ángel', power: 5 },
      { name: 'Android 10', power: 5 }, { name: 'Android 2', power: 5 }
    ]);
    await sort('name-asc');
    expect(names()).toEqual(['Android 2', 'Android 10', 'Ángel', 'bulma']);
    await sort('power-desc');
    expect(names()).toEqual(['bulma', 'Ángel', 'Android 10', 'Android 2']);
  });

  it('reorders after editing and deletes by identity in a sorted list', async () => {
    await sort('power-desc');
    (root.querySelector('[aria-label="Editar a Krillin"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '10000');
    await submit();
    expect(names()[0]).toBe('Krillin');
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(names()).toEqual(['Krillin', 'Vegeta']);
    fixture.componentInstance.onUndoDeletion();
    fixture.detectChanges();
    expect(names()).toEqual(['Krillin', 'Goku', 'Vegeta']);
    await sort('original');
    expect(names()).toEqual(['Krillin', 'Goku', 'Vegeta']);
  });

  it('preserves a submitted draft when a late external change rejects saving', async () => {
    await input('#character-name', 'Trunks');
    await input('#character-power', '100');
    const otherTab = new DbzService();
    otherTab.addCharacter({ name: 'Bulma', power: 0 });
    await submit();
    expect(fixture.componentInstance.storageConflict).toBeTrue();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Trunks');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('100');
    expect((root.querySelector('dbz-add-character form button[type="submit"]') as HTMLButtonElement).disabled).toBeTrue();
    expect(root.querySelector('#conflict-heading')?.textContent).toContain('otra pestaña');
    expect(new DbzService().characters.some(c => c.name === 'Trunks')).toBeFalse();
    expect(new DbzService().characters.some(c => c.name === 'Bulma')).toBeTrue();
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.storageConflict).toBeFalse();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('');
    expect(names()).toContain('Bulma');
    await input('#character-name', 'Gohan');
    await input('#character-power', '10');
    await submit();
    expect(names()).toContain('Gohan');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('');
  });

  it('handles relevant storage events and ignores unrelated keys or session storage', () => {
    const otherTab = new DbzService();
    otherTab.addCharacter({ name: 'Bulma', power: 0 });
    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated', storageArea: localStorage }));
    window.dispatchEvent(new StorageEvent('storage', { key: CHARACTER_STORAGE_KEY, storageArea: sessionStorage }));
    fixture.detectChanges();
    expect(fixture.componentInstance.storageConflict).toBeFalse();
    window.dispatchEvent(new StorageEvent('storage', { key: CHARACTER_STORAGE_KEY, storageArea: localStorage }));
    fixture.detectChanges();
    expect(fixture.componentInstance.storageConflict).toBeTrue();
    expect((root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).disabled).toBeTrue();
    expect(root.querySelector('dbz-backup button')?.textContent).toContain('Descargar');
    expect((root.querySelector('dbz-backup button') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('preserves an edit draft when an external update blocks saving', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '999');
    const otherTab = new DbzService();
    otherTab.addCharacter({ name: 'Bulma', power: 0 });
    await submit();
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('999');
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Goku');
    expect(new DbzService().characters.find(c => c.name === 'Goku')?.power).toBe(9500);
  });

  it('moves focus into an edit form without stealing it during later renders', async () => {
    document.body.appendChild(root);
    const edit = root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement;
    edit.focus();
    edit.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
    const power = root.querySelector('#character-power') as HTMLInputElement;
    power.focus();
    await input('#character-power', '123');
    fixture.detectChanges();
    expect(document.activeElement).toBe(power);
  });

  it('returns focus to the same character after cancelling in a reordered list', async () => {
    document.body.appendChild(root);
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Unsubmitted name');
    await sort('name-desc');
    const cancel = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Goku"]'));
    expect(names()).toEqual(['Vegeta', 'Krillin', 'Goku']);
  });

  it('returns focus by identity after a successful rename changes the sort order', async () => {
    document.body.appendChild(root);
    await sort('name-asc');
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Z Goku');
    await submit();
    expect(names()).toEqual(['Krillin', 'Vegeta', 'Z Goku']);
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Z Goku"]'));
  });

  it('focuses search when a saved rename no longer matches the filter', async () => {
    document.body.appendChild(root);
    await input('#character-search', 'Goku');
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Kakarot');
    await submit();
    expect(names()).toEqual([]);
    expect(document.activeElement).toBe(root.querySelector('#character-search'));
  });

  it('keeps focus in a rejected edit and returns to search on explicit reload', async () => {
    document.body.appendChild(root);
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const power = root.querySelector('#character-power') as HTMLInputElement;
    power.focus();
    await input('#character-power', '999');
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    await submit();
    expect(document.activeElement).toBe(power);
    expect(power.value).toBe('999');
    const reload = root.querySelector('#reload-stored-characters') as HTMLButtonElement;
    reload.focus();
    reload.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('#character-search'));
  });

  it('visits all pages without gaps, duplicate rows or changes to saved data', async () => {
    seedTeam(41);
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    expect(names().length).toBe(20);
    expect((root.querySelector('#previous-page') as HTMLButtonElement).disabled).toBeTrue();
    expect(root.querySelector('#page-summary')?.textContent).toContain('Mostrando 1 a 20 de 41');
    const visited = [...names()];
    await page('next');
    visited.push(...names());
    expect(root.querySelector('#page-summary')?.textContent).toContain('Mostrando 21 a 40 de 41');
    expect(document.activeElement).toBe(root.querySelector('#page-summary'));
    await page('next');
    visited.push(...names());
    expect(names()).toEqual(['Personaje 041']);
    expect((root.querySelector('#next-page') as HTMLButtonElement).disabled).toBeTrue();
    expect(visited.length).toBe(41);
    expect(new Set(visited).size).toBe(41);
    await page('previous');
    expect(names()[0]).toBe('Personaje 021');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
  });

  it('searches and sorts the whole team and resets the current page', async () => {
    seedTeam(41);
    await page('next');
    await page('next');
    await input('#character-search', 'Personaje 001');
    expect(names()).toEqual(['Personaje 001']);
    expect(root.querySelector('#next-page')).toBeNull();
    await input('#character-search', '');
    expect(names()[0]).toBe('Personaje 001');
    await page('next');
    await sort('power-desc');
    expect(names()[0]).toBe('Personaje 041');
    expect(fixture.componentInstance.listView.page).toBe(1);
    await input('#character-search', 'missing');
    expect(names()).toEqual([]);
    expect(root.querySelector('#page-summary')?.textContent).toContain('Mostrando 0 a 0 de 0');
  });

  it('returns to the previous page after deleting its last row and reveals an undone deletion', async () => {
    seedTeam(41);
    await page('next');
    await page('next');
    (root.querySelector('[aria-label="Eliminar a Personaje 041"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.listView.page).toBe(2);
    expect(names().length).toBe(20);
    expect(names()[0]).toBe('Personaje 021');
    const undo = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.includes('Deshacer última eliminación'))!;
    undo.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.listView.page).toBe(3);
    expect(names()).toEqual(['Personaje 041']);
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Personaje 041"]'));
    expect(new DbzService().characters.length).toBe(41);
  });

  it('reveals the edited character on its new page after sorting and restores focus', async () => {
    seedTeam(41);
    await sort('name-asc');
    (root.querySelector('[aria-label="Editar a Personaje 001"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Zeta');
    await submit();
    expect(fixture.componentInstance.listView.page).toBe(3);
    expect(names()).toEqual(['Zeta']);
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Zeta"]'));
    (root.querySelector('[aria-label="Editar a Zeta"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.goToPage(1);
    fixture.detectChanges();
    await fixture.whenStable();
    const cancel = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.listView.page).toBe(3);
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Zeta"]'));
  });

  it('exports the entire collection while only rendering one page', async () => {
    seedTeam(41);
    await page('next');
    expect(names().length).toBe(20);
    const backup = JSON.parse(TestBed.inject(CharacterBackupService).serialize());
    expect(backup.characters.length).toBe(41);
    expect(backup.characters[0].name).toBe('Personaje 001');
    expect(backup.characters[40].name).toBe('Personaje 041');
  });

  it('handles empty teams, exact page sizes and invalid navigation requests', () => {
    seedTeam(0);
    expect(names()).toEqual([]);
    expect(root.querySelector('nav[aria-label="Páginas de personajes"]')).toBeNull();
    expect(fixture.componentInstance.listView.page).toBe(1);
    expect(fixture.componentInstance.listView.first).toBe(0);
    seedTeam(20);
    for (const value of [NaN, Infinity, 1.5, -10, 9999]) fixture.componentInstance.goToPage(value);
    fixture.detectChanges();
    expect(names().length).toBe(20);
    expect(fixture.componentInstance.listView.page).toBe(1);
    expect(root.querySelector('#next-page')).toBeNull();
  });

  it('associates the name error only with its field and focuses it on submit', async () => {
    expect(root.querySelector('#character-name-error')).toBeNull();
    await input('#character-name', '   ');
    await submit();
    const name = root.querySelector('#character-name') as HTMLInputElement;
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(name.getAttribute('aria-describedby')).toContain('character-name-error');
    expect(root.querySelector('#character-name-error')?.textContent).toContain('no esté vacío');
    expect(root.querySelector('#character-power-error')).toBeNull();
    expect(root.querySelector('#character-power')?.getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(name);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('explains distinct invalid power values and accepts zero after correction', async () => {
    await input('#character-name', 'Bulma');
    for (const [value, message] of [
      ['', 'Escribe el poder'], ['-1', 'negativo'], ['0.5', 'sin decimales'], ['9007199254740992', 'no puede superar']
    ]) {
      await input('#character-power', value);
      await submit();
      const power = root.querySelector('#character-power') as HTMLInputElement;
      expect(power.getAttribute('aria-invalid')).toBe('true');
      expect(power.getAttribute('aria-describedby')).toContain('character-power-error');
      expect(root.querySelector('#character-power-error')?.textContent).toContain(message);
      expect(document.activeElement).toBe(power);
      expect(names().length).toBe(3);
    }
    await input('#character-power', '0');
    await submit();
    expect(names()).toContain('Bulma');
    expect(root.querySelector('#character-power-error')).toBeNull();
    expect(root.querySelector('#character-name-error')).toBeNull();
    expect(root.querySelector('#character-error')).toBeNull();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('');
  });

  it('retains an oversized name for correction and saves the valid boundary', async () => {
    await input('#character-name', 'x'.repeat(81));
    await submit();
    expect(root.querySelector('#character-name-error')?.textContent).toContain('máximo 80');
    expect((root.querySelector('#character-name') as HTMLInputElement).value.length).toBe(81);
    await input('#character-name', 'x'.repeat(80));
    expect(root.querySelector('#character-name-error')).toBeNull();
    await submit();
    expect(new DbzService().characters.some(character => character.name === 'x'.repeat(80))).toBeTrue();
  });

  it('clears errors per field as values are corrected without submitting or moving focus', async () => {
    await input('#character-name', ' ');
    await input('#character-power', '-1');
    await submit();
    expect(root.querySelector('#character-name-error')).not.toBeNull();
    expect(root.querySelector('#character-power-error')).not.toBeNull();
    await input('#character-name', 'Bulma');
    expect(root.querySelector('#character-name-error')).toBeNull();
    expect(root.querySelector('#character-power-error')).not.toBeNull();
    const power = root.querySelector('#character-power') as HTMLInputElement;
    power.focus();
    await input('#character-power', '0');
    expect(root.querySelector('#character-power-error')).toBeNull();
    expect(root.querySelector('#character-error')).toBeNull();
    expect(document.activeElement).toBe(power);
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Bulma');
    expect(names().length).toBe(3);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('preserves an invalid edit and clears its errors when cancelled', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '0.5');
    await submit();
    expect(root.querySelector('#character-power-error')?.textContent).toContain('sin decimales');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('0.5');
    expect(TestBed.inject(DbzService).characters.find(character => character.name === 'Goku')?.power).toBe(9500);
    const cancel = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('#character-power-error')).toBeNull();
    expect(root.querySelector('#character-name-error')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Editar a Goku"]'));
  });

  it('preserves a new-character draft when switching is declined and switches after confirmation', async () => {
    await input('#character-name', 'Bulma');
    await input('#character-power', '12');
    (window.confirm as jasmine.Spy).and.returnValue(false);
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.selectedCharacter).toBeNull();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Bulma');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('12');
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
    (window.confirm as jasmine.Spy).and.returnValue(true);
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Goku');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Goku');
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('preserves edits when changing to another character is declined', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '123');
    (window.confirm as jasmine.Spy).and.returnValue(false);
    (root.querySelector('[aria-label="Editar a Vegeta"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Goku');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('123');
    expect(TestBed.inject(DbzService).characters.find(character => character.name === 'Goku')?.power).toBe(9500);
    (window.confirm as jasmine.Spy).and.returnValue(true);
    (root.querySelector('[aria-label="Editar a Vegeta"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Vegeta');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('7500');
  });

  it('does not reset or ask to discard when the same edited character is selected again', async () => {
    const edit = root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement;
    edit.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '321');
    edit.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).not.toHaveBeenCalled();
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('321');
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
  });

  it('keeps an invalid edit when cancellation is declined and discards it only when confirmed', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '0.5');
    await submit();
    (window.confirm as jasmine.Spy).and.returnValue(false);
    const cancel = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Goku');
    expect(root.querySelector('#character-power-error')).not.toBeNull();
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('0.5');
    (window.confirm as jasmine.Spy).and.returnValue(true);
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedCharacter).toBeNull();
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
  });

  it('guards deletion of the character being edited while preserving drafts on unrelated deletions', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-name', 'Kakarot');
    (window.confirm as jasmine.Spy).and.returnValue(false);
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(names()).toContain('Goku');
    expect(fixture.componentInstance.undoCount).toBe(0);
    (window.confirm as jasmine.Spy).calls.reset();
    (root.querySelector('[aria-label="Eliminar a Vegeta"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(window.confirm).not.toHaveBeenCalled();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Kakarot');
    (window.confirm as jasmine.Spy).and.returnValue(true);
    (root.querySelector('[aria-label="Eliminar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(names()).not.toContain('Goku');
    expect(fixture.componentInstance.selectedCharacter).toBeNull();
    expect(fixture.componentInstance.undoCount).toBe(2);
  });

  it('does not replace a draft with an external version until discard is confirmed', async () => {
    await input('#character-name', 'Trunks');
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    await submit();
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    (window.confirm as jasmine.Spy).and.returnValue(false);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.storageConflict).toBeTrue();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Trunks');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    (window.confirm as jasmine.Spy).and.returnValue(true);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.storageConflict).toBeFalse();
    expect(names()).toContain('Bulma');
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
  });

  it('skips confirmation when values are unchanged or restored and after saving successfully', async () => {
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '999');
    await input('#character-power', '9500');
    const cancel = Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).not.toHaveBeenCalled();
    await input('#character-name', 'Bulma');
    await submit();
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
    (root.querySelector('[aria-label="Editar a Vegeta"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('requests the browser unload warning only while a draft is pending', async () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault'), returnValue: undefined };
    fixture.componentInstance.onBeforeUnload(event as unknown as BeforeUnloadEvent);
    expect(event.preventDefault).not.toHaveBeenCalled();
    await input('#character-name', 'Bulma');
    fixture.componentInstance.onBeforeUnload(event as unknown as BeforeUnloadEvent);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(event.returnValue as unknown).toBe('');
    await submit();
    event.preventDefault.calls.reset();
    fixture.componentInstance.onBeforeUnload(event as unknown as BeforeUnloadEvent);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('preserves drafts while searching, sorting and navigating without asking to discard', async () => {
    seedTeam(41);
    await input('#character-name', 'Borrador sin guardar');
    await input('#character-power', '42');
    await page('next');
    await sort('power-desc');
    await input('#character-search', 'Personaje 041');
    expect(window.confirm).not.toHaveBeenCalled();
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador sin guardar');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('42');
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeTrue();
    expect(TestBed.inject(DbzService).characters.length).toBe(41);
  });

  it('retries a failed save from the page while preserving a separate form draft', async () => {
    expect(root.querySelector('#retry-save')).toBeNull();
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    await input('#character-name', 'Bulma');
    await submit();
    expect(names()).toContain('Bulma');
    expect(root.querySelector('#retry-save')).not.toBeNull();
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeFalse();
    const event = { preventDefault: jasmine.createSpy('preventDefault'), returnValue: undefined };
    fixture.componentInstance.onBeforeUnload(event as unknown as BeforeUnloadEvent);
    expect(event.preventDefault).toHaveBeenCalled();
    (root.querySelector('#retry-save') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('#retry-save')).not.toBeNull();
    expect(fixture.componentInstance.message).toContain('No se pudo guardar');
    await input('#character-name', 'Borrador de Trunks');
    await input('#character-power', '99');
    write.and.callThrough();
    (root.querySelector('#retry-save') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('#retry-save')).toBeNull();
    expect(fixture.componentInstance.message).toContain('se guardó');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador de Trunks');
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeTrue();
    expect(window.confirm).not.toHaveBeenCalled();
    const saved = new DbzService().characters;
    expect(saved.some(c => c.name === 'Bulma')).toBeTrue();
    expect(saved.some(c => c.name === 'Borrador de Trunks')).toBeFalse();
    await input('#character-name', '');
    await input('#character-power', '0');
    event.preventDefault.calls.reset();
    fixture.componentInstance.onBeforeUnload(event as unknown as BeforeUnloadEvent);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('disables retry after detecting another tab and removes it after loading that version', async () => {
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    await input('#character-name', 'Trunks');
    await submit();
    write.and.callThrough();
    new DbzService().addCharacter({ name: 'Bulma', power: 0 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    (root.querySelector('#retry-save') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((root.querySelector('#retry-save') as HTMLButtonElement).disabled).toBeTrue();
    expect(names()).toContain('Trunks');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    (root.querySelector('#reload-stored-characters') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('#retry-save')).toBeNull();
    expect(names()).toContain('Bulma');
    expect(names()).not.toContain('Trunks');
  });
});
