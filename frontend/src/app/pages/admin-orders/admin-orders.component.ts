import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { OrderDetailsDialogComponent } from '../../components/order-details-dialog/order-details-dialog.component';
import { OrderService } from '../../services/order.service';
import { Order, OrderStatus } from '../../models/order.model';
import { downloadInvoice, printInvoice } from '../../utils/invoice';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent, OrderDetailsDialogComponent],
  templateUrl: './admin-orders.component.html',
  styleUrl: './admin-orders.component.scss'
})
export class AdminOrdersComponent implements OnInit, OnDestroy {
  private readonly orderService = inject(OrderService);

  readonly statuses: OrderStatus[] = ['Pending', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Cancelled'];
  orders: Order[] = [];
  loading = true;
  error = '';
  updatingIds = new Set<string>();
  searchTable = '';
  statusFilter: 'All' | OrderStatus = 'All';
  searchCustomer = '';
  categoryFilter = 'All';
  priceMin: number | null = null;
  priceMax: number | null = null;
  readonly pricePresets: { label: string; min: number | null; max: number | null }[] = [
    { label: 'Any price', min: null, max: null },
    { label: 'Under Rs 100', min: 0, max: 100 },
    { label: 'Rs 100-200', min: 100, max: 200 },
    { label: 'Rs 200+', min: 200, max: null }
  ];
  categories: string[] = [];
  dateFrom = '';
  dateTo = '';
  selectedOrder: Order | null = null;
  searching = false;
  filterError = '';

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequestId = 0;

  ngOnInit(): void {
    this.loadCategories();
    this.loadOrders();
  }

  loadCategories(): void {
    this.orderService.getCategories().subscribe({
      next: (categories) => {
        if (categories?.length) this.categories = categories;
      },
      error: () => undefined
    });
  }

  onFilterChange(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadOrders(), 220);
  }

  selectPricePreset(preset: { min: number | null; max: number | null }): void {
    this.priceMin = preset.min;
    this.priceMax = preset.max;
    this.onFilterChange();
  }

  isPricePresetActive(preset: { min: number | null; max: number | null }): boolean {
    return this.priceMin === preset.min && this.priceMax === preset.max;
  }

  hasActiveFilters(): boolean {
    return (
      this.searchTable.trim().length > 0 ||
      this.searchCustomer.trim().length > 0 ||
      this.statusFilter !== 'All' ||
      this.categoryFilter !== 'All' ||
      this.priceMin !== null ||
      this.priceMax !== null ||
      !!this.dateFrom ||
      !!this.dateTo
    );
  }

  loadOrders(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.loading = true;
    this.error = '';
    this.filterError = '';

    const minPrice = this.parsePrice(this.priceMin);
    const maxPrice = this.parsePrice(this.priceMax);
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      this.filterError = 'Minimum price cannot be greater than maximum price.';
      this.loading = false;
      this.searching = false;
      return;
    }

    const query: {
      q?: string;
      tableNumber?: number;
      status?: OrderStatus;
      category?: string;
      minPrice?: number;
      maxPrice?: number;
      from?: string;
      to?: string;
    } = {};
    const q = this.searchCustomer.trim();
    const tableTerm = this.searchTable.trim();
    const table = Number(tableTerm);
    const orderTerm = tableTerm && !(Number.isInteger(table) && table > 0) ? tableTerm : '';
    const combinedQuery = [q, orderTerm].filter(Boolean).join(' ');
    if (combinedQuery) query.q = combinedQuery;
    if (Number.isInteger(table) && table > 0) query.tableNumber = table;
    if (this.statusFilter !== 'All') query.status = this.statusFilter;
    if (this.categoryFilter !== 'All') query.category = this.categoryFilter;
    if (minPrice !== null) query.minPrice = minPrice;
    if (maxPrice !== null) query.maxPrice = maxPrice;
    if (this.dateFrom) query.from = this.dateFrom;
    if (this.dateTo) query.to = this.dateTo;

    const requestId = ++this.searchRequestId;
    this.searching = true;
    this.orderService.getOrders(Object.keys(query).length ? query : undefined).subscribe({
      next: (orders) => {
        if (requestId !== this.searchRequestId) return;
        this.orders = orders;
        if (!this.categories.length) {
          this.categories = Array.from(
            new Set(
              orders.flatMap((order) =>
                order.items
                  .map((item) => item.category)
                  .filter((category): category is string => !!category)
              )
            )
          ).sort();
        }
        this.loading = false;
        this.searching = false;
      },
      error: (err) => {
        if (requestId !== this.searchRequestId) return;
        this.error = err?.error?.message || 'Unable to load orders.';
        this.loading = false;
        this.searching = false;
      }
    });
  }

  setStatus(order: Order, status: OrderStatus): void {
    if (order.status === status || this.isUpdating(order._id)) {
      return;
    }
    const previous = order.status;
    const previousHistory = order.statusHistory;
    const previousChangedAt = order.statusChangedAt;
    this.updatingIds.add(order._id);
    this.error = '';
    order.status = status;

    this.orderService.updateOrderStatus(order._id, status).subscribe({
      next: (updated) => {
        order.status = updated.status;
        order.statusChangedAt = updated.statusChangedAt;
        order.statusHistory = updated.statusHistory;
        this.updatingIds.delete(order._id);
        this.loadOrders();
      },
      error: (err) => {
        order.status = previous;
        order.statusChangedAt = previousChangedAt;
        order.statusHistory = previousHistory;
        this.updatingIds.delete(order._id);
        this.error = err?.error?.message || `Failed to update order ${order._id}.`;
      }
    });
  }

  cancelOrder(order: Order): void {
    if (this.isUpdating(order._id)) {
      return;
    }
    const confirmed = window.confirm(`Cancel order #${order._id.slice(-8).toUpperCase()}?`);
    if (confirmed) {
      this.setStatus(order, 'Cancelled');
    }
  }

  get filteredOrders(): Order[] {
    return this.orders;
  }

  countBy(status: OrderStatus): number {
    return this.orders.filter((o) => o.status === status).length;
  }

  clearFilters(): void {
    this.searchTable = '';
    this.statusFilter = 'All';
    this.searchCustomer = '';
    this.categoryFilter = 'All';
    this.priceMin = null;
    this.priceMax = null;
    this.dateFrom = '';
    this.dateTo = '';
    this.loadOrders();
  }

  private parsePrice(raw: number | string | null | undefined): number | null {
    if (raw === null || raw === undefined || raw === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  isUpdating(id: string): boolean {
    return this.updatingIds.has(id);
  }

  openDetails(order: Order): void {
    this.selectedOrder = order;
  }

  closeDetails(): void {
    this.selectedOrder = null;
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

  nextStatus(status: OrderStatus): OrderStatus | null {
    switch (status) {
      case 'Pending': return 'Preparing';
      case 'Accepted': return 'Preparing';
      case 'Preparing': return 'Ready';
      case 'Ready': return 'Completed';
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

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }
}
