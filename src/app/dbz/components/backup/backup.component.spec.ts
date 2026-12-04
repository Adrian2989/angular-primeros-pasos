import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { DbzModule } from '../../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../../services/dbz.service';
import { MAX_BACKUP_BYTES } from '../../services/character-backup.service';
import { BackupComponent } from './backup.component';

describe('Backup file controls', () => {
  let fixture: ComponentFixture<BackupComponent>;
  let component: BackupComponent;
  let root: HTMLElement;
  const text = JSON.stringify({ format: 'dbz-characters', version: 1, characters: [{ name: 'Bulma', power: 0 }] });
  beforeEach(async () => {
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    await TestBed.configureTestingModule({ imports: [DbzModule] }).compileComponents();
    fixture = TestBed.createComponent(BackupComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement;
    fixture.detectChanges();
  });
  afterEach(() => localStorage.removeItem(CHARACTER_STORAGE_KEY));

  function event(file: File): Event {
    return { target: { files: [file], value: 'selected-file' } } as unknown as Event;
  }
  it('previews before applying and supports cancelling', async () => {
    await component.selectFile(event(new File([text], 'team.json')));
    fixture.detectChanges();
    expect(root.textContent).toContain('Bulma');
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
    (root.querySelector('.btn-outline-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.preview).toBeNull();
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
    await component.selectFile(event(new File([text], 'team.json')));
    fixture.detectChanges();
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(new DbzService().characters.length).toBe(4);
    expect(component.preview).toBeNull();
    expect(root.textContent).toContain('Se agregaron 1 personajes');
  });
  it('clears an old preview when the next file is invalid', async () => {
    await component.selectFile(event(new File([text], 'good.json')));
    await component.selectFile(event(new File(['bad json'], 'bad.json')));
    fixture.detectChanges();
    expect(component.preview).toBeNull();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('JSON');
    expect(root.querySelector('.btn-primary')).toBeNull();
  });
  it('rejects an oversized file before reading it', async () => {
    const file = new File([' '.repeat(MAX_BACKUP_BYTES + 1)], 'large.json');
    const read = spyOn(file, 'text');
    await component.selectFile(event(file));
    expect(read).not.toHaveBeenCalled();
    expect(component.error).toContain('1 MiB');
    expect(component.reading).toBeFalse();
  });
  it('reports a read failure without changing the team', async () => {
    const file = new File([text], 'unreadable.json');
    spyOn(file, 'text').and.returnValue(Promise.reject(new Error('No se pudo leer')));
    await component.selectFile(event(file));
    expect(component.error).toBe('No se pudo leer');
    expect(component.reading).toBeFalse();
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
  });
  it('ignores a slow old read after a different file was selected', async () => {
    let resolve!: (value: string) => void;
    const file = new File([text], 'slow.json');
    spyOn(file, 'text').and.returnValue(new Promise<string>(done => resolve = done));
    const oldRead = component.selectFile(event(file));
    await component.selectFile(event(new File(['invalid'], 'new.json')));
    resolve(text);
    await oldRead;
    expect(component.preview).toBeNull();
    expect(component.error).toContain('JSON');
  });
  it('disables confirmation for an empty backup', async () => {
    await component.selectFile(event(new File([JSON.stringify({ format: 'dbz-characters', version: 1, characters: [] })], 'empty.json')));
    fixture.detectChanges();
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
  });
  it('downloads a JSON file and releases its temporary URL', fakeAsync(() => {
    const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:test-backup');
    const revoke = spyOn(URL, 'revokeObjectURL');
    let downloadName = '';
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) {
      downloadName = this.download;
    });
    component.download();
    expect(create.calls.mostRecent().args[0] instanceof Blob).toBeTrue();
    expect(downloadName).toBe('dbz-personajes.json');
    expect(document.querySelector('a[download="dbz-personajes.json"]')).toBeNull();
    tick(1000);
    expect(revoke).toHaveBeenCalledWith('blob:test-backup');
  }));

  it('shows effective counts and imports only new records by default, including repeated imports', async () => {
    const mixed = JSON.stringify({ format: 'dbz-characters', version: 1, characters: [
      { name: 'Goku', power: 9500 }, { name: 'Bulma', power: 0 }, { name: 'Bulma', power: 0 }
    ] });
    await component.selectFile(event(new File([mixed], 'mixed.json')));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((root.querySelector('#skip-backup-duplicates') as HTMLInputElement).checked).toBeTrue();
    expect(root.querySelector('#import-summary')?.textContent).toContain('Se agregarán 1 personajes; se omitirán 2 duplicados.');
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(new DbzService().characters.length).toBe(4);
    expect(component.message).toContain('Se omitieron 2 duplicados');
    await component.selectFile(event(new File([mixed], 'mixed.json')));
    fixture.detectChanges();
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
    expect(root.textContent).toContain('No hay personajes nuevos');
    component.confirmImport();
    expect(new DbzService().characters.length).toBe(4);
    expect(component.preview?.length).toBe(3);
  });

  it('allows opting into duplicates through the checkbox and resets that choice for another file', async () => {
    const saved = TestBed.inject(DbzService).characters;
    const copy = JSON.stringify({ format: 'dbz-characters', version: 1, characters: saved });
    await component.selectFile(event(new File([copy], 'team.json')));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const checkbox = root.querySelector('#skip-backup-duplicates') as HTMLInputElement;
    checkbox.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.skipDuplicates).toBeFalse();
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeFalse();
    expect(root.querySelector('#import-summary')?.textContent).toContain('Se agregarán 3 personajes; se omitirán 0 duplicados.');
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    const team = new DbzService().characters;
    expect(team.length).toBe(6);
    expect(new Set(team.map(c => c.id)).size).toBe(6);
    await component.selectFile(event(new File([copy], 'team-again.json')));
    fixture.detectChanges();
    expect(component.skipDuplicates).toBeTrue();
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('recomputes the plan at confirmation if the session team changed after preview', async () => {
    await component.selectFile(event(new File([text], 'team.json')));
    fixture.detectChanges();
    expect(root.querySelector('#import-summary')?.textContent).toContain('Se agregarán 1');
    TestBed.inject(DbzService).addCharacter({ name: 'Bulma', power: 0 });
    component.confirmImport();
    fixture.detectChanges();
    expect(new DbzService().characters.length).toBe(4);
    expect(component.preview?.length).toBe(1);
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
    const bulma = TestBed.inject(DbzService).characters.find(c => c.name === 'Bulma')!;
    TestBed.inject(DbzService).deleteCharacterById(bulma.id!);
    fixture.detectChanges();
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeFalse();
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(new DbzService().characters.length).toBe(4);
  });

  it('cancels a duplicate-only preview without changing the team or saved data', async () => {
    const dbz = TestBed.inject(DbzService);
    const original = dbz.characters;
    const copy = JSON.stringify({ format: 'dbz-characters', version: 1, characters: original });
    await component.selectFile(event(new File([copy], 'team.json')));
    fixture.detectChanges();
    (root.querySelector('.btn-outline-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.preview).toBeNull();
    expect(dbz.characters).toEqual(original);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('retains the preview when a late conflict prevents import', async () => {
    await component.selectFile(event(new File([text], 'team.json')));
    const otherTab = new DbzService();
    otherTab.addCharacter({ name: 'Gohan', power: 10 });
    component.confirmImport();
    fixture.detectChanges();
    expect(component.preview?.length).toBe(1);
    expect(component.error).toContain('No se pudieron importar');
    expect(new DbzService().characters.some(c => c.name === 'Bulma')).toBeFalse();
    expect(new DbzService().characters.some(c => c.name === 'Gohan')).toBeTrue();
  });
});
