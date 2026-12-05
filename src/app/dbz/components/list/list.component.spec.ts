import { TestBed } from '@angular/core/testing';
import { DbzModule } from '../../dbz.module';
import { ListComponent } from './list.component';

describe('Character power presentation', () => {
  it('formats powers using Spanish grouping while preserving the numeric records', async () => {
    await TestBed.configureTestingModule({ imports: [DbzModule] }).compileComponents();
    const fixture = TestBed.createComponent(ListComponent);
    const characters = [{ id: 'one', name: 'Goku', power: 9500 }, { id: 'two', name: 'Bulma', power: 0 },
      { id: 'three', name: 'Vegeta', power: 1234567 }];
    fixture.componentInstance.characterList = characters;
    fixture.detectChanges();
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('li'));
    expect(rows[0].textContent).toContain('Poder: 9.500');
    expect(rows[1].textContent).toContain('Poder: 0');
    expect(rows[2].textContent).toContain('Poder: 1.234.567');
    expect(characters.map(character => character.power)).toEqual([9500, 0, 1234567]);
  });
});
