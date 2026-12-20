import { CommonModule } from '@angular/common';
import { Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, Subscription, timer } from 'rxjs';
import { catchError, switchMap, takeUntil, takeWhile } from 'rxjs/operators';
import { CartService } from '../../services/cart.service';
import { OrderService } from '../../services/order.service';
import { ReviewService } from '../../services/review.service';
import {
  CreateOrderPayload,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusSnapshot,
  WhatsappConfirmationResponse,
  WhatsappStatus
} from '../../models/order.model';
import { InvoiceRecord } from '../../models/invoice.model';
import { downloadInvoice, printInvoice } from '../../utils/invoice';
import { StarRatingComponent } from '../../components/star-rating/star-rating.component';
import { ReviewDialogComponent } from '../../components/review-dialog/review-dialog.component';

@Component({
  selector: 'app-customer-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, StarRatingComponent, ReviewDialogComponent],
  templateUrl: './customer-cart.component.html',
  styleUrl: './customer-cart.component.scss'
})
export class CustomerCartComponent implements OnDestroy {
  readonly cart = inject(CartService);
  private readonly orderService = inject(OrderService);
  private readonly reviewService = inject(ReviewService);
  private readonly router = inject(Router);

  placing = false;
  orderPlaced = false;
  orderMessage = '';
  whatsappUrl = '';
  whatsappStatus: WhatsappStatus = 'Pending';
  whatsappConfirmedAt = '';
  whatsappSubmitting = false;
  whatsappError = '';
  placedOrder: Order | null = null;
  placedInvoice: InvoiceRecord | null = null;
  error = '';
  customerName = '';
  customerPhone = '';
  reviewDraft: Record<string, { rating: number; comment: string; saving: boolean; done: boolean; error: string }> = {};
  activeRatingItem: OrderItem | null = null;
  readonly orderFlow: OrderStatus[] = ['Pending', 'Preparing', 'Ready', 'Completed'];
  readonly trackerMessages: Record<OrderStatus, string> = {
    Pending: 'Order received. The kitchen will start shortly.',
    Accepted: 'Order accepted. It will be prepared shortly.',
    Preparing: 'Your order is being prepared.',
    Ready: 'Your order is ready.',
    Completed: 'Order completed. Enjoy your meal!',
    Cancelled: 'This order was cancelled.'
  };

  private closeDialogTimer: ReturnType<typeof setTimeout> | null = null;
  private whatsappRedirectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly destroy$ = new Subject<void>();
  private statusPolling: Subscription | null = null;

  get tableLabel(): string {
    const table = this.cart.getTableNumber();
    return table ? `Table ${table}` : 'Table Not Selected';
  }

  get menuLink(): any[] {
    return ['/'];
  }

  get menuQueryParams(): { table?: number } {
    const table = this.cart.getTableNumber();
    return table ? { table } : {};
  }

  get historyQueryParams(): { table?: number } {
    const table = this.cart.getTableNumber();
    return table ? { table } : {};
  }

  get whatsappConfirmed(): boolean {
    return this.whatsappStatus === 'Confirmed' || this.placedOrder?.whatsappConfirmed === true;
  }

  get whatsappSent(): boolean {
    return this.whatsappStatus !== 'Pending';
  }

  orderHistoryQueryParams(order: Order): { phone: string; table: number } {
    return { phone: this.customerPhone, table: order.tableNumber };
  }

  get billInvoiceNumber(): string {
    return this.placedInvoice?.invoiceNumber || this.placedOrder?.invoiceNumber || '';
  }

  get billDate(): string {
    return this.placedInvoice?.issuedAt || this.placedOrder?.createdAt || '';
  }

  get billStatus(): string {
    return this.placedOrder?.status || 'Pending';
  }

  billStatusClass(): string {
    return `bill-status-${this.billStatus.toLowerCase()}`;
  }

  get trackerStatus(): OrderStatus {
    const status = this.placedOrder?.status || 'Pending';
    return status === 'Accepted' ? 'Preparing' : status;
  }

  get trackerIndex(): number {
    return Math.max(0, this.orderFlow.indexOf(this.trackerStatus));
  }

  get trackerMessage(): string {
    return this.trackerMessages[this.placedOrder?.status || 'Pending'];
  }

  get trackerLive(): boolean {
    return !this.isTerminalStatus(this.trackerStatus);
  }

  trackerStepClass(index: number): string {
    if (this.placedOrder?.status === 'Cancelled') return '';
    if (index === this.trackerIndex) return 'is-active';
    return index < this.trackerIndex ? 'is-done' : '';
  }

  statusTime(status: OrderStatus): string | null {
    const history = this.placedOrder?.statusHistory || [];
    const statusToFind = status === 'Preparing' && this.placedOrder?.status === 'Accepted'
      ? 'Accepted'
      : status;
    return history.find((entry) => entry.status === statusToFind)?.changedAt || null;
  }

  isTerminalStatus(status: OrderStatus): boolean {
    return status === 'Completed' || status === 'Cancelled';
  }

  increase(itemId: string): void {
    this.cart.increaseQuantity(itemId);
  }

  decrease(itemId: string): void {
    this.cart.decreaseQuantity(itemId);
  }

  remove(itemId: string): void {
    this.cart.removeItem(itemId);
  }

  private normalizeIndianPhone(raw: string): string {
    const digits = String(raw || '').trim().replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
  }

  private startStatusPolling(): void {
    const id = this.placedOrder?._id;
    if (!id) return;

    this.statusPolling?.unsubscribe();
    this.statusPolling = timer(0, 5000).pipe(
      takeUntil(this.destroy$),
      switchMap(() => this.orderService.getOrderStatus(id).pipe(catchError(() => EMPTY))),
      takeWhile((snapshot) => !this.isTerminalStatus(snapshot.status), true)
    ).subscribe({
      next: (snapshot) => this.applyStatusSnapshot(snapshot)
    });
  }

  private applyStatusSnapshot(snapshot: OrderStatusSnapshot): void {
    const order = this.placedOrder;
    if (!order) return;

    const changed = order.status !== snapshot.status;
    order.status = snapshot.status;
    order.statusChangedAt = snapshot.statusChangedAt;
    order.statusHistory = snapshot.statusHistory;
    if (changed) {
      this.orderMessage = snapshot.statusMessage || 'Order status updated.';
    }
  }

  placeOrder(): void {
    this.error = '';
    this.orderMessage = '';
    this.whatsappUrl = '';
    this.whatsappStatus = 'Pending';
    this.whatsappConfirmedAt = '';
    this.whatsappSubmitting = false;
    this.whatsappError = '';
    this.statusPolling?.unsubscribe();
    this.statusPolling = null;
    if (this.whatsappRedirectTimer) clearTimeout(this.whatsappRedirectTimer);
    this.whatsappRedirectTimer = null;
    this.placedOrder = null;
    this.placedInvoice = null;
    this.reviewDraft = {};

    const tableNumber = this.cart.getTableNumber();
    if (!tableNumber) {
      this.error = 'Please select a table from the menu QR link before placing an order.';
      return;
    }

    const items = this.cart.getItems();
    if (items.length === 0) {
      this.error = 'Your cart is empty.';
      return;
    }

    const name = String(this.customerName || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 60) {
      this.error = 'Please enter your name (2-60 characters).';
      return;
    }
    this.customerName = name;

    const phone = this.normalizeIndianPhone(this.customerPhone);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      this.error = 'Please enter a valid 10-digit mobile number.';
      return;
    }
    this.customerPhone = phone;

    const payload: CreateOrderPayload = {
      tableNumber,
      customerName: name,
      customerPhone: phone,
      items: items.map((entry) => ({
        menuItem: entry.item._id,
        quantity: entry.quantity
      }))
    };

    this.placing = true;
    this.orderService.createOrder(payload).subscribe({
      next: (response) => {
        this.cart.clear();
        this.placing = false;
        this.orderPlaced = true;
        this.orderMessage = 'Order placed. Send it on WhatsApp to confirm it.';
        this.whatsappUrl = response.whatsappUrl;
        this.whatsappStatus = response.order.whatsappStatus || 'Pending';
        this.placedOrder = response.order;
        this.placedInvoice = response.invoice || null;
        this.initReviewDrafts(response.order);
      },
      error: (err) => {
        this.placing = false;
        this.error = err?.error?.message || 'Could not place order. Please try again.';
      }
    });
  }

  markWhatsappSent(): void {
    const order = this.placedOrder;
    if (!order || this.whatsappStatus !== 'Pending') return;

    this.whatsappError = '';
    this.orderService.markWhatsappSent(order._id, this.confirmationPhone()).subscribe({
      next: (response) => this.applyWhatsappConfirmation(response),
      error: (err) => {
        this.whatsappError = err?.error?.message || 'Could not record the WhatsApp step. Please try again.';
      }
    });
  }

  confirmWhatsappSent(): void {
    const order = this.placedOrder;
    if (!order || this.whatsappSubmitting || this.whatsappConfirmed) return;

    this.whatsappSubmitting = true;
    this.whatsappError = '';
    this.orderService.confirmWhatsappOrder(order._id, this.confirmationPhone()).subscribe({
      next: (response) => {
        this.whatsappSubmitting = false;
        this.applyWhatsappConfirmation(response);
        this.orderMessage = 'Order Confirmed. Your order has been sent to the kitchen.';
        this.startStatusPolling();
        this.redirectToHistory(order);
      },
      error: (err) => {
        this.whatsappSubmitting = false;
        this.whatsappError = err?.error?.message || 'Could not confirm the WhatsApp step. Please try again.';
      }
    });
  }

  private confirmationPhone(): string {
    return this.customerPhone || this.placedOrder?.customerPhone || '';
  }

  private applyWhatsappConfirmation(response: WhatsappConfirmationResponse): void {
    this.whatsappStatus = response.whatsappStatus;
    this.whatsappConfirmedAt = response.whatsappConfirmedAt || '';
    if (this.placedOrder) {
      this.placedOrder.whatsappStatus = response.whatsappStatus;
      this.placedOrder.whatsappConfirmed = response.whatsappConfirmed;
      this.placedOrder.whatsappSentAt = response.whatsappSentAt;
      this.placedOrder.whatsappConfirmedAt = response.whatsappConfirmedAt;
      this.placedOrder.isWhatsappConfirmed = response.isWhatsappConfirmed;
    }
  }

  private redirectToHistory(order: Order): void {
    if (this.whatsappRedirectTimer) clearTimeout(this.whatsappRedirectTimer);
    this.whatsappRedirectTimer = setTimeout(() => {
      void this.router.navigate(['/order-history'], { queryParams: this.orderHistoryQueryParams(order) });
    }, 1600);
  }

  private initReviewDrafts(order: Order): void {
    const drafts: typeof this.reviewDraft = {};
    for (const item of order.items || []) {
      const key = String(item.menuItem);
      if (!drafts[key]) {
        drafts[key] = { rating: 0, comment: '', saving: false, done: false, error: '' };
      }
    }
    this.reviewDraft = drafts;
  }

  get activeDraft() {
    const item = this.activeRatingItem;
    return item ? this.reviewDraft[item.menuItem] : undefined;
  }

  openRatingDialog(item: OrderItem): void {
    this.activeRatingItem = item;
    if (!this.reviewDraft[item.menuItem]) {
      this.reviewDraft[item.menuItem] = { rating: 0, comment: '', saving: false, done: false, error: '' };
    }
    this.reviewDraft[item.menuItem].error = '';
  }

  closeRatingDialog(): void {
    this.activeRatingItem = null;
  }

  submitRating(payload: { rating: number; comment: string }): void {
    const order = this.placedOrder;
    const item = this.activeRatingItem;
    if (!order || !item) return;

    const draft = this.reviewDraft[item.menuItem];
    if (!draft || draft.done || draft.saving) return;

    draft.rating = payload.rating;
    draft.comment = payload.comment;
    draft.error = '';
    draft.saving = true;

    this.reviewService.createReview({
      orderId: order._id,
      menuItem: item.menuItem,
      rating: payload.rating,
      comment: payload.comment
    }).subscribe({
      next: () => {
        draft.saving = false;
        draft.done = true;
        if (this.closeDialogTimer) clearTimeout(this.closeDialogTimer);
        this.closeDialogTimer = setTimeout(() => {
          if (this.activeRatingItem?.menuItem === item.menuItem) this.activeRatingItem = null;
        }, 950);
      },
      error: (err) => {
        draft.saving = false;
        draft.error = err?.error?.message || 'Could not submit review.';
      }
    });
  }

  ngOnDestroy(): void {
    this.statusPolling?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
    if (this.closeDialogTimer) clearTimeout(this.closeDialogTimer);
    if (this.whatsappRedirectTimer) clearTimeout(this.whatsappRedirectTimer);
  }

  printInvoice(): void {
    if (this.placedOrder) printInvoice(this.placedOrder);
  }

  downloadInvoice(): void {
    if (this.placedOrder) downloadInvoice(this.placedOrder);
  }
}
