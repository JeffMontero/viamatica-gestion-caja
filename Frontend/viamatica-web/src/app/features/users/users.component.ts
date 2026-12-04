import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';

interface UserRow {
  userId: number;
  username: string;
  email: string;
  role: string;
  statusId: string;
  status: string;
  isApproved: boolean;
  isLocked: boolean;
  isSessionActive: boolean;
  creationDate: string;
  dateApproval?: string | null;
}

interface UserImportResult {
  totalRows: number;
  imported: number;
  failed: number;
  errors: { row: number; username: string; error: string }[];
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="module">
      <div class="top-bar">
        <div>
          <span class="eyebrow">Seguridad y Roles</span>
          <h1>Gestión de Usuarios</h1>
          <p class="desc">Crea, edita, aprueba, importa masivamente (.xlsx / .csv) y administra estados de Gestores y Cajeros.</p>
        </div>
        <button type="button" class="btn btn-ghost" (click)="loadUsers()">Actualizar lista</button>
      </div>

      @if (feedbackMsg()) {
        <div class="toast" [class.toast-error]="isError()">
          <span>{{ feedbackMsg() }}</span>
          <button type="button" class="toast-close" (click)="feedbackMsg.set('')">✕</button>
        </div>
      }

      <div class="card">
        <div class="card-head">
          <h2>{{ editingUserId() ? 'Editar Usuario #' + editingUserId() : 'Registrar Usuario' }}</h2>
          @if (editingUserId()) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="cancelEdit()">Cancelar edición</button>
          }
        </div>
        <form [formGroup]="userForm" (ngSubmit)="saveUser()" class="form-grid">
          <div class="field">
            <label>Usuario (8–20 alfanumérico con número)</label>
            <input type="text" formControlName="username" placeholder="Ej. cajero012" />
          </div>
          <div class="field">
            <label>Correo electrónico</label>
            <input type="email" formControlName="email" placeholder="correo@empresa.com" />
          </div>
          <div class="field">
            <label>{{ editingUserId() ? 'Nueva contraseña (opcional)' : 'Contraseña (8–30, 1 Mayús, 1 Num)' }}</label>
            <input type="password" formControlName="password" placeholder="••••••••" />
          </div>
          <div class="field">
            <label>Rol</label>
            <select formControlName="roleName">
              @if (editingUserId() && canApprove()) {
                <option value="Administrador">Administrador</option>
              }
              <option value="Gestor">Gestor</option>
              <option value="Cajero">Cajero</option>
            </select>
          </div>
          <div class="field col-end">
            <button type="submit" class="btn btn-primary" [disabled]="userForm.invalid || saving()">
              {{ saving() ? 'Guardando...' : (editingUserId() ? 'Guardar cambios' : 'Crear usuario') }}
            </button>
          </div>
        </form>
      </div>

      <div class="card filter-card">
        <div>
          <h2>Carga Masiva de Usuarios (.xlsx / .csv)</h2>
          <small class="subtext">Columnas esperadas: Username, Email, Password, RoleName (Gestor o Cajero)</small>
        </div>
        <div class="import-group">
          <label class="file-pick">
            <span>{{ selectedFile()?.name || 'Seleccionar .csv o .xlsx' }}</span>
            <input type="file" accept=".csv,.xlsx" (change)="onFileSelected($event)" hidden />
          </label>
          <button
            type="button"
            class="btn btn-accent"
            [disabled]="!selectedFile() || importing()"
            (click)="uploadImport()"
          >
            {{ importing() ? 'Importando...' : 'Importar usuarios' }}
          </button>
        </div>
      </div>

      @if (importResult(); as res) {
        <div class="card">
          <div class="card-head">
            <h2>Resultado de Carga Masiva</h2>
            <div class="chips">
              <span class="chip">Filas: {{ res.totalRows }}</span>
              <span class="chip chip-ok">Importados: {{ res.imported }}</span>
              <span class="chip chip-warn">Con error: {{ res.failed }}</span>
            </div>
          </div>
          @if (res.errors.length > 0) {
            <ul class="err-list">
              @for (e of res.errors; track e.row) {
                <li><strong>Fila {{ e.row }}</strong> ({{ e.username || 'sin usuario' }}): {{ e.error }}</li>
              }
            </ul>
          }
        </div>
      }

      <div class="card">
        <h2>Usuarios Registrados</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Usuario</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Aprobación</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (u of users(); track u.userId) {
                <tr>
                  <td>#{{ u.userId }}</td>
                  <td><code class="code">{{ u.username }}</code></td>
                  <td><small class="subtext">{{ u.email }}</small></td>
                  <td>{{ u.role }}</td>
                  <td><span class="badge">{{ u.status }} ({{ u.statusId }})</span></td>
                  <td>
                    <span class="badge" [class.badge-ok]="u.isApproved" [class.badge-warn]="!u.isApproved">
                      {{ u.isApproved ? 'Aprobado' : 'Pendiente' }}
                    </span>
                  </td>
                  <td class="row-actions">
                    @if (!u.isApproved && canApprove()) {
                      <button type="button" class="btn btn-ok btn-sm" (click)="approveUser(u.userId)">Aprobar</button>
                    }
                    @if (canApprove()) {
                      <button type="button" class="btn btn-ghost btn-sm" (click)="startEdit(u)">Editar</button>
                    }
                    <button type="button" class="btn btn-ghost btn-sm" (click)="toggleStatus(u)">
                      {{ u.statusId === 'ACT' ? 'Inactivar' : 'Activar' }}
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" (click)="deleteUser(u.userId)">Eliminar</button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="empty-cell">No hay usuarios registrados.</td>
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
    h2 { margin: 0 0 0.5rem; font-size: 1.1rem; font-weight: 600; }
    .desc { margin: 0; color: #94a3b8; font-size: 0.92rem; }
    .card { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 1.35rem; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.22); }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .filter-card { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .import-group { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
    .file-pick {
      background: #0b1120; border: 1px dashed #334155; border-radius: 9px;
      padding: 0.55rem 0.85rem; font-size: 0.86rem; color: #cbd5e1; cursor: pointer;
    }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(215px, 1fr)); gap: 0.85rem; align-items: end; }
    .col-end { display: flex; justify-content: flex-end; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; }
    label { font-size: 0.82rem; color: #cbd5e1; font-weight: 500; }
    input, select {
      background: #0b1120; color: #f8fafc; border: 1px solid #293548;
      border-radius: 9px; padding: 0.58rem 0.75rem; font-size: 0.88rem; outline: none;
    }
    input:focus, select:focus { border-color: #3b82f6; }
    .btn { border: none; border-radius: 9px; padding: 0.58rem 0.95rem; font-size: 0.86rem; font-weight: 600; cursor: pointer; }
    .btn-sm { padding: 0.4rem 0.7rem; font-size: 0.8rem; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-accent { background: #0284c7; color: #fff; }
    .btn-ghost { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-ok { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.45); }
    .btn-danger { background: rgba(220, 38, 38, 0.18); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .toast {
      display: flex; justify-content: space-between; align-items: center; gap: 1rem;
      padding: 0.8rem 1rem; border-radius: 10px; font-size: 0.88rem;
      background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.45); color: #6ee7b7;
    }
    .toast-error { background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.5); color: #fca5a5; }
    .toast-close { background: none; border: none; color: inherit; cursor: pointer; font-size: 1rem; }
    .chips { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .chip { background: #1e293b; padding: 0.3rem 0.65rem; border-radius: 999px; font-size: 0.8rem; }
    .chip-ok { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; }
    .chip-warn { background: rgba(245, 158, 11, 0.2); color: #fcd34d; }
    .err-list { margin: 0; padding-left: 1.2rem; color: #fca5a5; font-size: 0.86rem; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th { text-align: left; color: #94a3b8; font-weight: 600; padding: 0.7rem; border-bottom: 1px solid #1e293b; font-size: 0.8rem; text-transform: uppercase; }
    td { padding: 0.75rem; border-bottom: 1px solid #182234; }
    .code { background: #0b1120; padding: 0.2rem 0.45rem; border-radius: 6px; color: #93c5fd; }
    .subtext { color: #94a3b8; font-size: 0.78rem; }
    .badge { padding: 0.22rem 0.6rem; border-radius: 999px; font-size: 0.76rem; font-weight: 600; background: #334155; color: #cbd5e1; }
    .badge-ok { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
    .badge-warn { background: rgba(245, 158, 11, 0.2); color: #fcd34d; }
    .row-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .empty-cell { text-align: center; color: #94a3b8; padding: 1.5rem; }
  `]
})
export class UsersComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/Users`;

  users = signal<UserRow[]>([]);
  editingUserId = signal<number | null>(null);
  selectedFile = signal<File | null>(null);
  importResult = signal<UserImportResult | null>(null);
  saving = signal(false);
  importing = signal(false);
  feedbackMsg = signal('');
  isError = signal(false);

  private readonly passwordValidators = [Validators.pattern(/^(?=.*[A-Z])(?=.*\d).{8,30}$/)];

  userForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,20}$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, ...this.passwordValidators]],
    roleName: ['Gestor', Validators.required]
  });

  ngOnInit(): void {
    this.loadUsers();
  }

  canApprove(): boolean {
    return this.authService.getCurrentUser()?.role === 'Administrador';
  }

  loadUsers(): void {
    this.http.get<UserRow[]>(this.apiUrl).subscribe({
      next: (data) => this.users.set(data),
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'No se pudieron cargar los usuarios.'), true)
    });
  }

  startEdit(user: UserRow): void {
    this.editingUserId.set(user.userId);
    this.userForm.controls.password.setValidators(this.passwordValidators);
    this.userForm.controls.password.updateValueAndValidity();
    this.userForm.patchValue({
      username: user.username,
      email: user.email,
      password: '',
      roleName: user.role
    });
  }

  cancelEdit(): void {
    this.editingUserId.set(null);
    this.userForm.controls.password.setValidators([Validators.required, ...this.passwordValidators]);
    this.userForm.controls.password.updateValueAndValidity();
    this.userForm.reset({ roleName: 'Gestor' });
  }

  saveUser(): void {
    if (this.userForm.invalid) return;
    this.saving.set(true);
    const raw = this.userForm.getRawValue();
    const editId = this.editingUserId();

    if (editId) {
      this.http.put<{ message?: string }>(`${this.apiUrl}/${editId}`, {
        username: raw.username,
        email: raw.email,
        roleName: raw.roleName,
        password: raw.password || null
      }).subscribe({
        next: (res) => {
          this.saving.set(false);
          this.cancelEdit();
          this.notify(res?.message ?? 'Usuario actualizado.', false);
          this.loadUsers();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.notify(this.extractError(err, 'Error al actualizar usuario.'), true);
        }
      });
      return;
    }

    this.http.post<UserRow>(this.apiUrl, raw).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.userForm.reset({ roleName: 'Gestor' });
        const msg = created.isApproved
          ? 'Usuario creado y aprobado.'
          : 'Usuario creado. Queda pendiente de aprobación por un Administrador.';
        this.notify(msg, false);
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.notify(this.extractError(err, 'Error al crear usuario.'), true);
      }
    });
  }

  approveUser(userId: number): void {
    this.http.post<{ message?: string }>(`${this.apiUrl}/${userId}/approve`, {}).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Usuario aprobado.', false);
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al aprobar usuario.'), true)
    });
  }

  toggleStatus(user: UserRow): void {
    const nextStatus = user.statusId === 'ACT' ? 'INA' : 'ACT';
    this.http.patch<{ message?: string }>(`${this.apiUrl}/${user.userId}/status`, {
      statusId: nextStatus
    }).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Estado actualizado.', false);
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cambiar estado.'), true)
    });
  }

  deleteUser(userId: number): void {
    this.http.delete<{ message?: string }>(`${this.apiUrl}/${userId}`).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Usuario eliminado.', false);
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al eliminar usuario.'), true)
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile.set(input.files && input.files.length > 0 ? input.files[0] : null);
  }

  uploadImport(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.importing.set(true);
    this.importResult.set(null);

    const formData = new FormData();
    formData.append('file', file);

    this.http.post<UserImportResult>(`${this.apiUrl}/import`, formData).subscribe({
      next: (res) => {
        this.importing.set(false);
        this.importResult.set(res);
        this.notify(`Importación finalizada: ${res.imported} usuarios agregados.`, false);
        this.loadUsers();
      },
      error: (err: HttpErrorResponse) => {
        this.importing.set(false);
        this.notify(this.extractError(err, 'Error al importar usuarios.'), true);
      }
    });
  }

  private extractError(err: HttpErrorResponse, fallback: string): string {
    const body = err?.error;
    if (!body) return fallback;
    if (typeof body === 'string') return body;
    if (body.message) return body.message;
    if (body.errors && typeof body.errors === 'object') {
      const messages = Object.values(body.errors).flat().filter(Boolean);
      if (messages.length > 0) return messages.join(' | ');
    }
    return body.title ?? fallback;
  }

  private notify(msg: string, error: boolean): void {
    this.feedbackMsg.set(msg);
    this.isError.set(error);
  }
}
