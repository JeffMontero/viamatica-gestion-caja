import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TurnsComponent } from './turns.component';

const routes: Routes = [{ path: '', component: TurnsComponent }];

@NgModule({
  imports: [RouterModule.forChild(routes), TurnsComponent]
})
export class TurnsModule {}
