import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { InvoiceRecord } from '../models/invoice.model';

@Injectable({
  providedIn: 'root'
})
export class InvoiceService {
  private readonly api = inject(ApiService);
  private readonly endpoint = '/invoices';

  getInvoices(query?: { status?: string; tableNumber?: number; q?: string }): Observable<InvoiceRecord[]> {
    const params: Record<string, string | number> = {};
    if (query?.status) params['status'] = query.status;
    if (query?.tableNumber !== undefined) params['tableNumber'] = query.tableNumber;
    if (query?.q && query.q.trim()) params['q'] = query.q.trim();

    return this.api.get<InvoiceRecord[]>(
      this.endpoint,
      Object.keys(params).length ? { params } : undefined
    );
  }

  getInvoiceById(id: string): Observable<InvoiceRecord> {
    return this.api.get<InvoiceRecord>(`${this.endpoint}/${id}`);
  }

  getInvoiceHtml(id: string): Observable<string> {
    return this.api.getText(`${this.endpoint}/${id}/html`);
  }

  downloadInvoice(id: string): Observable<Blob> {
    return this.api.getBlob(`${this.endpoint}/${id}/download`);
  }
}
