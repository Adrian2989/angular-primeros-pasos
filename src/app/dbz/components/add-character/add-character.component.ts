import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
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
  @Output() onNewCharacter = new EventEmitter<Character>();
  @Output() onUpdateCharacter = new EventEmitter<Character>();
  @Output() onCancel = new EventEmitter<void>();
  public character: Character = { name: '', power: 0 };
  public error = '';
  ngOnChanges(): void {
    this.character = this.selectedCharacter ? { ...this.selectedCharacter } : { name: '', power: 0 };
    this.error = '';
  }
  emitCharacter(form: NgForm): void {
    if (!isValidCharacter(this.character)) {
      this.error = 'Escribe un nombre de 1 a 80 caracteres y un poder entero entre 0 y 9007199254740991.';
      return;
    }
    const character = { ...this.character, name: this.character.name.trim() };
    if (this.selectedCharacter) this.onUpdateCharacter.emit(character);
    else this.onNewCharacter.emit(character);
    this.character = { name: '', power: 0 };
    this.error = '';
    form.resetForm(this.character);
  }
}
