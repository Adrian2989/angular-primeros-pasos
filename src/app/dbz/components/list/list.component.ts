import { Component, ElementRef, Input, Output, EventEmitter, QueryList, ViewChildren } from '@angular/core';
import { Character } from '../../interfaces/character.interface';
@Component({ selector: 'dbz-list', templateUrl: './list.component.html', styleUrls: ['./list.component.css'] })
export class ListComponent {
  @Input() characterList: Character[] = [];
  @Input() deletingDisabled = false;
  @ViewChildren('editButton') editButtons?: QueryList<ElementRef<HTMLButtonElement>>;
  @Output() onDelete = new EventEmitter<string>();
  @Output() onEdit = new EventEmitter<Character>();
  onDeleteCharacter(id?: string): void { if (id) this.onDelete.emit(id); }
  focusEditButton(id?: string): boolean {
    if (!id) return false;
    const index = this.characterList.findIndex(character => character.id === id);
    const button = index < 0 ? undefined : this.editButtons?.get(index)?.nativeElement;
    if (!button) return false;
    button.focus();
    return true;
  }
  trackCharacter(index: number, character: Character): string | number { return character.id ?? index; }
}
