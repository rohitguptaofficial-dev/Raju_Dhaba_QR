import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { TableService } from '../../services/table.service';
import { DiningTable, TablePayload } from '../../models/table.model';

@Component({
  selector: 'app-admin-tables',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AdminNavbarComponent],
  templateUrl: './admin-tables.component.html',
  styleUrl: './admin-tables.component.scss'
})
export class AdminTablesComponent implements OnInit {
  private readonly tableService = inject(TableService);
  private readonly fb = inject(FormBuilder);

  tables: DiningTable[] = [];
  loading = true;
  saving = false;
  error = '';
  success = '';
  editingId: string | null = null;
  busyIds = new Set<string>();
  copiedTableId: string | null = null;
  private copyResetTimer?: number;

  readonly form = this.fb.nonNullable.group({
    tableNumber: [1, [Validators.required, Validators.min(1)]],
    isActive: [true]
  });

  ngOnInit(): void {
    this.loadTables();
  }

  get f() {
    return this.form.controls;
  }

  get menuBaseUrl(): string {
    return `${environment.frontendUrl}/menu`;
  }

  get activeCount(): number {
    return this.tables.filter((table) => table.isActive).length;
  }

  get inactiveCount(): number {
    return this.tables.length - this.activeCount;
  }

  focusForm(): void {
    this.startAdd();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  loadTables(): void {
    this.loading = true;
    this.error = '';
    this.tableService.getTables().subscribe({
      next: (tables) => {
        this.tables = tables;
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load tables.';
        this.loading = false;
      }
    });
  }

  startAdd(): void {
    this.editingId = null;
    this.success = '';
    this.error = '';
    this.form.reset({ tableNumber: this.nextSuggestedNumber(), isActive: true });
  }

  startEdit(table: DiningTable): void {
    this.editingId = table._id;
    this.success = '';
    this.error = '';
    this.form.reset({ tableNumber: table.tableNumber, isActive: table.isActive });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  save(): void {
    this.success = '';
    this.error = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const payload: TablePayload = {
      tableNumber: Number(this.form.controls.tableNumber.value),
      isActive: this.form.controls.isActive.value
    };
    this.saving = true;
    const request = this.editingId
      ? this.tableService.updateTable(this.editingId, payload)
      : this.tableService.addTable(payload);

    request.subscribe({
      next: (saved) => {
        if (this.editingId) {
          this.tables = this.tables.map((t) => (t._id === saved._id ? saved : t)).sort((a, b) => a.tableNumber - b.tableNumber);
          this.success = `Table ${saved.tableNumber} updated.`;
        } else {
          this.tables = [...this.tables, saved].sort((a, b) => a.tableNumber - b.tableNumber);
          this.success = `Table ${saved.tableNumber} added.`;
        }
        this.saving = false;
        this.startAdd();
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.message || 'Unable to save table.';
      }
    });
  }

  deleteTable(table: DiningTable): void {
    if (!confirm(`Delete Table ${table.tableNumber}?`)) {
      return;
    }
    this.error = '';
    this.success = '';
    this.busyIds.add(table._id);
    this.tableService.deleteTable(table._id).subscribe({
      next: () => {
        this.tables = this.tables.filter((t) => t._id !== table._id);
        if (this.editingId === table._id) {
          this.startAdd();
        }
        this.busyIds.delete(table._id);
        this.success = `Table ${table.tableNumber} deleted.`;
      },
      error: (err) => {
        this.busyIds.delete(table._id);
        this.error = err?.error?.message || 'Unable to delete table.';
      }
    });
  }

  toggleActive(table: DiningTable): void {
    this.error = '';
    this.success = '';
    const nextValue = !table.isActive;
    this.busyIds.add(table._id);
    this.tableService.updateTable(table._id, { isActive: nextValue }).subscribe({
      next: (updated) => {
        table.isActive = updated.isActive;
        this.busyIds.delete(table._id);
      },
      error: (err) => {
        this.busyIds.delete(table._id);
        this.error = err?.error?.message || 'Unable to update table status.';
      }
    });
  }

  isBusy(id: string): boolean {
    return this.busyIds.has(id);
  }

  trackById(_: number, table: DiningTable): string {
    return table._id;
  }

  tableMenuUrl(tableNumber: number): string {
    return `${this.menuBaseUrl}?table=${tableNumber}`;
  }

  qrImageUrl(tableNumber: number): string {
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(this.tableMenuUrl(tableNumber))}`;
  }

  async copyMenuLink(table: DiningTable): Promise<void> {
    const link = this.tableMenuUrl(table.tableNumber);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        const input = document.createElement('textarea');
        input.value = link;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      this.copiedTableId = table._id;
      this.error = '';
      this.success = `Menu link for Table ${table.tableNumber} copied.`;
      window.clearTimeout(this.copyResetTimer);
      this.copyResetTimer = window.setTimeout(() => {
        this.copiedTableId = null;
      }, 2000);
    } catch {
      this.error = 'Unable to copy menu link.';
      this.success = '';
    }
  }

  async downloadQr(table: DiningTable): Promise<void> {
    try {
      const response = await fetch(this.qrImageUrl(table.tableNumber));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `table-${table.tableNumber}-qr.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      window.open(this.qrImageUrl(table.tableNumber), '_blank');
    }
  }

  private nextSuggestedNumber(): number {
    const max = this.tables.reduce((m, t) => Math.max(m, t.tableNumber), 0);
    return max + 1;
  }
}
