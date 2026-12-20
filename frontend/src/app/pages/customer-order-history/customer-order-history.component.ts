import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, Subscription, forkJoin, of, timer } from 'rxjs';
import { catchError, switchMap, takeUntil, takeWhile } from 'rxjs/operators';
import { CartService } from '../../services/cart.service';
import { OrderService } from '../../services/order.service';
import { Order, OrderStatus, OrderStatusSnapshot } from '../../models/order.model';
import { OrderDetailsDialogComponent } from '../../components/order-details-dialog/order-details-dialog.component';

@Component({
  selector: 'app-customer-order-history',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, OrderDetailsDialogComponent],
  templateUrl: './customer-order-history.component.html',
  styleUrl: './customer-order-history.component.scss'
})
export class CustomerOrderHistoryComponent implements OnInit, OnDestroy {
  private readonly orderService = inject(OrderService);
  private readonly route = inject(ActivatedRoute);
  readonly cart = inject(CartService);

  readonly statuses: OrderStatus[] = ['Pending', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Cancelled'];

  phone = '';
  tableNumber: number | null = null;
  statusFilter: 'All' | OrderStatus = 'All';
  orders: Order[] = [];
  loading = false;
  searched = false;
  error = '';
  selectedOrder: Order | null = null;
  private readonly destroy$ = new Subject<void>();
  private statusPolling: Subscription | null = null;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const table = Number(params.get('table'));
      this.tableNumber = Number.isInteger(table) && table > 0 ? table : null;
      this.phone = this.normalizeIndianPhone(params.get('phone') || '');
      if (this.phone) this.loadHistory();
    });
  }

  get menuQueryParams(): { table?: number } {
    return this.tableNumber ? { table: this.tableNumber } : {};
  }

  get historyQueryParams(): { table?: number; phone?: string } {
    return {
      ...(this.tableNumber ? { table: this.tableNumber } : {}),
      ...(this.phone ? { phone: this.phone } : {})
    };
  }

  get totalOrders(): number {
    return this.orders.length;
  }

  get totalSpent(): number {
    return this.orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
  }

  get filteredOrders(): Order[] {
    if (this.statusFilter === 'All') return this.orders;
    return this.orders.filter((order) => order.status === this.statusFilter);
  }

  normalizeIndianPhone(raw: string): string {
    const digits = String(raw || '').trim().replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
  }

  loadHistory(): void {
    this.normalizeForm();
    if (!/^[6-9]\d{9}$/.test(this.phone)) {
      this.error = 'Enter a valid 10-digit mobile number to view orders.';
      this.searched = false;
      return;
    }

    this.loading = true;
    this.error = '';
    this.searched = true;
    this.statusPolling?.unsubscribe();
    this.statusPolling = null;
    this.orderService
      .getOrderHistory({
        phone: this.phone,
        ...(this.tableNumber ? { tableNumber: this.tableNumber } : {}),
        ...(this.statusFilter === 'All' ? {} : { status: this.statusFilter })
      })
      .subscribe({
        next: (orders) => {
          this.orders = orders || [];
          this.loading = false;
          this.startStatusPolling();
        },
        error: (err) => {
          this.orders = [];
          this.loading = false;
          this.error = err?.error?.message || 'Unable to load order history. Please try again.';
        }
      });
  }

  clearFilters(): void {
    this.phone = '';
    this.tableNumber = null;
    this.statusFilter = 'All';
    this.orders = [];
    this.searched = false;
    this.error = '';
  }

  normalizeForm(): void {
    this.phone = this.normalizeIndianPhone(this.phone);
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

  whatsappLabel(order: Order): string {
    if (order.whatsappConfirmed || order.isWhatsappConfirmed || order.whatsappStatus === 'Confirmed') return 'WhatsApp confirmed';
    if (order.whatsappStatus === 'Sent') return 'WhatsApp sent';
    return 'WhatsApp pending';
  }

  whatsappClass(order: Order): string {
    if (order.whatsappConfirmed || order.isWhatsappConfirmed || order.whatsappStatus === 'Confirmed') return 'whatsapp-confirmed';
    if (order.whatsappStatus === 'Sent') return 'whatsapp-sent';
    return 'whatsapp-pending';
  }

  trackByOrderId(_: number, order: Order): string {
    return order._id;
  }

  openDetails(order: Order): void {
    this.selectedOrder = order;
  }

  closeDetails(): void {
    this.selectedOrder = null;
  }

  isTerminalStatus(status: OrderStatus): boolean {
    return status === 'Completed' || status === 'Cancelled';
  }

  private startStatusPolling(): void {
    const liveIds = this.orders
      .filter((order) => !this.isTerminalStatus(order.status))
      .map((order) => order._id);
    if (!liveIds.length) return;

    this.statusPolling = timer(0, 5000).pipe(
      takeUntil(this.destroy$),
      switchMap(() =>
        forkJoin(
          liveIds.map((id) =>
            this.orderService.getOrderStatus(id).pipe(catchError(() => of(null)))
          )
        )
      ),
      takeWhile(
        (snapshots) => snapshots.some((snapshot) => snapshot && !this.isTerminalStatus(snapshot.status)),
        true
      )
    ).subscribe((snapshots) => {
      for (const snapshot of snapshots) {
        if (snapshot) this.applyStatusSnapshot(snapshot);
      }
    });
  }

  private applyStatusSnapshot(snapshot: OrderStatusSnapshot): void {
    const order = this.orders.find((row) => row._id === snapshot.orderId || row._id === snapshot._id);
    if (!order) return;

    order.status = snapshot.status;
    order.statusChangedAt = snapshot.statusChangedAt;
    order.statusHistory = snapshot.statusHistory;
    order.whatsappStatus = snapshot.whatsappStatus;
    order.whatsappConfirmed = snapshot.whatsappConfirmed;
    order.whatsappSentAt = snapshot.whatsappSentAt;
    order.whatsappConfirmedAt = snapshot.whatsappConfirmedAt;
    order.isWhatsappConfirmed = snapshot.isWhatsappConfirmed;

    if (this.selectedOrder?._id === order._id) {
      this.selectedOrder = { ...order };
    }
  }

  ngOnDestroy(): void {
    this.statusPolling?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }
}
