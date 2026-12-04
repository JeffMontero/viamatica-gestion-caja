import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';

interface CashSummaryItem {
  cashId: number;
  cashDescription: string;
  active: string;
  activeUserId: number | null;
  turnsToday: number;
}

interface PendingApprovalItem {
  userId: number;
  username: string;
  email: string;
  role: string;
  creationDate: string;
}

interface UserIndicators {
  totalUsers: number;
  activeSessions: number;
  inactiveSessions: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
}

interface CashierSummaryItem {
  userId: number;
  username: string;
  isSessionActive: boolean;
  userStatusId: string;
  turnsAssigned: number;
  turnsAttended: number;
}

interface GestorSummaryItem {
  userId: number;
  username: string;
  isSessionActive: boolean;
  userStatusId: string;
  turnsCreated: number;
  turnsAttended: number;
}

interface TurnsSummaryResponse {
  date: string;
  turnsTodayCount: number;
  attendedTodayCount: number;
  pendingApprovalsCount: number;
  pendingApprovals: PendingApprovalItem[];
  userIndicators: UserIndicators;
  cashesSummary: CashSummaryItem[];
  cajerosSummary: CashierSummaryItem[];
  gestoresSummary: GestorSummaryItem[];
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1>{{ isWelcomeMode ? 'Bienvenido, ' + (user?.username ?? '') : 'Dashboard Administrativo' }}</h1>
          <p class="subtitle">
            @if (isWelcomeMode) {
              Rol: <strong>{{ user?.role }}</strong> — Resumen diario de tu actividad en el sistema.
            } @else {
              Indicadores de sesiones, usuarios, cajas, cajeros y gestores filtrados por fecha.
            }
          </p>
        </div>

        @if (!isWelcomeMode) {
          <div class="date-filter">
            <label for="summaryDate">Fecha:</label>
            <input id="summaryDate" type="date" [(ngModel)]="selectedDate" (change)="loadSummary()" />
          </div>
        }
      </header>

      @if (errorMsg()) {
        <div class="alert error">{{ errorMsg() }}</div>
      }

      @if (loading()) {
        <p class="muted">Cargando indicadores...</p>
      } @else if (summary(); as s) {
        <section class="kpis">
          <div class="kpi-card">
            <span>{{ isGestor ? 'Turnos asignados por ti hoy' : (isCajero ? 'Tus turnos hoy' : 'Turnos del día') }}</span>
            <strong>{{ s.turnsTodayCount }}</strong>
          </div>
          <div class="kpi-card">
            <span>{{ isGestor ? 'Turnos atendidos (tus asignados)' : 'Turnos atendidos hoy' }}</span>
            <strong>{{ s.attendedTodayCount }}</strong>
          </div>
          @if (isAdmin || isGestor) {
            <div class="kpi-card">
              <span>{{ isGestor ? 'Tus usuarios pendientes' : 'Usuarios pendientes de aprobación' }}</span>
              <strong>{{ s.pendingApprovalsCount }}</strong>
            </div>
          }
        </section>

        @if (!isWelcomeMode && isAdmin) {
          <section class="kpis">
            <div class="kpi-card">
              <span>Sesiones activas</span>
              <strong class="ok-num">{{ s.userIndicators.activeSessions }}</strong>
            </div>
            <div class="kpi-card">
              <span>Sesiones inactivas</span>
              <strong>{{ s.userIndicators.inactiveSessions }}</strong>
            </div>
            <div class="kpi-card">
              <span>Usuarios activos / inactivos</span>
              <strong>{{ s.userIndicators.activeUsers }} / {{ s.userIndicators.inactiveUsers }}</strong>
            </div>
            <div class="kpi-card">
              <span>Usuarios bloqueados</span>
              <strong class="warn-num">{{ s.userIndicators.lockedUsers }}</strong>
            </div>
          </section>
        }

        @if (isWelcomeMode) {
          <section class="panel">
            <h2>Accesos rápidos</h2>
            <div class="quick-actions">
              @if (isAdmin) {
                <a routerLink="/dashboard" class="action-btn">Ver Dashboard Completo</a>
                <a routerLink="/usuarios" class="action-btn secondary">Gestión de Usuarios</a>
              }
              @if (isGestor) {
                <a routerLink="/turnos" class="action-btn">Asignación de Turnos y Cajas</a>
                <a routerLink="/usuarios" class="action-btn secondary">Registrar Usuarios</a>
              }
              @if (isCajero) {
                <a routerLink="/caja" class="action-btn">Procesos de Caja</a>
                <a routerLink="/clientes" class="action-btn secondary">Mantenimiento de Clientes</a>
              }
            </div>
          </section>

          @if (isGestor) {
            <section class="panel">
              <h2>Usuarios creados pendientes de aprobación</h2>
              <table class="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Usuario</th>
                    <th>Correo</th>
                    <th>Rol</th>
                    <th>Fecha creación</th>
                  </tr>
                </thead>
                <tbody>
                  @for (u of s.pendingApprovals; track u.userId) {
                    <tr>
                      <td>#{{ u.userId }}</td>
                      <td><code>{{ u.username }}</code></td>
                      <td>{{ u.email }}</td>
                      <td>{{ u.role }}</td>
                      <td>{{ u.creationDate | date: 'short' }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="5" class="muted">No tienes usuarios pendientes de aprobación.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </section>
          }
        }

        <section class="panel">
          <h2>Estado de Cajas</h2>
          <table class="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Caja</th>
                <th>Estado</th>
                <th>Usuario activo</th>
                <th>Turnos en fecha</th>
              </tr>
            </thead>
            <tbody>
              @for (cash of s.cashesSummary; track cash.cashId) {
                <tr>
                  <td>{{ cash.cashId }}</td>
                  <td>{{ cash.cashDescription }}</td>
                  <td>
                    <span class="badge" [class.ok]="cash.active === 'S'">
                      {{ cash.active === 'S' ? 'Activa' : 'Inactiva' }}
                    </span>
                  </td>
                  <td>{{ cash.activeUserId ? ('Usuario #' + cash.activeUserId) : 'Libre' }}</td>
                  <td>{{ cash.turnsToday }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>

        @if (!isWelcomeMode && isAdmin) {
          <div class="split-panels">
            <section class="panel">
              <h2>Indicadores de Cajeros</h2>
              <table class="table">
                <thead>
                  <tr>
                    <th>Cajero</th>
                    <th>Sesión</th>
                    <th>Asignados</th>
                    <th>Atendidos</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of s.cajerosSummary; track c.userId) {
                    <tr>
                      <td><strong>{{ c.username }}</strong></td>
                      <td>
                        <span class="badge" [class.ok]="c.isSessionActive">
                          {{ c.isSessionActive ? 'Activa' : 'Inactiva' }}
                        </span>
                      </td>
                      <td>{{ c.turnsAssigned }}</td>
                      <td>{{ c.turnsAttended }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="muted">Sin cajeros registrados.</td></tr>
                  }
                </tbody>
              </table>
            </section>

            <section class="panel">
              <h2>Indicadores de Gestores</h2>
              <table class="table">
                <thead>
                  <tr>
                    <th>Gestor</th>
                    <th>Sesión</th>
                    <th>Turnos creados</th>
                    <th>Atendidos</th>
                  </tr>
                </thead>
                <tbody>
                  @for (g of s.gestoresSummary; track g.userId) {
                    <tr>
                      <td><strong>{{ g.username }}</strong></td>
                      <td>
                        <span class="badge" [class.ok]="g.isSessionActive">
                          {{ g.isSessionActive ? 'Activa' : 'Inactiva' }}
                        </span>
                      </td>
                      <td>{{ g.turnsCreated }}</td>
                      <td>{{ g.turnsAttended }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="muted">Sin gestores registrados.</td></tr>
                  }
                </tbody>
              </table>
            </section>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 1.5rem; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
    h1 { margin: 0 0 0.25rem; font-size: 1.5rem; }
    .subtitle, .muted { color: #94a3b8; margin: 0; font-size: 0.92rem; }
    .date-filter { display: flex; align-items: center; gap: 0.5rem; }
    .date-filter input {
      background: #1e293b; color: #f8fafc; border: 1px solid #475569;
      border-radius: 8px; padding: 0.45rem 0.65rem;
    }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; }
    .kpi-card {
      background: #1e293b; border: 1px solid #334155; border-radius: 10px;
      padding: 1.15rem; display: flex; flex-direction: column; gap: 0.4rem;
    }
    .kpi-card span { color: #94a3b8; font-size: 0.85rem; }
    .kpi-card strong { font-size: 1.8rem; color: #60a5fa; }
    .kpi-card strong.ok-num { color: #6ee7b7; }
    .kpi-card strong.warn-num { color: #fca5a5; }
    .split-panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1.25rem; }
    .panel {
      background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 1.25rem;
    }
    .panel h2 { margin: 0 0 1rem; font-size: 1.1rem; }
    .quick-actions { display: flex; gap: 0.75rem; flex-wrap: wrap; }
    .action-btn {
      text-decoration: none; background: #2563eb; color: #fff;
      padding: 0.6rem 1rem; border-radius: 8px; font-size: 0.9rem; font-weight: 500;
    }
    .action-btn.secondary { background: #334155; }
    .table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.6rem 0.75rem; border-bottom: 1px solid #334155; }
    th { color: #94a3b8; font-weight: 600; }
    .badge { padding: 0.2rem 0.55rem; border-radius: 999px; font-size: 0.78rem; background: #475569; }
    .badge.ok { background: rgba(34, 197, 94, 0.2); color: #86efac; }
    .alert.error { padding: 0.75rem 1rem; border-radius: 8px; background: rgba(239, 68, 68, 0.15); border: 1px solid #ef4444; color: #fca5a5; }
  `]
})
export class DashboardComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);

  user = this.authService.getCurrentUser();
  isAdmin = this.user?.role === 'Administrador';
  isGestor = this.user?.role === 'Gestor';
  isCajero = this.user?.role === 'Cajero';
  isWelcomeMode = (this.route.snapshot.data['mode'] ?? this.route.parent?.snapshot.data['mode']) === 'welcome';
  selectedDate = new Date().toISOString().slice(0, 10);
  summary = signal<TurnsSummaryResponse | null>(null);
  loading = signal(false);
  errorMsg = signal('');

  ngOnInit(): void {
    this.loadSummary();
  }

  loadSummary(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    const query = this.isWelcomeMode ? '' : `?date=${this.selectedDate}`;
    this.http.get<TurnsSummaryResponse>(`${environment.apiUrl}/TurnsAndCash/summary${query}`).subscribe({
      next: (data) => {
        this.summary.set(data);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMsg.set(err?.error?.message ?? 'No se pudieron cargar los indicadores.');
      }
    });
  }
}
