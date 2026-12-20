import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { MenuItem, MenuItemPayload } from '../models/menu-item.model';

export interface MenuQuery {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  availableOnly?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class MenuService {
  private readonly api = inject(ApiService);
  private readonly endpoint = '/menu';

  getMenuItems(query?: MenuQuery): Observable<MenuItem[]> {
    const params: Record<string, string | number | boolean> = {};
    if (query?.q && query.q.trim()) params['q'] = query.q.trim();
    if (query?.category && query.category !== 'All') params['category'] = query.category;
    if (query?.minPrice !== undefined && query.minPrice !== null) params['minPrice'] = query.minPrice;
    if (query?.maxPrice !== undefined && query.maxPrice !== null) params['maxPrice'] = query.maxPrice;
    if (query?.availableOnly) params['availableOnly'] = true;

    return this.api.get<MenuItem[]>(this.endpoint, Object.keys(params).length ? { params } : undefined);
  }

  getCategories(): Observable<string[]> {
    return this.api.get<string[]>(`${this.endpoint}/categories`);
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
