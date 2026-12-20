import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, OnDestroy, Output } from '@angular/core';
import { Order, OrderStatus } from '../../models/order.model';

@Component({
  selector: 'app-order-details-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './order-details-dialog.component.html',
  styleUrl: './order-details-dialog.component.scss'
})
export class OrderDetailsDialogComponent implements OnDestroy {
  @Input() order: Order | null = null;
  @Input() title = 'Order Details';
  @Output() readonly closed = new EventEmitter<void>();

  readonly orderFlow: OrderStatus[] = ['Pending', 'Preparing', 'Ready', 'Completed'];

  closing = false;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  ngOnDestroy(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.closeTimer = setTimeout(() => this.closed.emit(), 160);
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

  get trackerStatus(): OrderStatus {
    const status = this.order?.status || 'Pending';
    return status === 'Accepted' ? 'Preparing' : status;
  }

  get trackerIndex(): number {
    return Math.max(0, this.orderFlow.indexOf(this.trackerStatus));
  }

  get whatsappConfirmed(): boolean {
    return !!this.order && (this.order.whatsappConfirmed || this.order.isWhatsappConfirmed || this.order.whatsappStatus === 'Confirmed');
  }

  get whatsappLabel(): string {
    if (this.whatsappConfirmed) return 'WhatsApp confirmed';
    if (this.order?.whatsappStatus === 'Sent') return 'WhatsApp sent';
    return 'WhatsApp pending';
  }

  trackerStepClass(index: number): string {
    if (this.order?.status === 'Cancelled') return '';
    if (index === this.trackerIndex) return 'is-active';
    return index < this.trackerIndex ? 'is-done' : '';
  }

  statusTime(status: OrderStatus): string | null {
    const history = this.order?.statusHistory || [];
    const statusToFind = status === 'Preparing' && this.order?.status === 'Accepted'
      ? 'Accepted'
      : status;
    return history.find((entry) => entry.status === statusToFind)?.changedAt || null;
  }

  trackByItem(_: number, item: { menuItem: string }): string {
    return item.menuItem;
  }
}
