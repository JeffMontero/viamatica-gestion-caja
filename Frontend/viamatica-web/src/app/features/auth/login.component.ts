import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <h1>Viamática</h1>
          <p>{{ isRecoverMode ? 'Recuperar contraseña' : 'Gestión de Caja y Turnos' }}</p>
        </div>

        @if (!isRecoverMode) {
          <form [formGroup]="loginForm" (ngSubmit)="onLogin()">
            <div class="field">
              <label for="username">Usuario</label>
              <input id="username" type="text" formControlName="username" placeholder="Ej. admin1234" />
              @if (loginForm.controls.username.touched && loginForm.controls.username.invalid) {
                <small class="field-error">8–20 caracteres alfanuméricos (letras y al menos un número).</small>
              }
            </div>

            <div class="field">
              <label for="password">Contraseña</label>
              <input id="password" type="password" formControlName="password" placeholder="••••••••" />
              @if (loginForm.controls.password.touched && loginForm.controls.password.invalid) {
                <small class="field-error">Ingresa tu contraseña (8–30 caracteres).</small>
              }
            </div>

            @if (errorMsg) {
              <div class="alert error">{{ errorMsg }}</div>
            }

            <button type="submit" [disabled]="loginForm.invalid || loading">
              {{ loading ? 'Ingresando...' : 'Iniciar sesión' }}
            </button>

            <button type="button" class="link-btn" (click)="toggleMode(true)">
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        } @else {
          <form [formGroup]="recoverForm" (ngSubmit)="onRecover()">
            <div class="field">
              <label for="recUsername">Usuario</label>
              <input id="recUsername" type="text" formControlName="username" />
            </div>

            <div class="field">
              <label for="recEmail">Correo electrónico</label>
              <input id="recEmail" type="email" formControlName="email" />
            </div>

            <div class="field">
              <label for="newPassword">Nueva contraseña</label>
              <input id="newPassword" type="password" formControlName="newPassword" />
              <small>8–30 caracteres, al menos 1 mayúscula y 1 número.</small>
            </div>

            @if (errorMsg) {
              <div class="alert error">{{ errorMsg }}</div>
            }
            @if (successMsg) {
              <div class="alert success">{{ successMsg }}</div>
            }

            <button type="submit" [disabled]="recoverForm.invalid || loading">
              {{ loading ? 'Actualizando...' : 'Actualizar contraseña' }}
            </button>

            <button type="button" class="link-btn" (click)="toggleMode(false)">
              Volver al inicio de sesión
            </button>
          </form>
        }
      </div>
    </div>
  `,
  styles: [`
    .auth-wrapper {
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0f172a;
      padding: 1rem;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .auth-card {
      width: 100%;
      max-width: 390px;
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 2rem;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.35);
    }
    .auth-header { margin-bottom: 1.5rem; }
    .auth-header h1 { margin: 0 0 0.25rem; font-size: 1.6rem; }
    .auth-header p { margin: 0; color: #94a3b8; font-size: 0.92rem; }
    .field { display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 1rem; }
    label { font-size: 0.85rem; color: #cbd5e1; }
    input {
      padding: 0.65rem 0.75rem;
      border-radius: 8px;
      border: 1px solid #475569;
      background: #0f172a;
      color: #f8fafc;
      font-size: 0.95rem;
    }
    small { color: #94a3b8; font-size: 0.75rem; }
    small.field-error { color: #fca5a5; }
    button[type="submit"] {
      width: 100%;
      padding: 0.7rem;
      border: none;
      border-radius: 8px;
      background: #3b82f6;
      color: #fff;
      font-weight: 600;
      cursor: pointer;
      margin-top: 0.25rem;
    }
    button[disabled] { opacity: 0.6; cursor: not-allowed; }
    .link-btn {
      width: 100%;
      margin-top: 0.75rem;
      background: transparent;
      border: none;
      color: #93c5fd;
      cursor: pointer;
      font-size: 0.85rem;
    }
    .alert { padding: 0.65rem 0.75rem; border-radius: 8px; margin-bottom: 0.9rem; font-size: 0.85rem; }
    .alert.error { background: rgba(239, 68, 68, 0.15); border: 1px solid #ef4444; color: #fca5a5; }
    .alert.success { background: rgba(34, 197, 94, 0.15); border: 1px solid #22c55e; color: #86efac; }
  `]
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  isRecoverMode = false;
  loading = false;
  errorMsg = '';
  successMsg = '';

  loginForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,20}$/)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(30)]]
  });

  recoverForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,20}$/)]],
    email: ['', [Validators.required, Validators.email]],
    newPassword: ['', [Validators.required, Validators.pattern(/^(?=.*[A-Z])(?=.*\d).{8,30}$/)]]
  });

  toggleMode(recover: boolean): void {
    this.isRecoverMode = recover;
    this.errorMsg = '';
    this.successMsg = '';
  }

  onLogin(): void {
    if (this.loginForm.invalid) return;
    this.loading = true;
    this.errorMsg = '';

    const { username, password } = this.loginForm.getRawValue();
    this.authService.login(username, password).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/bienvenida']);
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message ?? 'No se pudo iniciar sesión.';
      }
    });
  }

  onRecover(): void {
    if (this.recoverForm.invalid) return;
    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    const { username, email, newPassword } = this.recoverForm.getRawValue();
    this.authService.recoverPassword(username, email, newPassword).subscribe({
      next: (res) => {
        this.loading = false;
        this.successMsg = res.message ?? 'Contraseña actualizada.';
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message ?? 'Error al actualizar la contraseña.';
      }
    });
  }
}