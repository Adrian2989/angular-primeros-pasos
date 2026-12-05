import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DbzModule } from '../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { MainPageComponent } from './main-page.component';

describe('Discarding a character draft', () => {
  let fixture: ComponentFixture<MainPageComponent>;
  let root: HTMLElement;
  let confirm: jasmine.Spy;
  beforeEach(async () => {
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    confirm = spyOn(window, 'confirm').and.returnValue(false);
    await TestBed.configureTestingModule({ imports: [DbzModule] }).compileComponents();
    fixture = TestBed.createComponent(MainPageComponent);
    root = fixture.nativeElement;
    await settle();
  });
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));
  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function input(selector: string, value: string): Promise<void> {
    const element = root.querySelector(selector) as HTMLInputElement;
    element.value = value;
    element.dispatchEvent(new Event('input'));
    await settle();
  }
  async function discard(): Promise<void> {
    (root.querySelector('#discard-character-draft') as HTMLButtonElement).click();
    await settle();
  }
  function value(selector: string): string { return (root.querySelector(selector) as HTMLInputElement).value; }
  function unloadPrevented(): boolean {
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    fixture.componentInstance.onBeforeUnload(event);
    return event.defaultPrevented;
  }

  it('keeps a cancelled new draft and clears it only after confirmation without saving', async () => {
    const dbz = TestBed.inject(DbzService);
    const original = dbz.characters;
    const write = spyOn(Storage.prototype, 'setItem').and.callThrough();
    expect((root.querySelector('#discard-character-draft') as HTMLButtonElement).disabled).toBeTrue();
    await input('#character-name', 'Bulma');
    await input('#character-power', '42');
    await discard();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(value('#character-name')).toBe('Bulma');
    expect(value('#character-power')).toBe('42');
    expect(unloadPrevented()).toBeTrue();
    confirm.and.returnValue(true);
    await discard();
    expect(value('#character-name')).toBe('');
    expect(value('#character-power')).toBe('0');
    expect(fixture.componentInstance.characterForm?.form?.pristine).toBeTrue();
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
    expect(unloadPrevented()).toBeFalse();
    expect(dbz.characters).toEqual(original);
    expect(write).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('restores selected values while keeping editing mode, filters, order and saved characters', async () => {
    const dbz = TestBed.inject(DbzService);
    dbz.addCharacter({ name: 'Bulma', power: 0 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    await settle();
    const selected = { ...fixture.componentInstance.selectedCharacter! };
    fixture.componentInstance.onQueryChange('goku');
    fixture.componentInstance.onSortChange('power-desc');
    fixture.componentInstance.minimumPower = '9000';
    fixture.componentInstance.maximumPower = '10000';
    fixture.componentInstance.onApplyPowerRange();
    await input('#character-name', 'Goku cambiado');
    await input('#character-power', '9999');
    confirm.and.returnValue(true);
    await discard();
    expect(value('#character-name')).toBe('Goku');
    expect(value('#character-power')).toBe('9500');
    expect(fixture.componentInstance.selectedCharacter).toEqual(selected);
    expect(root.querySelector('dbz-add-character h2')?.textContent).toBe('Editar personaje');
    expect(fixture.componentInstance.query).toBe('goku');
    expect(fixture.componentInstance.sortBy).toBe('power-desc');
    expect(fixture.componentInstance.appliedPowerRange).toEqual({ minimum: 9000, maximum: 10000 });
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    expect(unloadPrevented()).toBeFalse();
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
  });

  it('clears validation on an unchanged empty form without asking to discard data', async () => {
    root.querySelector('dbz-add-character form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();
    expect(root.querySelector('#character-name-error')).not.toBeNull();
    await discard();
    expect(confirm).not.toHaveBeenCalled();
    expect(root.querySelector('#character-name-error')).toBeNull();
    expect(fixture.componentInstance.characterForm?.submitted).toBeFalse();
    expect((root.querySelector('#discard-character-draft') as HTMLButtonElement).disabled).toBeTrue();
    expect(document.activeElement).toBe(root.querySelector('#character-name'));
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('discards a fractional draft rounded to zero only with confirmation', async () => {
    await input('#character-power', '1e-324');
    expect(unloadPrevented()).toBeTrue();
    await discard();
    expect(value('#character-power')).toBe('1e-324');
    confirm.and.returnValue(true);
    await discard();
    expect(value('#character-power')).toBe('0');
    expect(unloadPrevented()).toBeFalse();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('keeps unsaved team changes and deletion history when discarding only the form', async () => {
    const dbz = TestBed.inject(DbzService);
    spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    dbz.addCharacter({ name: 'Bulma', power: 0 });
    dbz.deleteCharacterById(dbz.characters[0].id!);
    const team = dbz.characters;
    await input('#character-name', 'Otro borrador');
    confirm.and.returnValue(true);
    await discard();
    expect(value('#character-name')).toBe('');
    expect(dbz.characters).toEqual(team);
    expect(dbz.undoCount).toBe(1);
    expect(dbz.hasPendingSave).toBeTrue();
    expect(root.querySelector('#pending-save-help')).not.toBeNull();
    expect(unloadPrevented()).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('allows discarding a local draft during a storage conflict without overwriting another tab', async () => {
    await input('#character-name', 'Borrador');
    const other = new DbzService();
    other.addCharacter({ name: 'Bulma', power: 0 });
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    const dbz = TestBed.inject(DbzService);
    expect(dbz.checkForExternalChanges()).toBeFalse();
    await settle();
    expect((root.querySelector('dbz-add-character button[type=submit]') as HTMLButtonElement).disabled).toBeTrue();
    confirm.and.returnValue(true);
    await discard();
    expect(value('#character-name')).toBe('');
    expect(dbz.storageConflict).toBeTrue();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    expect((root.querySelector('dbz-add-character button[type=submit]') as HTMLButtonElement).disabled).toBeTrue();
  });
});
