import { AfterViewChecked, Component, ElementRef, Input, OnDestroy, ViewChild } from '@angular/core';
import { Character } from '../../interfaces/character.interface';
import { CharacterBackupService, MAX_BACKUP_BYTES } from '../../services/character-backup.service';

@Component({ selector: 'dbz-backup', templateUrl: './backup.component.html' })
export class BackupComponent implements AfterViewChecked, OnDestroy {
  @Input() importDisabled = false;
  @Input() filteredCharactersProvider: (() => readonly Character[]) | null = null;
  @Input() filteredCount = 0;
  public exportScope: 'team' | 'filtered' = 'team';
  public exportedCount = 0;
  public preview: readonly Character[] | null = null;
  public readonly previewPageSize = 20;
  private requestedPreviewPage = 1;
  get previewView(): { characters: Character[]; total: number; first: number; last: number; page: number; pages: number; pageOptions: number[] } {
    const characters = this.preview ?? [];
    const pages = Math.max(1, Math.ceil(characters.length / this.previewPageSize));
    const page = Math.min(this.requestedPreviewPage, pages);
    const offset = (page - 1) * this.previewPageSize;
    return { characters: characters.slice(offset, offset + this.previewPageSize), total: characters.length,
      first: characters.length ? offset + 1 : 0, last: Math.min(offset + this.previewPageSize, characters.length),
      page, pages, pageOptions: Array.from({ length: pages }, (_, index) => index + 1) };
  }
  goToPreviewPage(page: number): void {
    if (!Number.isSafeInteger(page)) return;
    this.requestedPreviewPage = Math.max(1, Math.min(page, this.previewView.pages));
    this.focusAfterRender = { kind: 'previewPage' };
  }
  public error = '';
  public message = '';
  public reading = false;
  public skipDuplicates = true;
  public exportParts: { text: string; filename: string; requested: boolean }[] = [];
  private cachedImportPlan: {
    preview: readonly Character[] | null; skipDuplicates: boolean; revision: number;
    plan: { characters: Character[]; skipped: number };
  } | null = null;
  get importPlan(): { characters: Character[]; skipped: number } {
    const revision = this.backup.teamRevision;
    const cached = this.cachedImportPlan;
    if (cached && cached.preview === this.preview && cached.skipDuplicates === this.skipDuplicates
      && cached.revision === revision) return cached.plan;
    const plan = this.backup.planImport(this.preview ?? [], this.skipDuplicates);
    this.cachedImportPlan = { preview: this.preview, skipDuplicates: this.skipDuplicates, revision, plan };
    return plan;
  }
  private request = 0;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('previewHeading') previewHeading?: ElementRef<HTMLHeadingElement>;
  @ViewChild('previewPageSummary') previewPageSummary?: ElementRef<HTMLParagraphElement>;
  @ViewChild('backupError') backupError?: ElementRef<HTMLParagraphElement>;
  @ViewChild('backupStatus') backupStatus?: ElementRef<HTMLParagraphElement>;
  private focusAfterRender: { kind: 'file' | 'preview' | 'previewPage' | 'error' | 'status'; from?: HTMLElement } | null = null;
  private focusRequest = 0;
  private destroyed = false;
  constructor(private backup: CharacterBackupService) {}

  ngAfterViewChecked(): void {
    const target = this.focusAfterRender;
    this.focusAfterRender = null;
    if (!target) return;
    const request = ++this.focusRequest;
    // Wait for conditional content and form-control state changes to finish rendering.
    Promise.resolve().then(() => {
      if (this.destroyed || request !== this.focusRequest) return;
      if (target.from && document.activeElement !== target.from) return;
      const element = target.kind === 'file' ? this.fileInput : target.kind === 'preview'
        ? this.previewHeading : target.kind === 'previewPage' ? this.previewPageSummary
          : target.kind === 'error' ? this.backupError : this.backupStatus;
      element?.nativeElement.focus();
    });
  }

  download(): void {
    this.prepareDownload(false);
  }

  downloadFiltered(): void {
    this.prepareDownload(true);
  }

  private prepareDownload(filtered: boolean): void {
    this.error = '';
    this.message = '';
    this.exportParts = [];
    this.exportScope = filtered ? 'filtered' : 'team';
    this.exportedCount = 0;
    try {
      const characters = filtered ? this.filteredCharactersProvider?.() : undefined;
      if (filtered && !characters?.length) {
        this.message = 'No hay resultados para exportar. Revisa la búsqueda y el rango de poder.';
        return;
      }
      const parts = characters ? this.backup.serializeParts(characters) : this.backup.serializeParts();
      this.exportedCount = characters?.length ?? 0;
      const stem = filtered ? 'dbz-resultados' : 'dbz-personajes';
      this.exportParts = parts.map((text, index) => ({ text, requested: false,
        filename: parts.length === 1 ? stem + '.json' : stem + '-parte-' + (index + 1) + '-de-' + parts.length + '.json'
      }));
      if (parts.length === 1) this.downloadPart(0);
      else this.message = 'Se prepararon ' + parts.length + ' partes. Descarga cada archivo para conservar '
        + (filtered ? 'todos los resultados exportados.' : 'el equipo completo.');
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo preparar la copia.';
    }
  }

  downloadPart(index: number): void {
    const part = this.exportParts[index];
    if (!Number.isSafeInteger(index) || !part) return;
    this.error = '';
    this.message = '';
    let url: string | undefined;
    try {
      const blob = new Blob([part.text], { type: 'application/json;charset=utf-8' });
      url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = part.filename;
      document.body.appendChild(anchor);
      try { anchor.click(); } finally { anchor.remove(); }
      part.requested = true;
      this.message = 'Se solicitó la descarga de ' + part.filename + '. Comprueba que el archivo se guardó.';
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo descargar la copia.';
    } finally {
      if (url) {
        const objectUrl = url;
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    }
  }

  async selectFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const request = ++this.request;
    this.focusAfterRender = null;
    this.focusRequest++;
    const origin = this.fileInput?.nativeElement;
    const followRead = origin && document.activeElement === origin ? origin : undefined;
    this.skipDuplicates = true;
    this.cachedImportPlan = null;
    this.preview = null;
    this.requestedPreviewPage = 1;
    this.error = '';
    this.message = '';
    this.reading = false;
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      this.error = 'El archivo supera el límite de 1 MiB.';
      if (followRead) this.focusAfterRender = { kind: 'error', from: followRead };
      return;
    }
    this.reading = true;
    try {
      const text = await file.text();
      if (request !== this.request) return;
      this.preview = this.backup.parse(text);
    } catch (error) {
      if (request === this.request) {
        this.error = error instanceof Error ? error.message : 'No se pudo leer el archivo.';
      }
    } finally {
      if (request === this.request) {
        this.reading = false;
        if (followRead) this.focusAfterRender = { kind: this.error ? 'error' : 'preview', from: followRead };
      }
    }
  }

  confirmImport(): void {
    if (this.importDisabled || !this.preview?.length) return;
    // Recompute against the current team, which may have changed since the preview opened.
    const plan = this.backup.planImport(this.preview, this.skipDuplicates);
    const count = plan.characters.length;
    if (!count) return;
    if (!this.backup.restore(plan.characters)) {
      this.error = 'No se pudieron importar los personajes.';
      this.focusAfterRender = { kind: 'error' };
      return;
    }
    this.cancel();
    this.message = 'Se agregaron ' + count + ' personajes. Los existentes se conservaron.';
    if (plan.skipped) this.message += ' Se omitieron ' + plan.skipped + ' duplicados.';
    this.focusAfterRender = { kind: 'status' };
  }

  cancel(): void {
    const wasReading = this.reading;
    this.request++;
    this.cachedImportPlan = null;
    this.preview = null;
    this.requestedPreviewPage = 1;
    this.error = '';
    this.message = (wasReading ? 'Lectura cancelada.' : 'Importación cancelada.') + ' No se modificó el equipo.';
    this.reading = false;
    this.focusAfterRender = { kind: 'file' };
  }
  ngOnDestroy(): void { this.request++; this.destroyed = true; this.cachedImportPlan = null; }
}
