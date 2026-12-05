import { LOCALE_ID, NgModule } from '@angular/core';
import { CommonModule, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { FormsModule } from '@angular/forms';

import { MainPageComponent } from './pages/main-page.component';
import { ListComponent } from './components/list/list.component';
import { AddCharacterComponent } from './components/add-character/add-character.component';
import { BackupComponent } from './components/backup/backup.component';
registerLocaleData(localeEs);



@NgModule({
  providers: [{ provide: LOCALE_ID, useValue: 'es' }],
  declarations: [
    MainPageComponent,
    ListComponent,
    AddCharacterComponent,
    BackupComponent
  ],
  exports: [
    MainPageComponent
  ],
  imports: [
    CommonModule,
    FormsModule
  ]
})
export class DbzModule { }
