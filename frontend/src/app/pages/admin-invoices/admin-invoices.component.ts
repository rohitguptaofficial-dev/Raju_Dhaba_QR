import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { InvoiceService } from '../../services/invoice.service';
import { InvoiceRecord } from '../../models/invoice.model';
import { OrderStatus } from '../../models/order.model';
import { downloadBlob, writeInvoiceHtml } from '../../utils/invoice';

@Component({
  selector: 'app-admin-invoices',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent],
  templateUrl: './admin-invoices.component.html',
  styleUrl: './admin-invoices.component.scss'
})
export class AdminInvoicesComponent implements OnInit {
  private readonly invoiceService = inject(InvoiceService);

  readonly statuses: OrderStatus[] = ['Pending', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Cancelled'];

  invoices: InvoiceRecord[] = [];
  loading = true;
  error = '';
  search = '';
  searchTable = '';
  statusFilter: 'All' | OrderStatus = 'All';
  openingId = '';
  downloadingId = '';

  ngOnInit(): void {
    this.loadInvoices();
  }

  loadInvoices(): void {
    this.loading = true;
    this.error = '';
    const q = this.search.trim();
    const status = this.statusFilter === 'All' ? undefined : this.statusFilter;
    this.invoiceService.getInvoices(q || status ? { q: q || undefined, status } : undefined).subscribe({
      next: (invoices) => {
        this.invoices = invoices || [];
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load invoices.';
        this.loading = false;
      }
    });
  }

  get filteredInvoices(): InvoiceRecord[] {
    const table = this.searchTable.trim().toLowerCase();
    if (!table) return this.invoices;
    return this.invoices.filter((invoice) =>
      String(invoice.tableNumber).includes(table) ||
      this.shortOrder(invoice).toLowerCase().includes(table) ||
      invoice.orderId.toLowerCase().includes(table) ||
      invoice.invoiceNumber.toLowerCase().includes(table)
    );
  }

  get hasFilters(): boolean {
    return !!this.search.trim() || !!this.searchTable.trim() || this.statusFilter !== 'All';
  }

  get totalBilled(): number {
    return this.invoices.reduce((sum, invoice) => sum + Number(invoice.totalAmount || 0), 0);
  }

  get pendingCount(): number {
    return this.invoices.filter((invoice) => invoice.status === 'Pending').length;
  }

  get completedCount(): number {
    return this.invoices.filter((invoice) => invoice.status === 'Completed').length;
  }

  itemCount(invoice: InvoiceRecord): number {
    return (invoice.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  }

  itemSummary(invoice: InvoiceRecord): string {
    return (invoice.items || []).map((item) => `${item.name} x${item.quantity}`).join(', ');
  }

  shortOrder(invoice: InvoiceRecord): string {
    return String(invoice.orderId || '').slice(-8).toUpperCase();
  }

  statusClass(status: OrderStatus): string {
    return `status-${String(status || '').toLowerCase()}`;
  }

  clearFilters(): void {
    this.search = '';
    this.searchTable = '';
    this.statusFilter = 'All';
    this.loadInvoices();
  }

  viewInvoice(invoice: InvoiceRecord, print = false): void {
    const target = window.open('', '_blank');
    if (!target) {
      this.error = 'Please allow pop-ups to view invoices.';
      return;
    }

    this.openingId = invoice._id;
    this.invoiceService.getInvoiceHtml(invoice._id).subscribe({
      next: (html) => {
        writeInvoiceHtml(target, html);
        this.openingId = '';
        if (print) setTimeout(() => target.print(), 250);
      },
      error: (err) => {
        target.close();
        this.openingId = '';
        this.error = err?.error?.message || 'Unable to open invoice.';
      }
    });
  }

  downloadInvoice(invoice: InvoiceRecord): void {
    this.downloadingId = invoice._id;
    this.invoiceService.downloadInvoice(invoice._id).subscribe({
      next: (blob) => {
        const name = invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
        downloadBlob(blob, `invoice-${name}.html`);
        this.downloadingId = '';
      },
      error: (err) => {
        this.downloadingId = '';
        this.error = err?.error?.message || 'Unable to download invoice.';
      }
    });
  }

  trackByInvoiceId(_: number, invoice: InvoiceRecord): string {
    return invoice._id;
  }
}
