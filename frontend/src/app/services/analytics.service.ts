import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  AnalyticsQuery,
  AnalyticsResponse,
  PopularDishesResponse
} from '../models/analytics.model';

@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private readonly api = inject(ApiService);

  getAnalytics(query: AnalyticsQuery): Observable<AnalyticsResponse> {
    const params: Record<string, string> = {
      preset: query.preset,
      group: query.group
    };
    if (query.preset === 'custom') {
      if (query.from) params['from'] = query.from;
      if (query.to) params['to'] = query.to;
    }
    return this.api.get<AnalyticsResponse>('/admin/analytics', { params });
  }

  getPopularDishes(limit = 4): Observable<PopularDishesResponse> {
    return this.api.get<PopularDishesResponse>('/analytics/popular', {
      params: { limit }
    });
  }
}
