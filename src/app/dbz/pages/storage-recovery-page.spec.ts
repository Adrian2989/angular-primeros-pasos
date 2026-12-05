import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DbzModule } from '../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { MainPageComponent } from './main-page.component';

describe('Unreadable saved team recovery controls', () => {
  let fixture: ComponentFixture<MainPageComponent>;
  let root: HTMLElement;
  const original = '{"original": "incomplete';
  beforeEach(async () => {
    localStorage.setItem(CHARACTER_STORAGE_KEY, original);
    await TestBed.configureTestingModule({ imports: [DbzModule] }).compileComponents();
    fixture = TestBed.createComponent(MainPageComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));
  function click(selector: string): void {
    (root.querySelector(selector) as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  it('explains the problem and blocks writes until recovery is explicitly confirmed', async () => {
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    expect(root.querySelector('#conflict-heading')?.textContent).toContain('no se puede leer');
    expect((root.querySelector('dbz-add-character button[type=submit]') as HTMLButtonElement).disabled).toBeTrue();
    expect(Array.from(root.querySelectorAll('dbz-list button')).filter(button =>
      button.textContent?.includes('Eliminar')).every(button => (button as HTMLButtonElement).disabled)).toBeTrue();
    click('#replace-unreadable-storage');
    expect(confirm).toHaveBeenCalled();
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(original);
    expect(TestBed.inject(DbzService).unreadableStorage).toBeTrue();
    confirm.and.returnValue(true);
    click('#replace-unreadable-storage');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('#replace-unreadable-storage')).toBeNull();
    expect((root.querySelector('dbz-add-character button[type=submit]') as HTMLButtonElement).disabled).toBeFalse();
    expect(new DbzService().characters).toEqual(TestBed.inject(DbzService).characters);
    expect(document.activeElement).toBe(root.querySelector('#page-summary'));
  });

  it('downloads the exact original text without treating it as a valid backup', async () => {
    let captured: Blob | undefined;
    spyOn(URL, 'createObjectURL').and.callFake((blob: Blob | MediaSource) => {
      captured = blob as Blob;
      return 'blob:original';
    });
    let released!: () => void;
    const release = new Promise<void>(resolve => released = resolve);
    const revoke = spyOn(URL, 'revokeObjectURL').and.callFake(() => released());
    const download = spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) {
      expect(this.download).toBe('dbz-contenido-original.txt');
      expect(document.body.contains(this)).toBeTrue();
    });
    click('#download-unreadable-storage');
    expect(download).toHaveBeenCalledTimes(1);
    expect(captured?.type).toBe('text/plain;charset=utf-8');
    expect(await captured!.text()).toBe(original);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(original);
    expect(root.querySelectorAll('a[download]').length).toBe(0);
    await release;
    expect(revoke).toHaveBeenCalledOnceWith('blob:original');
  });

  it('keeps the original and recovery controls when a download cannot start', () => {
    spyOn(URL, 'createObjectURL').and.throwError('Unavailable');
    click('#download-unreadable-storage');
    expect(root.textContent).toContain('No se pudo descargar el contenido original');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(original);
    expect(root.querySelector('#replace-unreadable-storage')).not.toBeNull();
  });

  it('refuses to overwrite a newer team even after confirmation and reloads it explicitly', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    const repaired = '[{"id":"repaired","name":"Bulma","power":0}]';
    localStorage.setItem(CHARACTER_STORAGE_KEY, repaired);
    click('#replace-unreadable-storage');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(repaired);
    expect(root.textContent).toContain('El contenido guardado cambió');
    click('#reload-stored-characters');
    expect(root.querySelector('#download-unreadable-storage')).toBeNull();
    expect(TestBed.inject(DbzService).characters.map(character => character.name)).toEqual(['Bulma']);
  });
});
