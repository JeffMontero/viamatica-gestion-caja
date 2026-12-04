import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';

interface ClientItem {
  clientId: number;
  name: string;
  lastName: string;
  identification: string;
  email: string;
  phoneNumber: string;
  address: string;
  referenceAddress: string;
  isActive: boolean;
}

interface ImportResult {
  totalRows: number;
  imported: number;
  failed: number;
  errors: { row: number; identification: string; error: string }[];
}

@Component({
  selector: 'app-clients',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="module">
      <div class="top-bar">
        <div>
          <span class="eyebrow">Módulo Comercial</span>
          <h1>Gestión de Clientes</h1>
          <p class="desc">Administra clientes, consulta por cédula/RUC o realiza cargas masivas (.csv / .xlsx).</p>
        </div>
        <div class="stat-pill">Total visibles: <strong>{{ clients().length }}</strong></div>
      </div>

      <div class="card filter-card">
        <div class="search-group">
          <input
            type="text"
            [(ngModel)]="searchIdentification"
            (keyup.enter)="searchById()"
            placeholder="Buscar por identificación (10-13 dígitos)..."
          />
          <button type="button" class="btn btn-primary" (click)="searchById()">Buscar</button>
          <button type="button" class="btn btn-ghost" (click)="clearSearch()">Mostrar todos</button>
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
            {{ importing() ? 'Importando...' : 'Importar archivo' }}
          </button>
        </div>
      </div>

      @if (feedbackMsg()) {
        <div class="toast" [class.toast-error]="isError()">
          <span>{{ feedbackMsg() }}</span>
          <button type="button" class="toast-close" (click)="feedbackMsg.set('')">✕</button>
        </div>
      }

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
                <li><strong>Fila {{ e.row }}</strong> ({{ e.identification || 'sin ID' }}): {{ e.error }}</li>
              }
            </ul>
          }
        </div>
      }

      <div class="card">
        <div class="card-head">
          <h2>{{ editingClientId() ? 'Editar Cliente #' + editingClientId() : 'Registrar Nuevo Cliente' }}</h2>
          @if (editingClientId()) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="cancelEdit()">Cancelar edición</button>
          }
        </div>

        <form [formGroup]="clientForm" (ngSubmit)="saveClient()" class="form-grid">
          <div class="field">
            <label>Nombres</label>
            <input type="text" formControlName="name" placeholder="Ej. Carlos Andrés" />
          </div>
          <div class="field">
            <label>Apellidos</label>
            <input type="text" formControlName="lastName" placeholder="Ej. Pérez Gómez" />
          </div>
          <div class="field">
            <label>Identificación</label>
            <input type="text" formControlName="identification" placeholder="10 dígitos cédula / 13 RUC" />
          </div>
          <div class="field">
            <label>Correo electrónico</label>
            <input type="email" formControlName="email" placeholder="cliente@correo.com" />
          </div>
          <div class="field">
            <label>Celular</label>
            <input type="text" formControlName="phoneNumber" placeholder="0999999999" />
          </div>
          <div class="field">
            <label>Dirección (20–100 caracteres)</label>
            <input type="text" formControlName="address" placeholder="Av. Principal y Secundaria #123..." />
          </div>
          <div class="field col-2">
            <label>Referencia de ubicación (20–100 caracteres)</label>
            <input type="text" formControlName="referenceAddress" placeholder="Frente al parque central, casa esquinera..." />
          </div>
          <div class="field col-end">
            <button type="submit" class="btn btn-primary" [disabled]="clientForm.invalid || saving()">
              {{ saving() ? 'Guardando...' : (editingClientId() ? 'Guardar cambios' : 'Registrar cliente') }}
            </button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-head">
          <h2>Directorio de Clientes</h2>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Identificación</th>
                <th>Cliente</th>
                <th>Contacto</th>
                <th>Dirección</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (c of clients(); track c.clientId) {
                <tr>
                  <td>#{{ c.clientId }}</td>
                  <td><code class="code">{{ c.identification }}</code></td>
                  <td><strong>{{ c.name }} {{ c.lastName }}</strong></td>
                  <td>
                    <div>{{ c.phoneNumber }}</div>
                    <small class="subtext">{{ c.email }}</small>
                  </td>
                  <td>
                    <div class="addr">{{ c.address }}</div>
                    <small class="subtext">{{ c.referenceAddress }}</small>
                  </td>
                  <td>
                    <span class="badge" [class.badge-ok]="c.isActive">
                      {{ c.isActive ? 'Activo' : 'Inactivo' }}
                    </span>
                  </td>
                  <td class="row-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="startEdit(c)">Editar</button>
                    <button type="button" class="btn btn-accent btn-sm" (click)="toggleClientStatus(c)">
                      {{ c.isActive ? 'Inactivar' : 'Activar' }}
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" (click)="deleteClient(c.clientId)">Eliminar</button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="empty-cell">No se encontraron clientes registrados.</td>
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
    h1 { margin: 0.15rem 0 0.25rem; font-size: 1.65rem; font-weight: 700; }
    .desc { margin: 0; color: #94a3b8; font-size: 0.92rem; }
    .stat-pill { background: #111827; border: 1px solid #1e293b; padding: 0.55rem 0.95rem; border-radius: 999px; font-size: 0.88rem; color: #cbd5e1; }
    .card { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 1.35rem; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.22); }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap; }
    h2 { margin: 0; font-size: 1.1rem; font-weight: 600; }
    .filter-card { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .search-group, .import-group { display: flex; gap: 0.55rem; align-items: center; flex-wrap: wrap; }
    .file-pick {
      background: #0b1120; border: 1px dashed #334155; border-radius: 9px;
      padding: 0.55rem 0.85rem; font-size: 0.86rem; color: #cbd5e1; cursor: pointer;
    }
    .file-pick:hover { border-color: #38bdf8; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 0.9rem; align-items: end; }
    .col-2 { grid-column: span 2; }
    .col-end { display: flex; justify-content: flex-end; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; }
    label { font-size: 0.82rem; color: #cbd5e1; font-weight: 500; }
    input {
      background: #0b1120; color: #f8fafc; border: 1px solid #293548;
      border-radius: 9px; padding: 0.6rem 0.78rem; font-size: 0.9rem; outline: none;
    }
    input:focus { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.18); }
    .btn {
      border: none; border-radius: 9px; padding: 0.6rem 1rem; font-size: 0.88rem;
      font-weight: 600; cursor: pointer; transition: transform 0.08s ease, opacity 0.15s ease;
    }
    .btn:active { transform: scale(0.98); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-sm { padding: 0.4rem 0.7rem; font-size: 0.8rem; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-primary:hover:not(:disabled) { background: #1d4ed8; }
    .btn-accent { background: #0284c7; color: #fff; }
    .btn-accent:hover:not(:disabled) { background: #0369a1; }
    .btn-ghost { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-ghost:hover:not(:disabled) { background: #293548; }
    .btn-danger { background: rgba(220, 38, 38, 0.18); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
    .btn-danger:hover:not(:disabled) { background: rgba(220, 38, 38, 0.3); }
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
    th { text-align: left; color: #94a3b8; font-weight: 600; padding: 0.7rem 0.75rem; border-bottom: 1px solid #1e293b; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.04em; }
    td { padding: 0.75rem; border-bottom: 1px solid #182234; vertical-align: middle; }
    tr:hover td { background: rgba(30, 41, 59, 0.45); }
    .code { background: #0b1120; padding: 0.2rem 0.45rem; border-radius: 6px; color: #93c5fd; }
    .subtext { color: #94a3b8; font-size: 0.78rem; }
    .addr { max-width: 240px; }
    .badge { padding: 0.24rem 0.6rem; border-radius: 999px; font-size: 0.76rem; font-weight: 600; background: #334155; color: #cbd5e1; }
    .badge-ok { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
    .row-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .empty-cell { text-align: center; color: #94a3b8; padding: 1.5rem; }
  `]
})
export class ClientsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly apiUrl = `${environment.apiUrl}/Clients`;

  clients = signal<ClientItem[]>([]);
  searchIdentification = '';
  editingClientId = signal<number | null>(null);
  selectedFile = signal<File | null>(null);
  importResult = signal<ImportResult | null>(null);

  saving = signal(false);
  importing = signal(false);
  feedbackMsg = signal('');
  isError = signal(false);

  clientForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(50)]],
    lastName: ['', [Validators.required, Validators.maxLength(50)]],
    identification: ['', [Validators.required, Validators.pattern(/^\d{10,13}$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^09\d{8,11}$/)]],
    address: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(100)]],
    referenceAddress: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(100)]]
  });

  ngOnInit(): void {
    this.loadAllClients();
  }

  loadAllClients(): void {
    this.http.get<ClientItem[]>(this.apiUrl).subscribe({
      next: (data) => this.clients.set(data),
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cargar clientes.'), true)
    });
  }

  searchById(): void {
    const id = this.searchIdentification.trim();
    if (!id) {
      this.loadAllClients();
      return;
    }
    this.http.get<ClientItem>(`${this.apiUrl}/by-identification/${encodeURIComponent(id)}`).subscribe({
      next: (client) => {
        this.clients.set([client]);
        this.feedbackMsg.set('');
      },
      error: (err: HttpErrorResponse) => {
        this.clients.set([]);
        this.notify(this.extractError(err, 'Cliente no encontrado.'), true);
      }
    });
  }

  clearSearch(): void {
    this.searchIdentification = '';
    this.feedbackMsg.set('');
    this.loadAllClients();
  }

  startEdit(client: ClientItem): void {
    this.editingClientId.set(client.clientId);
    this.clientForm.patchValue({
      name: client.name,
      lastName: client.lastName,
      identification: client.identification,
      email: client.email,
      phoneNumber: client.phoneNumber,
      address: client.address,
      referenceAddress: client.referenceAddress
    });
  }

  cancelEdit(): void {
    this.editingClientId.set(null);
    this.clientForm.reset();
  }

  saveClient(): void {
    if (this.clientForm.invalid) return;
    this.saving.set(true);
    const payload = this.clientForm.getRawValue();
    const editId = this.editingClientId();

    const request$ = editId
      ? this.http.put<ClientItem>(`${this.apiUrl}/${editId}`, payload)
      : this.http.post<ClientItem>(this.apiUrl, payload);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelEdit();
        this.notify(editId ? 'Cliente actualizado correctamente.' : 'Cliente registrado correctamente.', false);
        this.loadAllClients();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.notify(this.extractError(err, 'No se pudo guardar el cliente.'), true);
      }
    });
  }

  deleteClient(clientId: number): void {
    this.http.delete<{ message?: string }>(`${this.apiUrl}/${clientId}`).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Cliente eliminado correctamente.', false);
        this.loadAllClients();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'No se pudo eliminar el cliente.'), true)
    });
  }

  toggleClientStatus(client: ClientItem): void {
    this.http.patch<{ message?: string }>(`${this.apiUrl}/${client.clientId}/status`, {
      isActive: !client.isActive
    }).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Estado del cliente actualizado.', false);
        this.loadAllClients();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'No se pudo cambiar el estado.'), true)
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files.length > 0 ? input.files[0] : null;
    this.selectedFile.set(file);
  }

  uploadImport(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.importing.set(true);
    this.importResult.set(null);

    const formData = new FormData();
    formData.append('file', file);

    this.http.post<ImportResult>(`${this.apiUrl}/import`, formData).subscribe({
      next: (res) => {
        this.importing.set(false);
        this.importResult.set(res);
        this.notify(`Importación finalizada: ${res.imported} clientes agregados.`, false);
        this.loadAllClients();
      },
      error: (err: HttpErrorResponse) => {
        this.importing.set(false);
        this.notify(this.extractError(err, 'Error al importar archivo.'), true);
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