import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AnalyticsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('requests admin analytics with date and grouping filters', () => {
    let received = false;
    service.getAnalytics({ preset: 'custom', group: 'week', from: '2026-12-01', to: '2026-12-18' })
      .subscribe(() => (received = true));

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/admin/analytics'));
    expect(request.request.params.get('preset')).toBe('custom');
    expect(request.request.params.get('group')).toBe('week');
    expect(request.request.params.get('from')).toBe('2026-12-01');
    expect(request.request.params.get('to')).toBe('2026-12-18');

    request.flush({
      range: { preset: 'custom', group: 'week', from: '2026-12-01', to: '2026-12-18' },
      summary: { totalSales: 500, totalOrders: 2, averageOrderValue: 250, itemsSold: 4, cancelledOrders: 0 },
      points: [],
      topDishes: []
    });
    expect(received).toBe(true);
  });

  it('fetches public popular dishes from real orders', () => {
    service.getPopularDishes(4).subscribe();
    const request = httpMock.expectOne((req) => req.url.endsWith('/api/analytics/popular'));
    expect(request.request.params.get('limit')).toBe('4');
    request.flush({ range: { days: 30, from: '', to: '' }, dishes: [] });
  });
});
