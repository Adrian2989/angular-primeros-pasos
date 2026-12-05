import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { Character } from '../../interfaces/character.interface';
import { FRACTIONAL_POWER_ERROR, hasFractionalPowerInput, validateCharacter } from '../../validators/character-validation';

@Component({
  selector: 'dbz-add-character',
  templateUrl: './add-character.component.html',
  styleUrls: ['./add-character.component.css']
})
export class AddCharacterComponent implements OnChanges {
  @Input() selectedCharacter: Character | null = null;
  @Input() saveVersion = 0;
  @Input() savingDisabled = false;
  @ViewChild('characterForm') form?: NgForm;
  @ViewChild('nameInput') nameInput?: ElementRef<HTMLInputElement>;
  @ViewChild('powerInput') powerInput?: ElementRef<HTMLInputElement>;
  @Output() onNewCharacter = new EventEmitter<Character>();
  @Output() onUpdateCharacter = new EventEmitter<Character>();
  @Output() onCancel = new EventEmitter<void>();
  @Output() onDiscardDraft = new EventEmitter<void>();
  public character: Character = { name: '', power: 0 };
  public submitted = false;
  get hasUnsavedChanges(): boolean {
    const original = this.selectedCharacter ?? { name: '', power: 0 };
    return this.character.name !== original.name || this.character.power !== original.power || !!this.rawPowerError;
  }
  get nameError(): string | null { return this.submitted ? validateCharacter(this.character).name : null; }
  private get rawPowerError(): string | null {
    const text = this.powerInput?.nativeElement.value;
    return text !== undefined && hasFractionalPowerInput(text) ? FRACTIONAL_POWER_ERROR : null;
  }
  get powerError(): string | null { return this.submitted ? validateCharacter(this.character).power || this.rawPowerError : null; }
  get error(): string { return this.nameError || this.powerError ? 'Revisa los campos marcados antes de guardar.' : ''; }
  focusName(): void { this.nameInput?.nativeElement.focus(); }
  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['selectedCharacter'] && (!changes['saveVersion'] || changes['saveVersion'].firstChange)) return;
    this.character = this.selectedCharacter ? { ...this.selectedCharacter } : { name: '', power: 0 };
    this.submitted = false;
    this.form?.resetForm(this.character);
  }
  emitCharacter(): void {
    if (this.savingDisabled) return;
    this.submitted = true;
    const errors = validateCharacter(this.character);
    if (errors.name || errors.power || this.rawPowerError) {
      if (errors.name) this.focusName();
      else this.powerInput?.nativeElement.focus();
      return;
    }
    const character = { ...this.character, name: this.character.name.trim() };
    if (this.selectedCharacter) this.onUpdateCharacter.emit(character);
    else this.onNewCharacter.emit(character);
  }
}
