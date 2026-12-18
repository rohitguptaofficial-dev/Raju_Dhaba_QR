import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { MenuItem, MenuItemPayload } from '../models/menu-item.model';

@Injectable({
  providedIn: 'root'
})
export class MenuService {
  private readonly api = inject(ApiService);
  private readonly endpoint = '/menu';

  getMenuItems(): Observable<MenuItem[]> {
    return this.api.get<MenuItem[]>(this.endpoint);
  }

  getMenuItemById(id: string): Observable<MenuItem> {
    return this.api.get<MenuItem>(`${this.endpoint}/${id}`);
  }

  addMenuItem(item: MenuItemPayload): Observable<MenuItem> {
    return this.api.post<MenuItem>(this.endpoint, item);
  }

  updateMenuItem(id: string, item: Partial<MenuItemPayload>): Observable<MenuItem> {
    return this.api.put<MenuItem>(`${this.endpoint}/${id}`, item);
  }

  deleteMenuItem(id: string): Observable<{ message: string; item: MenuItem }> {
    return this.api.delete<{ message: string; item: MenuItem }>(`${this.endpoint}/${id}`);
  }
}
