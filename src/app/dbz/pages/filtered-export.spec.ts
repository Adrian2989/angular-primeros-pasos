import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DbzModule } from '../dbz.module';
import { BackupComponent } from '../components/backup/backup.component';
import { CHARACTER_STORAGE_KEY, DbzService } from '../services/dbz.service';
import { CharacterBackupService, MAX_BACKUP_BYTES } from '../services/character-backup.service';
import { MainPageComponent } from './main-page.component';

describe('Exporting filtered search results', () => {
  let fixture: ComponentFixture<MainPageComponent>;
  let root: HTMLElement;
  let files: { blob: Blob; filename: string }[];
  let releases: Promise<void>[];
  let finishRelease: Map<string, () => void>;
  beforeEach(async () => {
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
    files = [];
    releases = [];
    finishRelease = new Map();
    let nextUrl = 0;
    const blobs = new Map<string, Blob>();
    spyOn(URL, 'createObjectURL').and.callFake((value: Blob | MediaSource) => {
      const url = 'blob:filtered-test-' + ++nextUrl;
      blobs.set(url, value as Blob);
      releases.push(new Promise<void>(resolve => finishRelease.set(url, resolve)));
      return url;
    });
    spyOn(URL, 'revokeObjectURL').and.callFake(url => finishRelease.get(url)?.());
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) {
      files.push({ blob: blobs.get(this.href)!, filename: this.download });
    });
    await TestBed.configureTestingModule({ imports: [DbzModule] }).compileComponents();
    fixture = TestBed.createComponent(MainPageComponent);
    root = fixture.nativeElement;
    await settle();
  });
  afterEach(async () => {
    await Promise.all(releases);
    localStorage.removeItem(CHARACTER_STORAGE_KEY);
  });
  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function input(selector: string, value: string): Promise<void> {
    const field = root.querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  }
  async function click(selector: string): Promise<void> {
    (root.querySelector(selector) as HTMLButtonElement).click();
    await settle();
  }
  function backup(): BackupComponent {
    return fixture.debugElement.query(By.directive(BackupComponent)).componentInstance;
  }

  it('exports all matching pages in the chosen order while preserving the team, draft and filters', async () => {
    const dbz = TestBed.inject(DbzService);
    dbz.characters.forEach(character => dbz.deleteCharacterById(character.id!));
    dbz.addCharacters(Array.from({ length: 45 }, (_, power) => ({ name: 'Personaje ' + power, power })));
    dbz.addCharacter({ name: 'Otro', power: 20 });
    await input('#character-search', 'personaje');
    await input('#character-name', 'Borrador sin guardar');
    const page = fixture.componentInstance;
    page.minimumPower = '10';
    page.maximumPower = '40';
    page.onApplyPowerRange();
    page.onSortChange('power-desc');
    page.goToPage(2);
    await settle();
    const team = dbz.characters;
    const stored = localStorage.getItem(CHARACTER_STORAGE_KEY);
    const undo = dbz.undoCount;
    expect(root.querySelector('#download-filtered-backup')?.textContent).toContain('31 resultados');
    await click('#download-filtered-backup');
    expect(files.length).toBe(1);
    expect(files[0].filename).toBe('dbz-resultados.json');
    const exported = TestBed.inject(CharacterBackupService).parse(await files[0].blob.text());
    expect(exported.map(character => character.power)).toEqual(Array.from({ length: 31 }, (_, index) => 40 - index));
    expect(exported.every(character => character.id === undefined)).toBeTrue();
    expect(dbz.characters).toEqual(team);
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBe(stored);
    expect(dbz.undoCount).toBe(undo);
    expect(page.listView.page).toBe(2);
    expect(page.query).toBe('personaje');
    expect(page.sortBy).toBe('power-desc');
    expect((root.querySelector('#character-name') as HTMLInputElement).value).toBe('Borrador sin guardar');
    expect(root.querySelector('#filtered-export-snapshot')?.textContent).toContain('No es una copia completa');
    expect(root.querySelector('a[download]')).toBeNull();
  });

  it('keeps the complete team export independent from the active search', async () => {
    const team = TestBed.inject(DbzService).characters;
    await input('#character-search', 'goku');
    await click('#download-team-backup');
    expect(files[0].filename).toBe('dbz-personajes.json');
    expect(TestBed.inject(CharacterBackupService).parse(await files[0].blob.text())).toEqual(
      team.map(({ name, power }) => ({ name, power })));
    expect(root.querySelector('#filtered-export-snapshot')).toBeNull();
  });

  it('does not produce a filtered file for zero results, including direct method calls', async () => {
    await input('#character-search', 'sin resultados');
    expect((root.querySelector('#download-filtered-backup') as HTMLButtonElement).disabled).toBeTrue();
    await click('#download-filtered-backup');
    backup().downloadFiltered();
    await settle();
    expect(files.length).toBe(0);
    expect(backup().exportParts).toEqual([]);
    expect(backup().message).toContain('No hay resultados');
    expect(localStorage.getItem(CHARACTER_STORAGE_KEY)).toBeNull();
  });

  it('keeps multipart results from one snapshot even if filters and the team change between downloads', async () => {
    const dbz = TestBed.inject(DbzService);
    dbz.addCharacters(Array.from({ length: 10001 }, (_, power) => ({ name: 'Selección ' + power, power })));
    await input('#character-search', 'seleccion');
    await click('#download-filtered-backup');
    expect(files.length).toBe(0);
    expect(backup().exportParts.length).toBe(2);
    expect(backup().exportedCount).toBe(10001);
    const contents = backup().exportParts.map(part => part.text);
    await click('#export-parts button');
    await input('#character-search', 'goku');
    dbz.addCharacter({ name: 'Selección posterior', power: 20000 });
    backup().downloadPart(1);
    await settle();
    expect(files.map(file => file.filename)).toEqual(['dbz-resultados-parte-1-de-2.json', 'dbz-resultados-parte-2-de-2.json']);
    expect(await Promise.all(files.map(file => file.blob.text()))).toEqual(contents);
    expect(files.every(file => file.blob.size <= MAX_BACKUP_BYTES)).toBeTrue();
    const exported = contents.flatMap(text => TestBed.inject(CharacterBackupService).parse(text));
    expect(exported.length).toBe(10001);
    expect(exported[0].name).toBe('Selección 0');
    expect(exported[10000].name).toBe('Selección 10000');
    expect(exported.some(character => character.name === 'Selección posterior')).toBeFalse();
  });

  it('rechecks the current selection on each new filtered download and reports failures without modifying the team', async () => {
    const dbz = TestBed.inject(DbzService);
    const team = dbz.characters;
    await input('#character-search', 'goku');
    await click('#download-filtered-backup');
    await input('#character-search', 'vegeta');
    await click('#download-filtered-backup');
    expect(TestBed.inject(CharacterBackupService).parse(await files[1].blob.text()).map(character => character.name)).toEqual(['Vegeta']);
    spyOn(TestBed.inject(CharacterBackupService), 'serializeParts').and.throwError('No se pudo preparar');
    await click('#download-filtered-backup');
    expect(backup().error).toBe('No se pudo preparar');
    expect(backup().exportParts).toEqual([]);
    expect(files.length).toBe(2);
    expect(dbz.characters).toEqual(team);
  });
});
