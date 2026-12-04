import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';

interface CashRow {
  cashId: number;
  cashDescription: string;
  active: string;
  activeUserId: number | null;
}

interface DeviceRow {
  deviceId: number;
  deviceName: string;
}

interface ServiceRow {
  serviceId: number;
  serviceName: string;
  serviceDescription: string;
  speedMbps: number;
  price: number;
  devices?: DeviceRow[];
}

interface MethodPaymentRow {
  methodPaymentId: number;
  description: string;
}

interface ClientLookup {
  clientId: number;
  name: string;
  lastName: string;
  identification: string;
  email: string;
  isActive: boolean;
}

interface ContractRow {
  contractId: number;
  clientId: number;
  serviceId: number;
  methodPaymentId: number;
  statusContractId: string;
  startDate: string;
  endDate: string;
  client?: { name: string; lastName: string; identification: string };
  service?: { serviceName: string; serviceDescription: string; speedMbps?: number; price?: number };
  statusContract?: { statusId: string; description: string };
  methodPayment?: { description: string };
}

interface PaymentRow {
  paymentId: number;
  paymentDate: string;
  amount: number;
  clientId: number;
  contractId: number | null;
  client?: { name: string; lastName: string; identification: string };
}

@Component({
  selector: 'app-cash-contracts',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  template: `
    <div class="module">
      <div class="top-bar">
        <div>
          <span class="eyebrow">Caja y Facturación</span>
          <h1>Procesos de Caja y Contratos</h1>
          <p class="desc">Opera tu caja asignada, busca clientes por identificación, contrata planes, cobra pagos y gestiona cambios.</p>
        </div>
        <button type="button" class="btn btn-ghost" (click)="refreshAll()">Actualizar todo</button>
      </div>

      @if (feedbackMsg()) {
        <div class="toast" [class.toast-error]="isError()">
          <span>{{ feedbackMsg() }}</span>
          <button type="button" class="toast-close" (click)="feedbackMsg.set('')">✕</button>
        </div>
      }

      <div class="card">
        <div class="card-head">
          <h2>Operación de Cajas</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Caja</th>
                <th>Estado</th>
                <th>Usuario en uso</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (cash of cashes(); track cash.cashId) {
                <tr>
                  <td>#{{ cash.cashId }}</td>
                  <td><strong>{{ cash.cashDescription }}</strong></td>
                  <td>
                    <span class="badge" [class.badge-ok]="cash.active === 'S'">
                      {{ cash.active === 'S' ? 'Activa' : 'Inactiva' }}
                    </span>
                  </td>
                  <td>{{ cash.activeUserId ? 'Usuario #' + cash.activeUserId : 'Disponible' }}</td>
                  <td class="row-actions">
                    <button type="button" class="btn btn-primary btn-sm" (click)="claimCash(cash.cashId)">Tomar caja</button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="releaseCash(cash.cashId)">Liberar</button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="empty-cell">No hay cajas configuradas.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card filter-card">
        <div>
          <h2>Buscar Cliente por Identificación</h2>
          <small class="subtext">Selecciona automáticamente el cliente para contratar servicio o registrar pago.</small>
        </div>
        <div class="inline-inputs">
          <input type="text" [(ngModel)]="clientIdentification" (keyup.enter)="lookupClient()" placeholder="Cédula o RUC (10-13 dígitos)" />
          <button type="button" class="btn btn-primary" (click)="lookupClient()">Buscar cliente</button>
          @if (foundClient(); as fc) {
            <span class="badge badge-ok">{{ fc.name }} {{ fc.lastName }} (#{{ fc.clientId }})</span>
          }
        </div>
      </div>

      <div class="split-grid">
        <div class="card">
          <h2>Contratar Servicio de Internet</h2>
          <form [formGroup]="contractForm" (ngSubmit)="createContract()" class="form-grid">
            <div class="field">
              <label>ID Cliente</label>
              <input type="number" formControlName="clientId" placeholder="Ej. 1" />
            </div>
            <div class="field">
              <label>Servicio de Internet</label>
              <select formControlName="serviceId">
                <option [ngValue]="null">Seleccione servicio</option>
                @for (s of services(); track s.serviceId) {
                  <option [ngValue]="s.serviceId">
                    {{ s.serviceName }} ({{ s.speedMbps }} Mbps - \${{ s.price }})
                  </option>
                }
              </select>
            </div>
            <div class="field">
              <label>Forma de Pago</label>
              <select formControlName="methodPaymentId">
                <option [ngValue]="null">Seleccione forma de pago</option>
                @for (m of paymentMethods(); track m.methodPaymentId) {
                  <option [ngValue]="m.methodPaymentId">{{ m.description }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label>Fecha inicio</label>
              <input type="datetime-local" formControlName="startDate" />
            </div>
            <div class="field">
              <label>Fecha fin</label>
              <input type="datetime-local" formControlName="endDate" />
            </div>
            <div class="field col-end">
              <button type="submit" class="btn btn-primary" [disabled]="contractForm.invalid || savingContract()">
                {{ savingContract() ? 'Creando...' : 'Crear contrato' }}
              </button>
            </div>
          </form>
        </div>

        <div class="card">
          <h2>Registrar Pago</h2>
          <form [formGroup]="paymentForm" (ngSubmit)="registerPayment()" class="form-grid">
            <div class="field">
              <label>ID Cliente</label>
              <input type="number" formControlName="clientId" placeholder="Ej. 1" />
            </div>
            <div class="field">
              <label>ID Contrato (opcional)</label>
              <input type="number" formControlName="contractId" placeholder="Ej. 1" />
            </div>
            <div class="field">
              <label>Monto ($)</label>
              <input type="number" step="0.01" formControlName="amount" placeholder="0.00" />
            </div>
            <div class="field col-end">
              <button type="submit" class="btn btn-accent" [disabled]="paymentForm.invalid || savingPayment()">
                {{ savingPayment() ? 'Registrando...' : 'Registrar pago' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2>Contratos Registrados</h2>
          <div class="inline-inputs">
            <select [(ngModel)]="newServiceId" class="sm-input">
              <option [ngValue]="null">Nuevo servicio...</option>
              @for (s of services(); track s.serviceId) {
                <option [ngValue]="s.serviceId">{{ s.serviceName }} ({{ s.speedMbps }} Mbps)</option>
              }
            </select>
            <select [(ngModel)]="newMethodPaymentId" class="sm-input">
              <option [ngValue]="null">Nueva forma de pago...</option>
              @for (m of paymentMethods(); track m.methodPaymentId) {
                <option [ngValue]="m.methodPaymentId">{{ m.description }}</option>
              }
            </select>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Servicio</th>
                <th>Forma de Pago</th>
                <th>Estado</th>
                <th>Vencimiento</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (c of contracts(); track c.contractId) {
                <tr>
                  <td>#{{ c.contractId }}</td>
                  <td>{{ c.client ? (c.client.name + ' ' + c.client.lastName) : ('Cliente #' + c.clientId) }}</td>
                  <td>{{ c.service?.serviceName ?? ('Servicio #' + c.serviceId) }}</td>
                  <td>{{ c.methodPayment?.description ?? ('Pago #' + c.methodPaymentId) }}</td>
                  <td><span class="badge badge-info">{{ c.statusContractId }}</span></td>
                  <td>{{ c.endDate | date: 'shortDate' }}</td>
                  <td class="row-actions">
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      [disabled]="c.statusContractId === 'CAN' || c.statusContractId === 'SUS'"
                      (click)="changeService(c.contractId)"
                    >
                      Cambiar servicio
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      [disabled]="c.statusContractId === 'CAN' || c.statusContractId === 'SUS'"
                      (click)="changePaymentMethod(c.contractId)"
                    >
                      Cambiar pago
                    </button>
                    <button
                      type="button"
                      class="btn btn-danger btn-sm"
                      [disabled]="c.statusContractId === 'CAN'"
                      (click)="cancelContract(c.contractId)"
                    >
                      Cancelar
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="empty-cell">No hay contratos registrados.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h2>Últimos Pagos Registrados</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Cliente</th>
                <th>Contrato</th>
                <th>Monto</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              @for (p of payments(); track p.paymentId) {
                <tr>
                  <td>#{{ p.paymentId }}</td>
                  <td>{{ p.client ? (p.client.name + ' ' + p.client.lastName) : ('Cliente #' + p.clientId) }}</td>
                  <td>{{ p.contractId ? ('#' + p.contractId) : 'General' }}</td>
                  <td>\${{ p.amount | number: '1.2-2' }}</td>
                  <td>{{ p.paymentDate | date: 'short' }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="empty-cell">No hay pagos registrados.</td>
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
    .subtext { color: #94a3b8; font-size: 0.82rem; }
    .card { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 1.35rem; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.22); }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .card-head h2 { margin: 0; }
    .filter-card { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .split-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1.25rem; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.85rem; align-items: end; }
    .col-end { display: flex; justify-content: flex-end; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; }
    label { font-size: 0.82rem; color: #cbd5e1; font-weight: 500; }
    input, select {
      background: #0b1120; color: #f8fafc; border: 1px solid #293548;
      border-radius: 9px; padding: 0.58rem 0.75rem; font-size: 0.88rem; outline: none;
    }
    input:focus, select:focus { border-color: #3b82f6; }
    .inline-inputs { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
    .sm-input { width: 215px; }
    .btn { border: none; border-radius: 9px; padding: 0.58rem 0.95rem; font-size: 0.86rem; font-weight: 600; cursor: pointer; }
    .btn-sm { padding: 0.4rem 0.7rem; font-size: 0.8rem; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-accent { background: #0284c7; color: #fff; }
    .btn-ghost { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-danger { background: rgba(220, 38, 38, 0.18); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .toast {
      display: flex; justify-content: space-between; align-items: center; gap: 1rem;
      padding: 0.8rem 1rem; border-radius: 10px; font-size: 0.88rem;
      background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.45); color: #6ee7b7;
    }
    .toast-error { background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.5); color: #fca5a5; }
    .toast-close { background: none; border: none; color: inherit; cursor: pointer; font-size: 1rem; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th { text-align: left; color: #94a3b8; font-weight: 600; padding: 0.7rem; border-bottom: 1px solid #1e293b; font-size: 0.8rem; text-transform: uppercase; }
    td { padding: 0.75rem; border-bottom: 1px solid #182234; }
    .badge { padding: 0.22rem 0.6rem; border-radius: 999px; font-size: 0.76rem; font-weight: 600; background: #334155; color: #cbd5e1; }
    .badge-ok { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
    .badge-info { background: rgba(59, 130, 246, 0.2); color: #93c5fd; }
    .row-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .empty-cell { text-align: center; color: #94a3b8; padding: 1.5rem; }
  `]
})
export class CashContractsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly turnsUrl = `${environment.apiUrl}/TurnsAndCash`;
  private readonly contractsUrl = `${environment.apiUrl}/Contracts`;
  private readonly servicesUrl = `${environment.apiUrl}/Services`;
  private readonly clientsUrl = `${environment.apiUrl}/Clients`;

  cashes = signal<CashRow[]>([]);
  contracts = signal<ContractRow[]>([]);
  services = signal<ServiceRow[]>([]);
  paymentMethods = signal<MethodPaymentRow[]>([]);
  payments = signal<PaymentRow[]>([]);
  foundClient = signal<ClientLookup | null>(null);

  clientIdentification = '';
  newServiceId: number | null = null;
  newMethodPaymentId: number | null = null;

  savingContract = signal(false);
  savingPayment = signal(false);
  feedbackMsg = signal('');
  isError = signal(false);

  contractForm = this.fb.group({
    clientId: [null as number | null, Validators.required],
    serviceId: [null as number | null, Validators.required],
    methodPaymentId: [null as number | null, Validators.required],
    startDate: ['', Validators.required],
    endDate: ['', Validators.required]
  });

  paymentForm = this.fb.group({
    clientId: [null as number | null, Validators.required],
    contractId: [null as number | null],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]]
  });

  ngOnInit(): void {
    this.refreshAll();
  }

  refreshAll(): void {
    this.loadCashes();
    this.loadContracts();
    this.loadServices();
    this.loadPaymentMethods();
    this.loadPayments();
  }

  loadCashes(): void {
    this.http.get<CashRow[]>(`${this.turnsUrl}/cashes`).subscribe({
      next: (data) => this.cashes.set(data),
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cargar cajas.'), true)
    });
  }

  loadContracts(): void {
    this.http.get<ContractRow[]>(this.contractsUrl).subscribe({
      next: (data) => this.contracts.set(data),
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cargar contratos.'), true)
    });
  }

  loadServices(): void {
    this.http.get<ServiceRow[]>(this.servicesUrl).subscribe({
      next: (data) => this.services.set(data)
    });
  }

  loadPaymentMethods(): void {
    this.http.get<MethodPaymentRow[]>(`${this.servicesUrl}/payment-methods`).subscribe({
      next: (data) => this.paymentMethods.set(data)
    });
  }

  loadPayments(): void {
    this.http.get<PaymentRow[]>(`${this.contractsUrl}/payments`).subscribe({
      next: (data) => this.payments.set(data)
    });
  }

  lookupClient(): void {
    const id = this.clientIdentification.trim();
    if (!id) return;
    this.http.get<ClientLookup>(`${this.clientsUrl}/by-identification/${encodeURIComponent(id)}`).subscribe({
      next: (client) => {
        this.foundClient.set(client);
        this.contractForm.patchValue({ clientId: client.clientId });
        this.paymentForm.patchValue({ clientId: client.clientId });
        this.notify(`Cliente seleccionado: ${client.name} ${client.lastName}`, false);
      },
      error: (err: HttpErrorResponse) => {
        this.foundClient.set(null);
        this.notify(this.extractError(err, 'Cliente no encontrado.'), true);
      }
    });
  }

  claimCash(cashId: number): void {
    this.http.post<{ message?: string }>(`${this.turnsUrl}/cashes/${cashId}/claim`, {}).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Caja asignada correctamente.', false);
        this.loadCashes();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'No se pudo tomar la caja.'), true)
    });
  }

  releaseCash(cashId: number): void {
    this.http.post<{ message?: string }>(`${this.turnsUrl}/cashes/${cashId}/release`, {}).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Caja liberada correctamente.', false);
        this.loadCashes();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'No se pudo liberar la caja.'), true)
    });
  }

  createContract(): void {
    if (this.contractForm.invalid) return;
    this.savingContract.set(true);
    const raw = this.contractForm.getRawValue();

    this.http.post(this.contractsUrl, {
      clientId: raw.clientId,
      serviceId: raw.serviceId,
      methodPaymentId: raw.methodPaymentId,
      startDate: new Date(raw.startDate!).toISOString(),
      endDate: new Date(raw.endDate!).toISOString()
    }).subscribe({
      next: () => {
        this.savingContract.set(false);
        this.contractForm.reset();
        this.notify('Contrato creado correctamente.', false);
        this.loadContracts();
      },
      error: (err: HttpErrorResponse) => {
        this.savingContract.set(false);
        this.notify(this.extractError(err, 'Error al crear contrato.'), true);
      }
    });
  }

  registerPayment(): void {
    if (this.paymentForm.invalid) return;
    this.savingPayment.set(true);
    const raw = this.paymentForm.getRawValue();

    this.http.post(`${this.contractsUrl}/payments`, {
      clientId: raw.clientId,
      contractId: raw.contractId || null,
      amount: raw.amount
    }).subscribe({
      next: () => {
        this.savingPayment.set(false);
        this.paymentForm.reset();
        this.notify('Pago registrado correctamente.', false);
        this.loadPayments();
      },
      error: (err: HttpErrorResponse) => {
        this.savingPayment.set(false);
        this.notify(this.extractError(err, 'Error al registrar pago.'), true);
      }
    });
  }

  changeService(contractId: number): void {
    if (!this.newServiceId) {
      this.notify('Selecciona el nuevo servicio arriba antes de cambiar.', true);
      return;
    }

    this.http.post<{ message?: string }>(`${this.contractsUrl}/${contractId}/change-service`, {
      newServiceId: this.newServiceId
    }).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Servicio actualizado (contrato anterior en SUS).', false);
        this.loadContracts();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cambiar servicio.'), true)
    });
  }

  changePaymentMethod(contractId: number): void {
    if (!this.newMethodPaymentId) {
      this.notify('Selecciona la nueva forma de pago arriba antes de cambiar.', true);
      return;
    }

    this.http.patch<{ message?: string }>(`${this.contractsUrl}/${contractId}/payment-method`, {
      newMethodPaymentId: this.newMethodPaymentId
    }).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Forma de pago actualizada.', false);
        this.loadContracts();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cambiar forma de pago.'), true)
    });
  }

  cancelContract(contractId: number): void {
    this.http.post<{ message?: string }>(`${this.contractsUrl}/${contractId}/cancel`, {}).subscribe({
      next: (res) => {
        this.notify(res?.message ?? 'Contrato cancelado.', false);
        this.loadContracts();
      },
      error: (err: HttpErrorResponse) => this.notify(this.extractError(err, 'Error al cancelar contrato.'), true)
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
