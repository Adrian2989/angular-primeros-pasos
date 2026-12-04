import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { Character } from '../../interfaces/character.interface';
import { isValidCharacter } from '../../services/dbz.service';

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
  @Output() onNewCharacter = new EventEmitter<Character>();
  @Output() onUpdateCharacter = new EventEmitter<Character>();
  @Output() onCancel = new EventEmitter<void>();
  public character: Character = { name: '', power: 0 };
  public error = '';
  focusName(): void { this.nameInput?.nativeElement.focus(); }
  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['selectedCharacter'] && (!changes['saveVersion'] || changes['saveVersion'].firstChange)) return;
    this.character = this.selectedCharacter ? { ...this.selectedCharacter } : { name: '', power: 0 };
    this.error = '';
    this.form?.resetForm(this.character);
  }
  emitCharacter(): void {
    if (this.savingDisabled) return;
    if (!isValidCharacter(this.character)) {
      this.error = 'Escribe un nombre de 1 a 80 caracteres y un poder entero entre 0 y 9007199254740991.';
      return;
    }
    const character = { ...this.character, name: this.character.name.trim() };
    this.error = '';
    if (this.selectedCharacter) this.onUpdateCharacter.emit(character);
    else this.onNewCharacter.emit(character);
  }
}
