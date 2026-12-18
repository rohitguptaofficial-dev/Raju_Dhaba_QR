import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { DiningTable, TablePayload } from '../models/table.model';

@Injectable({
  providedIn: 'root'
})
export class TableService {
  private readonly api = inject(ApiService);
  private readonly endpoint = '/tables';

  getTables(): Observable<DiningTable[]> {
    return this.api.get<DiningTable[]>(this.endpoint);
  }

  addTable(payload: TablePayload): Observable<DiningTable> {
    return this.api.post<DiningTable>(this.endpoint, payload);
  }

  updateTable(id: string, payload: Partial<TablePayload>): Observable<DiningTable> {
    return this.api.put<DiningTable>(`${this.endpoint}/${id}`, payload);
  }

  deleteTable(id: string): Observable<{ message: string; table: DiningTable }> {
    return this.api.delete<{ message: string; table: DiningTable }>(`${this.endpoint}/${id}`);
  }
}
