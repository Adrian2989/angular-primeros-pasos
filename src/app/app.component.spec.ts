import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { DbzModule } from './dbz/dbz.module';

describe('AppComponent', () => {
  it('renders the character manager', async () => {
    await TestBed.configureTestingModule({ declarations: [AppComponent], imports: [DbzModule] }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Personajes');
  });
});
