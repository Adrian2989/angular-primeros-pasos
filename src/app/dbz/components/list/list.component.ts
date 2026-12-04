import { Component, Input, Output, EventEmitter } from '@angular/core';
import { Character } from '../../interfaces/character.interface';
@Component({ selector: 'dbz-list', templateUrl: './list.component.html', styleUrls: ['./list.component.css'] })
export class ListComponent {
  @Input() characterList: Character[] = [];
  @Input() deletingDisabled = false;
  @Output() onDelete = new EventEmitter<string>();
  @Output() onEdit = new EventEmitter<Character>();
  onDeleteCharacter(id?: string): void { if (id) this.onDelete.emit(id); }
  trackCharacter(index: number, character: Character): string | number { return character.id ?? index; }
}
