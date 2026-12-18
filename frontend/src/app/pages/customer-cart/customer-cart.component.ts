import { CommonModule } from '@angular/common';
import { Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { OrderService } from '../../services/order.service';
import { ReviewService } from '../../services/review.service';
import { CreateOrderPayload, Order, OrderItem } from '../../models/order.model';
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

  placing = false;
  orderPlaced = false;
  orderMessage = '';
  whatsappUrl = '';
  placedOrder: Order | null = null;
  placedInvoice: InvoiceRecord | null = null;
  error = '';
  customerName = '';
  customerPhone = '';
  reviewDraft: Record<string, { rating: number; comment: string; saving: boolean; done: boolean; error: string }> = {};
  activeRatingItem: OrderItem | null = null;

  private closeDialogTimer: ReturnType<typeof setTimeout> | null = null;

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

  placeOrder(): void {
    this.error = '';
    this.orderMessage = '';
    this.whatsappUrl = '';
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
        this.orderMessage = 'Order placed successfully.';
        this.whatsappUrl = response.whatsappUrl;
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
    if (this.closeDialogTimer) clearTimeout(this.closeDialogTimer);
  }

  printInvoice(): void {
    if (this.placedOrder) printInvoice(this.placedOrder);
  }

  downloadInvoice(): void {
    if (this.placedOrder) downloadInvoice(this.placedOrder);
  }
}
