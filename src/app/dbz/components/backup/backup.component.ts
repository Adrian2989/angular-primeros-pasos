import { Component, Input, OnDestroy } from '@angular/core';
import { Character } from '../../interfaces/character.interface';
import { CharacterBackupService, MAX_BACKUP_BYTES } from '../../services/character-backup.service';

@Component({ selector: 'dbz-backup', templateUrl: './backup.component.html' })
export class BackupComponent implements OnDestroy {
  @Input() importDisabled = false;
  public preview: Character[] | null = null;
  public error = '';
  public message = '';
  public reading = false;
  public skipDuplicates = true;
  public exportParts: { text: string; filename: string; requested: boolean }[] = [];
  get importPlan(): { characters: Character[]; skipped: number } {
    return this.backup.planImport(this.preview ?? [], this.skipDuplicates);
  }
  private request = 0;
  constructor(private backup: CharacterBackupService) {}

  download(): void {
    this.error = '';
    this.message = '';
    this.exportParts = [];
    try {
      const parts = this.backup.serializeParts();
      this.exportParts = parts.map((text, index) => ({ text, requested: false,
        filename: parts.length === 1 ? 'dbz-personajes.json' : 'dbz-personajes-parte-' + (index + 1) + '-de-' + parts.length + '.json'
      }));
      if (parts.length === 1) this.downloadPart(0);
      else this.message = 'Se prepararon ' + parts.length + ' partes. Descarga cada archivo para conservar el equipo completo.';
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
    this.skipDuplicates = true;
    this.preview = null;
    this.error = '';
    this.message = '';
    this.reading = false;
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      this.error = 'El archivo supera el límite de 1 MiB.';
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
      if (request === this.request) this.reading = false;
    }
  }

  confirmImport(): void {
    if (this.importDisabled || !this.preview?.length) return;
    // Recompute against the current team, which may have changed since the preview opened.
    const plan = this.importPlan;
    const count = plan.characters.length;
    if (!count) return;
    if (!this.backup.restore(plan.characters)) {
      this.error = 'No se pudieron importar los personajes.';
      return;
    }
    this.cancel();
    this.message = 'Se agregaron ' + count + ' personajes. Los existentes se conservaron.';
    if (plan.skipped) this.message += ' Se omitieron ' + plan.skipped + ' duplicados.';
  }

  cancel(): void {
    this.request++;
    this.preview = null;
    this.error = '';
    this.message = '';
    this.reading = false;
  }
  ngOnDestroy(): void { this.request++; }
}
