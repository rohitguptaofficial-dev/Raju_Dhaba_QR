import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { AdminService } from '../../services/admin.service';
import { OrderService } from '../../services/order.service';
import { Admin, DashboardData } from '../../models/admin.model';
import { Order } from '../../models/order.model';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, AdminNavbarComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.scss'
})
export class AdminDashboardComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);

  data: DashboardData | null = null;
  admin: Admin | null = null;
  recentOrders: Order[] = [];
  loading = true;
  ordersLoading = true;
  error = '';
  ordersError = '';

  ngOnInit(): void {
    this.admin = this.adminService.getAdmin();
    this.loadDashboard();
    this.loadRecentOrders();
  }

  loadDashboard(): void {
    this.loading = true;
    this.error = '';
    this.adminService.getDashboardData().subscribe({
      next: (data) => {
        this.data = data;
        this.loading = false;
      },
      error: () => {
        this.error = 'Unable to load dashboard data.';
        this.loading = false;
      }
    });
  }

  loadRecentOrders(): void {
    this.ordersLoading = true;
    this.ordersError = '';
    this.orderService.getOrders().subscribe({
      next: (orders) => {
        this.recentOrders = orders.slice(0, 5);
        this.ordersLoading = false;
      },
      error: () => {
        this.ordersError = 'Unable to load recent orders.';
        this.ordersLoading = false;
      }
    });
  }

  logout(): void {
    this.adminService.logout();
    this.router.navigate(['/admin/login']);
  }

  get displayName(): string {
    return this.admin?.name || 'Admin';
  }

  get displayEmail(): string {
    return this.admin?.email || 'No email available';
  }

  get initials(): string {
    const name = this.displayName.trim();
    if (!name) return 'A';
    const parts = name.split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  }

  statusClass(status: string): string {
    switch (status) {
      case 'Pending': return 'status-pending';
      case 'Accepted': return 'status-accepted';
      case 'Preparing': return 'status-preparing';
      case 'Ready': return 'status-ready';
      case 'Completed': return 'status-completed';
      case 'Cancelled': return 'status-cancelled';
      default: return 'status-pending';
    }
  }

  itemSummary(order: Order): string {
    if (!order.items?.length) return '-';
    return order.items.map((i) => `${i.name} x${i.quantity}`).join(', ');
  }

  trackByOrderId(_: number, order: Order): string {
    return order._id;
  }
}
