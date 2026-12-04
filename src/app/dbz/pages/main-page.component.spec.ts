import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DbzModule } from '../dbz.module';
import { CHARACTER_STORAGE_KEY } from '../services/dbz.service';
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
});
