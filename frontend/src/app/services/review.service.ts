import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { CreateReviewPayload, Review, ReviewSummaryMap } from '../models/review.model';

@Injectable({
  providedIn: 'root'
})
export class ReviewService {
  private readonly api = inject(ApiService);
  private readonly endpoint = '/reviews';

  createReview(payload: CreateReviewPayload): Observable<Review> {
    return this.api.post<Review>(this.endpoint, payload);
  }

  getReviews(params?: { menuItem?: string; orderId?: string }): Observable<Review[]> {
    const p: Record<string, string> = {};
    if (params?.menuItem) p['menuItem'] = params.menuItem;
    if (params?.orderId) p['orderId'] = params.orderId;
    return this.api.get<Review[]>(this.endpoint, Object.keys(p).length ? { params: p } : undefined);
  }

  getSummaries(menuItemIds?: string[]): Observable<ReviewSummaryMap> {
    const p: Record<string, string> = {};
    if (menuItemIds?.length) p['menuItemIds'] = menuItemIds.join(',');
    return this.api.get<ReviewSummaryMap>(`${this.endpoint}/summaries`, Object.keys(p).length ? { params: p } : undefined);
  }

  deleteReview(id: string): Observable<{ message: string }> {
    return this.api.delete<{ message: string }>(`${this.endpoint}/${id}`);
  }
}
