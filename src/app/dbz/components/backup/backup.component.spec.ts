import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { DbzModule } from '../../dbz.module';
import { CHARACTER_STORAGE_KEY, DbzService } from '../../services/dbz.service';
import { CharacterBackupService, MAX_BACKUP_BYTES } from '../../services/character-backup.service';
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
  async function settleFocus(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  function backupFile(count: number, name = 'team.json'): File {
    return new File([JSON.stringify({ format: 'dbz-characters', version: 1,
      characters: Array.from({ length: count }, (_, index) => ({ name: 'Registro ' + (index + 1), power: index }))
    })], name);
  }
  function previewNames(): string[] {
    return Array.from(root.querySelectorAll('#backup-preview-list li')).map(row => row.textContent!.trim());
  }

  it('does not recheck ten thousand records when rendering or navigating an unchanged preview', async () => {
    const plan = spyOn(TestBed.inject(CharacterBackupService), 'planImport').and.callThrough();
    await component.selectFile(event(backupFile(10000)));
    await settleFocus();
    const expectedSummary = root.querySelector('#import-summary')?.textContent;
    const callsAfterFirstRender = plan.calls.count();
    expect(callsAfterFirstRender).toBe(1);
    fixture.detectChanges();
    component.goToPreviewPage(500);
    await settleFocus();
    expect(previewNames().length).toBe(20);
    expect(previewNames()[0]).toBe('Registro 9981 · Poder: 9980');
    expect(root.querySelector('#import-summary')?.textContent).toBe(expectedSummary);
    expect(plan.calls.count()).toBe(callsAfterFirstRender);
    expect(component.importPlan.characters.length).toBe(10000);
  });

  it('refreshes duplicate counts after additions, edits, deletions, undo and explicit storage reload', async () => {
    const dbz = TestBed.inject(DbzService);
    const contents = JSON.stringify({ format: 'dbz-characters', version: 1, characters: [
      { name: 'Goku', power: 9500 }, { name: 'Bulma', power: 0 }, { name: 'Gohan', power: 10 }
    ] });
    await component.selectFile(event(new File([contents], 'team.json')));
    const expectCounts = (additions: number, skipped: number) => {
      fixture.detectChanges();
      expect(root.querySelector('#import-summary')?.textContent).toContain(
        'Se agregarán ' + additions + ' personajes; se omitirán ' + skipped + ' duplicados.');
    };
    expectCounts(2, 1);
    dbz.addCharacter({ name: 'Bulma', power: 0 });
    expectCounts(1, 2);
    const bulma = dbz.characters.find(character => character.name === 'Bulma')!;
    dbz.updateCharacter({ ...bulma, power: 1 });
    expectCounts(2, 1);
    const goku = dbz.characters.find(character => character.name === 'Goku')!;
    dbz.deleteCharacterById(goku.id!);
    expectCounts(3, 0);
    dbz.undoLastDeletion();
    expectCounts(2, 1);
    dbz.deleteCharacterById(goku.id!);
    dbz.deleteCharacterById(bulma.id!);
    expectCounts(3, 0);
    dbz.undoAllDeletions();
    expectCounts(2, 1);
    localStorage.setItem(CHARACTER_STORAGE_KEY, '[]');
    expect(dbz.checkForExternalChanges()).toBeFalse();
    expect(dbz.reloadFromStorage()).toBeTrue();
    expectCounts(3, 0);
  });

  it('refreshes the plan when toggling duplicates or selecting another file', async () => {
    const dbz = TestBed.inject(DbzService);
    const original = dbz.characters;
    await component.selectFile(event(new File([JSON.stringify({
      format: 'dbz-characters', version: 1, characters: original
    })], 'existing.json')));
    await settleFocus();
    const plan = spyOn(TestBed.inject(CharacterBackupService), 'planImport').and.callThrough();
    expect(component.importPlan.characters.length).toBe(0);
    const checkbox = root.querySelector('#skip-backup-duplicates') as HTMLInputElement;
    checkbox.click();
    await settleFocus();
    expect(component.importPlan.characters.length).toBe(3);
    expect(plan.calls.count()).toBe(1);
    checkbox.click();
    await settleFocus();
    expect(component.importPlan.skipped).toBe(3);
    expect(plan.calls.count()).toBe(2);
    await component.selectFile(event(new File([text], 'different.json')));
    await settleFocus();
    expect(component.importPlan).toEqual({ characters: [{ name: 'Bulma', power: 0 }], skipped: 0 });
    expect(plan.calls.count()).toBe(3);
    expect(dbz.characters).toEqual(original);
  });

  it('updates counts for session-only changes and keeps the plan after failed mutations or a save retry', async () => {
    const dbz = TestBed.inject(DbzService);
    await component.selectFile(event(new File([text], 'team.json')));
    await settleFocus();
    const plan = spyOn(TestBed.inject(CharacterBackupService), 'planImport').and.callThrough();
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    dbz.addCharacter({ name: 'Bulma', power: 0 });
    await settleFocus();
    expect(component.importPlan.skipped).toBe(1);
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
    expect(dbz.hasPendingSave).toBeTrue();
    expect(plan.calls.count()).toBe(1);
    expect(dbz.addCharacter({ name: '', power: 1 })).toBeFalse();
    expect(dbz.deleteCharacterById('missing')).toBeFalse();
    write.and.callThrough();
    expect(dbz.retrySave()).toBeTrue();
    await settleFocus();
    expect(plan.calls.count()).toBe(1);
    expect(component.importPlan.skipped).toBe(1);
  });

  it('reviews every file record in bounded pages without importing or changing the team', async () => {
    await component.selectFile(event(backupFile(45)));
    await settleFocus();
    expect(previewNames().length).toBe(20);
    expect((root.querySelector('#backup-first-page') as HTMLButtonElement).disabled).toBeTrue();
    const rows = [...previewNames()];
    (root.querySelector('#backup-next-page') as HTMLButtonElement).click();
    await settleFocus();
    expect(root.querySelector('#backup-preview-list')?.getAttribute('start')).toBe('21');
    expect(document.activeElement).toBe(root.querySelector('#backup-page-summary'));
    rows.push(...previewNames());
    (root.querySelector('#backup-next-page') as HTMLButtonElement).click();
    await settleFocus();
    rows.push(...previewNames());
    expect(rows).toEqual(Array.from({ length: 45 }, (_, index) => 'Registro ' + (index + 1) + ' · Poder: ' + index));
    expect(root.querySelector('#backup-page-summary')?.textContent).toContain('Mostrando 41 a 45 de 45');
    expect((root.querySelector('#backup-next-page') as HTMLButtonElement).disabled).toBeTrue();
    expect((root.querySelector('#backup-last-page') as HTMLButtonElement).disabled).toBeTrue();
    (root.querySelector('#backup-previous-page') as HTMLButtonElement).click();
    await settleFocus();
    expect(previewNames()[0]).toBe('Registro 21 · Poder: 20');
    expect(component.preview?.length).toBe(45);
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('jumps directly to a preview page and the first and last pages', async () => {
    await component.selectFile(event(backupFile(85)));
    await settleFocus();
    const select = root.querySelector('#backup-page') as HTMLSelectElement;
    select.value = Array.from(select.options).find(option => option.textContent?.trim() === '4')!.value;
    select.dispatchEvent(new Event('change'));
    await settleFocus();
    expect(previewNames()[0]).toBe('Registro 61 · Poder: 60');
    expect(component.previewView.page).toBe(4);
    expect(document.activeElement).toBe(root.querySelector('#backup-page-summary'));
    (root.querySelector('#backup-last-page') as HTMLButtonElement).click();
    await settleFocus();
    expect(previewNames().length).toBe(5);
    expect(select.selectedOptions[0].textContent?.trim()).toBe('5');
    (root.querySelector('#backup-first-page') as HTMLButtonElement).click();
    await settleFocus();
    expect(previewNames()[0]).toBe('Registro 1 · Poder: 0');
    expect(select.selectedOptions[0].textContent?.trim()).toBe('1');
    expect((root.querySelector('#backup-previous-page') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('imports the whole file from the last page and skips duplicates across page boundaries', async () => {
    const records = Array.from({ length: 41 }, (_, index) => ({ name: 'Registro ' + (index + 1), power: index }));
    records[0] = { name: 'Bulma', power: 0 };
    records[20] = { name: 'Goku', power: 9500 };
    records[40] = { name: 'Bulma', power: 0 };
    const original = TestBed.inject(DbzService).characters;
    await component.selectFile(event(new File([JSON.stringify({ format: 'dbz-characters', version: 1, characters: records })], 'mixed.json')));
    await settleFocus();
    (root.querySelector('#backup-last-page') as HTMLButtonElement).click();
    await settleFocus();
    expect(previewNames()).toEqual(['Bulma · Poder: 0']);
    expect(component.importPlan.characters.length).toBe(39);
    expect(component.importPlan.skipped).toBe(2);
    expect(root.textContent).toContain('Agregar procesa el archivo completo');
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    await settleFocus();
    const team = new DbzService().characters;
    expect(team.length).toBe(42);
    expect(team.slice(0, 3)).toEqual(original);
    expect(team.some(c => c.name === 'Registro 11')).toBeTrue();
    expect(team.filter(c => c.name === 'Bulma').length).toBe(1);
    expect(component.message).toContain('Se agregaron 39 personajes');
    expect(component.preview).toBeNull();
    expect(component.previewView.page).toBe(1);
    expect(document.activeElement).toBe(root.querySelector('#backup-status'));
  });

  it('resets navigation for another file, an invalid file and cancellation', async () => {
    await component.selectFile(event(backupFile(45)));
    await settleFocus();
    (root.querySelector('#backup-last-page') as HTMLButtonElement).click();
    await settleFocus();
    await component.selectFile(event(backupFile(41, 'other.json')));
    await settleFocus();
    expect(component.previewView.page).toBe(1);
    expect(previewNames()[0]).toBe('Registro 1 · Poder: 0');
    (root.querySelector('#backup-last-page') as HTMLButtonElement).click();
    await settleFocus();
    await component.selectFile(event(new File(['bad JSON'], 'invalid.json')));
    await settleFocus();
    expect(component.preview).toBeNull();
    expect(root.querySelector('#backup-page')).toBeNull();
    await component.selectFile(event(backupFile(41)));
    await settleFocus();
    expect(component.previewView.page).toBe(1);
    (root.querySelector('#backup-last-page') as HTMLButtonElement).click();
    await settleFocus();
    (root.querySelector('#cancel-backup-import') as HTMLButtonElement).click();
    await settleFocus();
    expect(component.preview).toBeNull();
    expect(component.previewView.page).toBe(1);
    expect(document.activeElement).toBe(root.querySelector('#backup-file'));
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('handles empty and exact-size previews and keeps a failed import on the reviewed page', async () => {
    await component.selectFile(event(backupFile(0)));
    await settleFocus();
    expect(root.querySelector('#backup-page-summary')?.textContent).toContain('Mostrando 0 a 0 de 0');
    expect(root.querySelector('#backup-page')).toBeNull();
    expect((root.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
    await component.selectFile(event(backupFile(20)));
    await settleFocus();
    expect(previewNames().length).toBe(20);
    expect(root.querySelector('#backup-page')).toBeNull();
    await component.selectFile(event(backupFile(41)));
    await settleFocus();
    (root.querySelector('#backup-last-page') as HTMLButtonElement).click();
    await settleFocus();
    new DbzService().addCharacter({ name: 'Gohan', power: 10 });
    (root.querySelector('.btn-primary') as HTMLButtonElement).click();
    await settleFocus();
    expect(component.previewView.page).toBe(3);
    expect(previewNames()).toEqual(['Registro 41 · Poder: 40']);
    expect(component.preview?.length).toBe(41);
    expect(document.activeElement).toBe(root.querySelector('#backup-error'));
    expect(new DbzService().characters.length).toBe(4);
  });

  it('moves from the focused file selector to the preview without importing automatically', async () => {
    (root.querySelector('#backup-file') as HTMLInputElement).focus();
    await component.selectFile(event(new File([text], 'team.json')));
    await settleFocus();
    expect(document.activeElement).toBe(root.querySelector('#backup-preview-heading'));
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('does not steal focus if the user moved elsewhere before the read or rendering finished', async () => {
    let resolve!: (value: string) => void;
    const slow = new File([text], 'slow.json');
    spyOn(slow, 'text').and.returnValue(new Promise<string>(done => resolve = done));
    const selector = root.querySelector('#backup-file') as HTMLInputElement;
    const other = root.querySelector('button') as HTMLButtonElement;
    selector.focus();
    const reading = component.selectFile(event(slow));
    other.focus();
    resolve(text);
    await reading;
    await settleFocus();
    expect(document.activeElement).toBe(other);
    expect(component.preview?.length).toBe(1);
    selector.focus();
    await component.selectFile(event(new File([text], 'next.json')));
    // The user may also move after the read resolves but before Angular renders its result.
    other.focus();
    await settleFocus();
    expect(document.activeElement).toBe(other);
  });

  it('focuses size, parse and read errors from a focused file selector without modifying the team', async () => {
    const unreadable = new File([text], 'unreadable.json');
    spyOn(unreadable, 'text').and.callFake(() => Promise.reject(new Error('No se pudo leer')));
    for (const file of [new File([' '.repeat(MAX_BACKUP_BYTES + 1)], 'large.json'), new File(['invalid JSON'], 'bad.json'), unreadable]) {
      (root.querySelector('#backup-file') as HTMLInputElement).focus();
      await component.selectFile(event(file));
      await settleFocus();
      expect(document.activeElement).toBe(root.querySelector('#backup-error'));
      expect(component.preview).toBeNull();
      expect(TestBed.inject(DbzService).characters.length).toBe(3);
      expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
    }
  });

  it('returns focus to the file selector when cancelling a preview', async () => {
    await component.selectFile(event(new File([text], 'team.json')));
    await settleFocus();
    const cancel = root.querySelector('#cancel-backup-import') as HTMLButtonElement;
    cancel.focus();
    cancel.click();
    await settleFocus();
    expect(document.activeElement).toBe(root.querySelector('#backup-file'));
    expect(root.querySelector('#backup-status')?.textContent).toContain('Importación cancelada');
    expect(component.preview).toBeNull();
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
  });

  it('moves focus to the result after importing when the confirmation button disappears', async () => {
    await component.selectFile(event(new File([text], 'team.json')));
    await settleFocus();
    const confirm = root.querySelector('.btn-primary') as HTMLButtonElement;
    confirm.focus();
    confirm.click();
    await settleFocus();
    expect(document.activeElement).toBe(root.querySelector('#backup-status'));
    expect(component.message).toContain('Se agregaron 1 personajes');
    expect(root.querySelector('.btn-primary')).toBeNull();
    expect(new DbzService().characters.some(c => c.name === 'Bulma')).toBeTrue();
  });

  it('focuses the import error and preserves the preview if a late conflict rejects confirmation', async () => {
    await component.selectFile(event(new File([text], 'team.json')));
    await settleFocus();
    new DbzService().addCharacter({ name: 'Gohan', power: 10 });
    const confirm = root.querySelector('.btn-primary') as HTMLButtonElement;
    confirm.focus();
    confirm.click();
    await settleFocus();
    expect(document.activeElement).toBe(root.querySelector('#backup-error'));
    expect(component.preview?.length).toBe(1);
    expect(new DbzService().characters.some(c => c.name === 'Bulma')).toBeFalse();
  });

  it('cancels a pending read, restores file focus and ignores its later result', async () => {
    let resolve!: (value: string) => void;
    const file = new File([text], 'slow.json');
    spyOn(file, 'text').and.returnValue(new Promise<string>(done => resolve = done));
    (root.querySelector('#backup-file') as HTMLInputElement).focus();
    const reading = component.selectFile(event(file));
    await settleFocus();
    const cancel = root.querySelector('#cancel-backup-read') as HTMLButtonElement;
    expect(root.querySelector('#backup-status')?.textContent).toContain('Leyendo copia');
    cancel.focus();
    cancel.click();
    await settleFocus();
    expect(document.activeElement).toBe(root.querySelector('#backup-file'));
    expect(root.querySelector('#cancel-backup-read')).toBeNull();
    expect(component.message).toContain('Lectura cancelada');
    const other = root.querySelector('button') as HTMLButtonElement;
    other.focus();
    resolve(text);
    await reading;
    await settleFocus();
    expect(document.activeElement).toBe(other);
    expect(component.preview).toBeNull();
    expect(component.reading).toBeFalse();
    expect(component.message).toContain('Lectura cancelada');
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
  });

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

  it('offers separate part downloads without starting them automatically and releases their URLs', fakeAsync(() => {
    spyOn(TestBed.inject(CharacterBackupService), 'serializeParts').and.returnValue([text, text]);
    const create = spyOn(URL, 'createObjectURL').and.returnValues('blob:part-1', 'blob:part-2');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const names: string[] = [];
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) { names.push(this.download); });
    component.download();
    fixture.detectChanges();
    expect(create).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Copia en 2 partes');
    const buttons = root.querySelectorAll<HTMLButtonElement>('#export-parts button');
    expect(buttons.length).toBe(2);
    buttons[0].click();
    fixture.detectChanges();
    expect(create).toHaveBeenCalledTimes(1);
    expect(component.exportParts.map(part => part.requested)).toEqual([true, false]);
    buttons[1].click();
    fixture.detectChanges();
    expect(names).toEqual(['dbz-personajes-parte-1-de-2.json', 'dbz-personajes-parte-2-de-2.json']);
    expect(root.textContent).toContain('Descarga solicitada: comprueba');
    expect(document.querySelector('a[download]')).toBeNull();
    tick(1000);
    expect(revoke).toHaveBeenCalledWith('blob:part-1');
    expect(revoke).toHaveBeenCalledWith('blob:part-2');
  }));

  it('keeps all parts from the same team snapshot even when the session changes between downloads', fakeAsync(() => {
    const backup = TestBed.inject(CharacterBackupService);
    const team = Array.from({ length: 10001 }, (_, index) => ({ name: 'Personaje ' + index, power: index }));
    const read = spyOnProperty(TestBed.inject(DbzService), 'characters', 'get').and.returnValue(team);
    const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:snapshot');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    component.download();
    fixture.detectChanges();
    const prepared = component.exportParts.map(part => part.text);
    read.and.returnValue([{ name: 'Otro equipo', power: 0 }]);
    (root.querySelectorAll<HTMLButtonElement>('#export-parts button')[1]).click();
    expect(component.exportParts.map(part => part.text)).toEqual(prepared);
    expect(backup.parse(component.exportParts[1].text)).toEqual([{ name: 'Personaje 10000', power: 10000 }]);
    expect((create.calls.mostRecent().args[0] as Blob).size).toBe(new Blob([prepared[1]]).size);
    expect(component.exportParts[0].requested).toBeFalse();
    tick(1000);
  }));

  it('preserves a failed part for retry and cleans up its temporary anchor and URL', fakeAsync(() => {
    spyOn(TestBed.inject(CharacterBackupService), 'serializeParts').and.returnValue([text, text]);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:retry');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const click = spyOn(HTMLAnchorElement.prototype, 'click').and.throwError('Download blocked');
    component.download();
    fixture.detectChanges();
    (root.querySelector('#export-parts button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.exportParts[0].requested).toBeFalse();
    expect(component.error).toBe('Download blocked');
    expect(component.exportParts.length).toBe(2);
    expect(document.querySelector('a[download]')).toBeNull();
    tick(1000);
    expect(revoke).toHaveBeenCalledWith('blob:retry');
    click.and.stub();
    (root.querySelector('#export-parts button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.exportParts[0].requested).toBeTrue();
    expect(component.error).toBe('');
    expect(TestBed.inject(DbzService).characters.length).toBe(3);
    tick(1000);
  }));

  it('replaces an old part list when preparing a new copy and clears it if preparation fails', fakeAsync(() => {
    const prepare = spyOn(TestBed.inject(CharacterBackupService), 'serializeParts').and.returnValue([text, text]);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:new-copy');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    component.preview = [{ name: 'Bulma', power: 0 }];
    component.download();
    fixture.detectChanges();
    expect(root.querySelector('#export-parts')).not.toBeNull();
    prepare.and.returnValue([text]);
    component.download();
    fixture.detectChanges();
    expect(root.querySelector('#export-parts')).toBeNull();
    expect(component.exportParts.length).toBe(1);
    expect(component.exportParts[0].filename).toBe('dbz-personajes.json');
    prepare.and.throwError('No se pudo preparar');
    component.download();
    fixture.detectChanges();
    expect(component.exportParts.length).toBe(0);
    expect(component.error).toBe('No se pudo preparar');
    expect(component.preview).toEqual([{ name: 'Bulma', power: 0 }]);
    tick(1000);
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
