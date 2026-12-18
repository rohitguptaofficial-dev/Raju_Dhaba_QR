import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { OrderService } from '../../services/order.service';
import { Order, OrderStatus } from '../../models/order.model';
import { downloadInvoice, printInvoice } from '../../utils/invoice';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent],
  templateUrl: './admin-orders.component.html',
  styleUrl: './admin-orders.component.scss'
})
export class AdminOrdersComponent implements OnInit {
  private readonly orderService = inject(OrderService);

  readonly statuses: OrderStatus[] = ['Pending', 'Accepted', 'Preparing', 'Completed', 'Cancelled'];
  orders: Order[] = [];
  loading = true;
  error = '';
  updatingIds = new Set<string>();
  searchTable = '';
  statusFilter: 'All' | OrderStatus = 'All';
  searchCustomer = '';

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading = true;
    this.error = '';
    const q = this.searchCustomer.trim();
    this.orderService.getOrders(q ? { q } : undefined).subscribe({
      next: (orders) => {
        this.orders = orders;
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load orders.';
        this.loading = false;
      }
    });
  }

  onStatusChange(order: Order, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const nextStatus = select.value as OrderStatus;
    if (!nextStatus || nextStatus === order.status) {
      return;
    }

    const previous = order.status;
    this.updatingIds.add(order._id);
    order.status = nextStatus;

    this.orderService.updateOrderStatus(order._id, nextStatus).subscribe({
      next: (updated) => {
        order.status = updated.status;
        this.updatingIds.delete(order._id);
      },
      error: (err) => {
        order.status = previous;
        this.updatingIds.delete(order._id);
        this.error = err?.error?.message || `Failed to update order ${order._id}.`;
        select.value = previous;
      }
    });
  }

  setStatus(order: Order, status: OrderStatus): void {
    if (order.status === status || this.isUpdating(order._id)) {
      return;
    }
    const previous = order.status;
    this.updatingIds.add(order._id);
    order.status = status;
    this.orderService.updateOrderStatus(order._id, status).subscribe({
      next: (updated) => {
        order.status = updated.status;
        this.updatingIds.delete(order._id);
      },
      error: (err) => {
        order.status = previous;
        this.updatingIds.delete(order._id);
        this.error = err?.error?.message || `Failed to update order ${order._id}.`;
      }
    });
  }

  get filteredOrders(): Order[] {
    const q = this.searchTable.trim().toLowerCase();
    const cq = this.searchCustomer.trim().toLowerCase();
    const cqDigits = cq.replace(/\D/g, '');
    return this.orders.filter((o) => {
      const matchesStatus = this.statusFilter === 'All' || o.status === this.statusFilter;
      const matchesTable = !q || String(o.tableNumber).includes(q) || o._id.toLowerCase().includes(q);
      const name = String(o.customerName || '').toLowerCase();
      const phone = String(o.customerPhone || '');
      const phoneDigits = phone.replace(/\D/g, '');
      const matchesCustomer = !cq || name.includes(cq) || (cqDigits ? phoneDigits.includes(cqDigits) : phone.toLowerCase().includes(cq));
      return matchesStatus && matchesTable && matchesCustomer;
    });
  }

  countBy(status: OrderStatus): number {
    return this.orders.filter((o) => o.status === status).length;
  }

  clearFilters(): void {
    this.searchTable = '';
    this.statusFilter = 'All';
    this.searchCustomer = '';
    this.loadOrders();
  }

  isUpdating(id: string): boolean {
    return this.updatingIds.has(id);
  }

  statusClass(status: string): string {
    switch (status) {
      case 'Pending': return 'status-pending';
      case 'Accepted': return 'status-accepted';
      case 'Preparing': return 'status-preparing';
      case 'Completed': return 'status-completed';
      case 'Cancelled': return 'status-cancelled';
      default: return 'status-pending';
    }
  }

  nextStatus(status: OrderStatus): OrderStatus | null {
    switch (status) {
      case 'Pending': return 'Accepted';
      case 'Accepted': return 'Preparing';
      case 'Preparing': return 'Completed';
      default: return null;
    }
  }

  itemSummary(order: Order): string {
    return order.items.map((item) => `${item.name} x${item.quantity}`).join(', ');
  }

  trackByOrderId(_: number, order: Order): string {
    return order._id;
  }

  printInvoice(order: Order): void { printInvoice(order); }
  downloadInvoice(order: Order): void { downloadInvoice(order); }
}
