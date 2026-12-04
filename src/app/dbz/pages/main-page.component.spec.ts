import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DbzModule } from '../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { MainPageComponent } from './main-page.component';

describe('Character manager user flows', () => {
  let fixture: ComponentFixture<MainPageComponent>;
  let root: HTMLElement;
  beforeEach(async () => {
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
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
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
  function names(): (string | null)[] {
    return Array.from(root.querySelectorAll('dbz-list li strong')).map(element => element.textContent);
  }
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
    expect((root.querySelector('form button[type="submit"]') as HTMLButtonElement).disabled).toBeTrue();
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
});
