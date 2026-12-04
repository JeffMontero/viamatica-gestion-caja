import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';

interface AssignedCashUser {
  userId: number;
  username: string;
}

interface CashOption {
  cashId: number;
  cashDescription: string;
  active: string;
  assignedUsersCount?: number;
  assignedUsers?: AssignedCashUser[];
}

interface CajeroOption {
  userId: number;
  username: string;
  email: string;
}

interface TurnItem {
  turnId: number;
  description: string;
  date: string;
  cashId: number;
  attentionTypeId: string;
  attentionStatusId: number;
  cash?: { cashDescription: string };
  attentionStatus?: { description: string };
}

@Component({
  selector: 'app-turns',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="module">
      <div class="top-bar">
        <div>
          <span class="eyebrow">Atención Presencial</span>
          <h1>Asignación de Cajas y Turnos</h1>
          <p class="desc">Asigna cajeros a las cajas (máximo 2 por caja), genera turnos correlativos y controla estados.</p>
        </div>
        <button type="button" class="btn btn-ghost" (click)="refreshAll()">Refrescar todo</button>
      </div>

      @if (feedbackMsg()) {
        <div class="toast" [class.toast-error]="isError()">
          <span>{{ feedbackMsg() }}</span>
          <button type="button" class="toast-close" (click)="feedbackMsg.set('')">✕</button>
        </div>
      }

      <div class="split-grid">
        <div class="card">
          <h2>Asignar Cajero a Caja (Máx. 2)</h2>
          <form [formGroup]="assignForm" (ngSubmit)="assignUserToCash()" class="form-grid">
            <div class="field">
              <label>Caja</label>
              <select formControlName="cashId">
                <option [ngValue]="null">Seleccione caja</option>
                @for (cash of cashes(); track cash.cashId) {
                  <option [ngValue]="cash.cashId">
                    {{ cash.cashDescription }} ({{ cash.assignedUsersCount ?? 0 }}/2)
                  </option>
                }
              </select>
            </div>
            <div class="field">
              <label>Usuario Cajero</label>
              <select formControlName="userId">
                <option [ngValue]="null">Seleccione cajero</option>
                @for (c of cajeros(); track c.userId) {
                  <option [ngValue]="c.userId">{{ c.username }} ({{ c.email }})</option>
                }
              </select>
            </div>
            <div class="field col-end">
              <button type="submit" class="btn btn-accent" [disabled]="assignForm.invalid || assigning()">
                {{ assigning() ? 'Asignando...' : 'Asignar a caja' }}
              </button>
            </div>
          </form>

          <div class="cash-chips">
            @for (cash of cashes(); track cash.cashId) {
              <div class="cash-box">
                <strong>{{ cash.cashDescription }}</strong>
                <div class="assigned-list">
                  @for (u of cash.assignedUsers ?? []; track u.userId) {
                    <span class="chip">
                      {{ u.username }}
                      <button type="button" class="chip-x" (click)="unassignUser(cash.cashId, u.userId)" title="Quitar">✕</button>
                    </span>
                  } @empty {
                    <small class="subtext">Sin cajeros asignados</small>
                  }
                </div>
              </div>
            }
          </div>
        </div>

        <div class="card">
          <h2>Generar Nuevo Turno</h2>
          <form [formGroup]="turnForm" (ngSubmit)="createTurn()" class="form-grid">
            <div class="field">
              <label>Caja</label>
              <select formControlName="cashId">
                <option [ngValue]="null">Seleccione una caja</option>
                @for (cash of cashes(); track cash.cashId) {
                  <option [ngValue]="cash.cashId">
                    {{ cash.cashDescription }} ({{ cash.active === 'S' ? 'Activa' : 'Inactiva' }})
                  </option>
                }
              </select>
            </div>

            <div class="field">
              <label>Tipo de atención</label>
              <select formControlName="attentionTypeId">
                <option value="ATC">Atención al Cliente (AC)</option>
                <option value="PGS">Pago de Servicio / Caja (PS)</option>
              </select>
            </div>

            <div class="field">
              <label>ID Cliente (opcional)</label>
              <input type="number" formControlName="clientId" placeholder="Ej. 1" />
            </div>

            <div class="field col-end">
              <button type="submit" class="btn btn-primary" [disabled]="turnForm.invalid || creating()">
                {{ creating() ? 'Generando...' : 'Generar turno' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <h2>Turnos del Día</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Turno</th>
                <th>Tipo</th>
                <th>Caja</th>
                <th>Estado</th>
                <th>Hora</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (t of turns(); track t.turnId) {
                <tr>
                  <td><span class="code-lg">{{ t.description }}</span></td>
                  <td>{{ t.attentionTypeId }}</td>
                  <td>{{ t.cash?.cashDescription ?? ('Caja #' + t.cashId) }}</td>
                  <td>
                    <span class="badge">{{ t.attentionStatus?.description ?? ('Estado #' + t.attentionStatusId) }}</span>
                  </td>
                  <td>{{ t.date | date: 'shortTime' }}</td>
                  <td class="row-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="updateTurnStatus(t.turnId, 2)">En atención</button>
                    <button type="button" class="btn btn-ok btn-sm" (click)="updateTurnStatus(t.turnId, 3)">Atendido</button>
                    <button type="button" class="btn btn-danger btn-sm" (click)="deleteTurn(t.turnId)">Eliminar</button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="empty-cell">No hay turnos registrados hoy.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .module { display: flex; flex-direction: column; gap: 1.25rem; max-width: 1320px; }
    .top-bar { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; }
    .eyebrow { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: #38bdf8; font-weight: 700; }
    h1 { margin: 0.15rem 0 0.25rem; font-size: 1.65rem; }
    h2 { margin: 0 0 1rem; font-size: 1.1rem; }
    .desc { margin: 0; color: #94a3b8; font-size: 0.92rem; }
    .split-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 1.25rem; }
    .card { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 1.35rem; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.9rem; align-items: end; }
    .col-end { display: flex; justify-content: flex-end; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; }
    label { font-size: 0.82rem; color: #cbd5e1; font-weight: 500; }
    input, select {
      background: #0b1120; color: #f8fafc; border: 1px solid #293548;
      border-radius: 9px; padding: 0.6rem 0.78rem; font-size: 0.9rem;
    }
    .cash-chips { display: grid; gap: 0.65rem; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #1e293b; }
    .cash-box { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
    .assigned-list { display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center; }
    .chip { display: inline-flex; align-items: center; gap: 0.35rem; background: #1e293b; color: #93c5fd; padding: 0.25rem 0.6rem; border-radius: 999px; font-size: 0.8rem; }
    .chip-x { background: none; border: none; color: #fca5a5; cursor: pointer; font-size: 0.75rem; padding: 0; }
    .subtext { color: #94a3b8; font-size: 0.8rem; }
    .btn { border: none; border-radius: 9px; padding: 0.6rem 1rem; font-size: 0.88rem; font-weight: 600; cursor: pointer; }
    .btn-sm { padding: 0.38rem 0.68rem; font-size: 0.8rem; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-accent { background: #0284c7; color: #fff; }
    .btn-ghost { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-ok { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.45); }
    .btn-danger { background: rgba(220, 38, 38, 0.18); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .toast { display: flex; justify-content: space-between; align-items: center; padding: 0.8rem 1rem; border-radius: 10px; background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.45); color: #6ee7b7; font-size: 0.88rem; }
    .toast-error { background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.5); color: #fca5a5; }
    .toast-close { background: none; border: none; color: inherit; cursor: pointer; font-size: 1rem; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th { text-align: left; color: #94a3b8; padding: 0.7rem; border-bottom: 1px solid #1e293b; font-size: 0.8rem; text-transform: uppercase; }
    td { padding: 0.75rem; border-bottom: 1px solid #182234; }
    .code-lg { background: #1d4ed8; color: #fff; padding: 0.25rem 0.6rem; border-radius: 7px; font-weight: 700; }
    .badge { background: #1e293b; color: #93c5fd; padding: 0.22rem 0.6rem; border-radius: 999px; font-size: 0.78rem; font-weight: 600; }
    .row-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .empty-cell { text-align: center; color: #94a3b8; padding: 1.5rem; }
  `]
})
export class TurnsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly baseUrl = `${environment.apiUrl}/TurnsAndCash`;
  private readonly usersUrl = `${environment.apiUrl}/Users`;

  cashes = signal<CashOption[]>([]);
  cajeros = signal<CajeroOption[]>([]);
  turns = signal<TurnItem[]>([]);
  creating = signal(false);
  assigning = signal(false);
  feedbackMsg = signal('');
  isError = signal(false);

  assignForm = this.fb.group({
    cashId: [null as number | null, Validators.required],
    userId: [null as number | null, Validators.required]
  });

  turnForm = this.fb.group({
    cashId: [null as number | null, Validators.required],
    attentionTypeId: ['ATC', Validators.required],
    clientId: [null as number | null]
  });

  ngOnInit(): void {
    this.refreshAll();
  }

  refreshAll(): void {
    this.loadCashes();
    this.loadCajeros();
    this.loadTurns();
  }

  loadCashes(): void {
    this.http.get<CashOption[]>(`${this.baseUrl}/cashes`).subscribe({
      next: (data) => this.cashes.set(data)
    });
  }

  loadCajeros(): void {
    this.http.get<CajeroOption[]>(`${this.usersUrl}/cajeros`).subscribe({
      next: (data) => this.cajeros.set(data)
    });
  }

  loadTurns(): void {
    this.http.get<TurnItem[]>(`${this.baseUrl}/turns`).subscribe({
      next: (data) => this.turns.set(data)
    });
  }

  assignUserToCash(): void {
    if (this.assignForm.invalid) return;
    this.assigning.set(true);
    const raw = this.assignForm.getRawValue();

    this.http.post<{ message?: string }>(`${this.baseUrl}/cashes/assign-user`, {
      cashId: raw.cashId,
      userId: raw.userId
    }).subscribe({
      next: (res) => {
        this.assigning.set(false);
        this.notify(res?.message ?? 'Cajero asignado a caja.', false);
        this.loadCashes();
      },
      error: (err: HttpErrorResponse) => {
        this.assigning.set(false);
        this.notify(err?.error?.message ?? 'No se pudo asignar el cajero.', true);
      }
    });
  }

  unassignUser(cashId: number, userId: number): void {
    this.http.delete<{ message?: string }>(`${this.baseUrl}/cashes/${cashId}/users/${userId}`).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Cajero desasignado.', false);
        this.loadCashes();
      },
      error: (err: HttpErrorResponse) => this.notify(err?.error?.message ?? 'No se pudo desasignar.', true)
    });
  }

  createTurn(): void {
    if (this.turnForm.invalid) return;
    this.creating.set(true);
    const raw = this.turnForm.getRawValue();

    this.http.post<TurnItem>(`${this.baseUrl}/turns`, {
      cashId: raw.cashId,
      attentionTypeId: raw.attentionTypeId,
      clientId: raw.clientId || null
    }).subscribe({
      next: (created) => {
        this.creating.set(false);
        this.turnForm.patchValue({ clientId: null });
        this.notify(`Turno generado: ${created.description}`, false);
        this.loadTurns();
      },
      error: (err: HttpErrorResponse) => {
        this.creating.set(false);
        this.notify(err?.error?.message ?? 'No se pudo generar el turno.', true);
      }
    });
  }

  updateTurnStatus(turnId: number, attentionStatusId: number): void {
    this.http.patch<{ message?: string }>(`${this.baseUrl}/turns/${turnId}/status`, {
      attentionStatusId
    }).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Estado del turno actualizado.', false);
        this.loadTurns();
      },
      error: (err: HttpErrorResponse) => {
        this.notify(err?.error?.message ?? 'No se pudo actualizar el estado del turno.', true);
      }
    });
  }

  deleteTurn(turnId: number): void {
    this.http.delete<{ message?: string }>(`${this.baseUrl}/turns/${turnId}`).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Turno eliminado.', false);
        this.loadTurns();
      },
      error: (err: HttpErrorResponse) => {
        this.notify(err?.error?.message ?? 'No se pudo eliminar el turno.', true);
      }
    });
  }

  private notify(msg: string, isError: boolean): void {
    this.feedbackMsg.set(msg);
    this.isError.set(isError);
  }
}
