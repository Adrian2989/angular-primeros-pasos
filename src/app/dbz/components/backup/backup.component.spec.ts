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
