import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService, MenuItemDto } from '../app/core/services/auth.service';
import { LoadingService } from '../app/core/services/loading.service';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (loadingService.isLoading()) {
      <div class="global-loader" role="status" aria-label="Procesando solicitud">
        <div class="loader-bar"></div>
      </div>
    }
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <h2>Viamática</h2>
          <span>{{ currentUser?.role }}</span>
        </div>

        <nav class="nav-list">
          @for (item of menuItems(); track item.menuId) {
            <a [routerLink]="item.route" routerLinkActive="active" class="nav-item">
              {{ item.title }}
            </a>
          }
        </nav>

        <div class="sidebar-footer">
          <div class="user-info">{{ currentUser?.username }}</div>
          <button type="button" class="logout-btn" (click)="logout()">Cerrar sesión</button>
        </div>
      </aside>

      <main class="content">
        <router-outlet />
      </main>
    </div>
  `,
  styles: [`
    .shell {
      display: flex;
      min-height: 100vh;
      background: #0f172a;
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .sidebar {
      width: 250px;
      background: #1e293b;
      border-right: 1px solid #334155;
      display: flex;
      flex-direction: column;
      padding: 1.25rem;
      gap: 1.25rem;
    }
    .brand h2 { margin: 0; font-size: 1.3rem; }
    .brand span { font-size: 0.8rem; color: #93c5fd; }
    .nav-list { display: flex; flex-direction: column; gap: 0.35rem; flex: 1; }
    .nav-item {
      text-decoration: none;
      color: #cbd5e1;
      padding: 0.6rem 0.8rem;
      border-radius: 8px;
      font-size: 0.92rem;
    }
    .nav-item:hover { background: #334155; color: #fff; }
    .nav-item.active { background: #2563eb; color: #fff; font-weight: 600; }
    .sidebar-footer { border-top: 1px solid #334155; padding-top: 1rem; display: flex; flex-direction: column; gap: 0.6rem; }
    .user-info { font-size: 0.85rem; color: #94a3b8; }
    .logout-btn {
      padding: 0.55rem;
      border-radius: 8px;
      border: 1px solid #475569;
      background: transparent;
      color: #fca5a5;
      cursor: pointer;
    }
    .logout-btn:hover { background: rgba(239, 68, 68, 0.15); }
    .content { flex: 1; padding: 1.75rem; overflow-y: auto; }
    .global-loader {
      position: fixed; top: 0; left: 0; right: 0; height: 3px;
      background: rgba(59, 130, 246, 0.2); z-index: 9999; overflow: hidden;
    }
    .loader-bar {
      width: 40%; height: 100%; background: #38bdf8;
      animation: slideLoader 1.1s infinite ease-in-out;
    }
    @keyframes slideLoader {
      0% { transform: translateX(-100%); }
      100% { transform: translateX(350%); }
    }
  `]
})
export class MainLayoutComponent implements OnInit {
  private readonly authService = inject(AuthService);
  readonly loadingService = inject(LoadingService);

  currentUser = this.authService.getCurrentUser();
  menuItems = signal<MenuItemDto[]>([]);

  ngOnInit(): void {
    this.authService.getMenu().subscribe({
      next: (items) => {
        this.menuItems.set([...items].sort((a, b) => a.sortOrder - b.sortOrder));
      },
      error: () => {
        this.menuItems.set([]);
      }
    });
  }

  logout(): void {
    this.authService.logout();
  }
}