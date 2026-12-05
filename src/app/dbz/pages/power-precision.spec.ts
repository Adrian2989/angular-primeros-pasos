import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DbzModule } from '../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { MainPageComponent } from './main-page.component';

describe('Power input precision', () => {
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
    root.querySelector('dbz-add-character form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('rejects fractional text that the numeric model rounds to an integer', async () => {
    const original = TestBed.inject(DbzService).characters;
    await input('#character-name', 'Bulma');
    for (const value of ['9007199254740990.1', '1.00000000000000001', '1e-324']) {
      await input('#character-power', value);
      expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe(value);
      await submit();
      expect(TestBed.inject(DbzService).characters).toEqual(original);
      expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
      expect(root.querySelector('#character-power-error')?.textContent).toContain('sin decimales');
      expect(root.querySelector('#character-power')?.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(root.querySelector('#character-power'));
      expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe(value);
    }
  });

  it('preserves editing data when a decimal is rounded to the original power', async () => {
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    const dbz = TestBed.inject(DbzService);
    const original = dbz.characters;
    (root.querySelector('[aria-label="Editar a Krillin"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await input('#character-power', '1000.00000000000001');
    await submit();
    expect(dbz.characters).toEqual(original);
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Krillin');
    expect(root.querySelector('#character-power-error')?.textContent).toContain('sin decimales');
    (root.querySelector('[aria-label="Editar a Goku"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.selectedCharacter?.name).toBe('Krillin');
    expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('1000.00000000000001');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('protects an underflowing draft from unload even when its numeric value rounds to the initial zero', async () => {
    await input('#character-power', '1e-324');
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    fixture.componentInstance.onBeforeUnload(event);
    expect(event.defaultPrevented).toBeTrue();
    expect(fixture.componentInstance.characterForm?.hasUnsavedChanges).toBeTrue();
    await input('#character-power', '0');
    const cleanEvent = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    fixture.componentInstance.onBeforeUnload(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBeFalse();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('keeps valid integer representations and the maximum safe integer exact', async () => {
    const cases: [string, number][] = [
      ['0', 0], ['9007199254740991', Number.MAX_SAFE_INTEGER],
      ['100e-2', 1], ['1.000', 1], ['0e-999', 0]
    ];
    for (const [index, [text, expected]] of cases.entries()) {
      const name = 'Prueba ' + index;
      await input('#character-name', name);
      await input('#character-power', text);
      await submit();
      expect(root.querySelector('#character-power-error')).toBeNull();
      expect(new DbzService().characters.find(character => character.name === name)?.power).toBe(expected);
      expect((root.querySelector('#character-power') as HTMLInputElement).value).toBe('0');
    }
  });

  it('clears the precision error after correcting and saving the integer', async () => {
    await input('#character-name', 'Bulma');
    await input('#character-power', '1.00000000000000001');
    await submit();
    expect(root.querySelector('#character-power-error')).not.toBeNull();
    await input('#character-power', '1');
    fixture.detectChanges();
    expect(root.querySelector('#character-power-error')).toBeNull();
    await submit();
    expect(new DbzService().characters.filter(character => character.name === 'Bulma')).toEqual([
      jasmine.objectContaining({ name: 'Bulma', power: 1 })
    ]);
  });
});
