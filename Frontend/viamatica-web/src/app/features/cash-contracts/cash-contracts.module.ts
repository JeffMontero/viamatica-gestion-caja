import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CashContractsComponent } from './cash-contracts.component';

const routes: Routes = [{ path: '', component: CashContractsComponent }];

@NgModule({
  imports: [RouterModule.forChild(routes), CashContractsComponent]
})
export class CashContractsModule {}
