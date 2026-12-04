import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { MainLayoutComponent } from '../layout/main-layout.component';

export const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./features/auth/auth.module').then((m) => m.AuthModule)
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'bienvenida', pathMatch: 'full' },
      {
        path: 'bienvenida',
        loadChildren: () => import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule),
        data: { mode: 'welcome' }
      },
      {
        path: 'dashboard',
        loadChildren: () => import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule),
        canActivate: [roleGuard],
        data: { mode: 'dashboard', roles: ['Administrador'] }
      },
      {
        path: 'clientes',
        loadChildren: () => import('./features/clients/clients.module').then((m) => m.ClientsModule),
        canActivate: [roleGuard],
        data: { roles: ['Cajero'] }
      },
      {
        path: 'turnos',
        loadChildren: () => import('./features/turns/turns.module').then((m) => m.TurnsModule),
        canActivate: [roleGuard],
        data: { roles: ['Gestor', 'Administrador'] }
      },
      {
        path: 'caja',
        loadChildren: () => import('./features/cash-contracts/cash-contracts.module').then((m) => m.CashContractsModule),
        canActivate: [roleGuard],
        data: { roles: ['Cajero'] }
      },
      {
        path: 'usuarios',
        loadChildren: () => import('./features/users/users.module').then((m) => m.UsersModule),
        canActivate: [roleGuard],
        data: { roles: ['Administrador', 'Gestor'] }
      },
      { path: '**', redirectTo: 'bienvenida' }
    ]
  }
];
