import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { FavoriteItem, FavoriteSummaryResponse } from '../models/favorite.model';

@Injectable({
  providedIn: 'root'
})
export class FavoriteService {
  private readonly api = inject(ApiService);

  getFavorites(phone: string): Observable<FavoriteItem[]> {
    return this.api.get<FavoriteItem[]>('/favorites', { params: { phone } });
  }

  addFavorite(phone: string, menuItem: string): Observable<FavoriteItem> {
    return this.api.post<FavoriteItem>('/favorites', { phone, menuItem });
  }

  removeFavorite(phone: string, menuItem: string): Observable<{ success: boolean; menuItem: string }> {
    return this.api.delete<{ success: boolean; menuItem: string }>(`/favorites/${menuItem}`, {
      params: { phone }
    });
  }

  getFavoriteSummary(): Observable<FavoriteSummaryResponse> {
    return this.api.get<FavoriteSummaryResponse>('/admin/favorites');
  }
}
