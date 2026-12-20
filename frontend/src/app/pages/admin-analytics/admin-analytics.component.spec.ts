import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminAnalyticsComponent } from './admin-analytics.component';
import { AnalyticsService } from '../../services/analytics.service';
import { AnalyticsResponse } from '../../models/analytics.model';

describe('AdminAnalyticsComponent', () => {
  let fixture: ComponentFixture<AdminAnalyticsComponent>;
  let component: AdminAnalyticsComponent;
  let analyticsService: jasmine.SpyObj<AnalyticsService>;

  const response: AnalyticsResponse = {
    range: { preset: '7d', group: 'day', from: '2026-12-12', to: '2026-12-18' },
    summary: {
      totalSales: 1250,
      totalOrders: 5,
      averageOrderValue: 250,
      itemsSold: 9,
      cancelledOrders: 1
    },
    points: [
      { key: '2026-12-17', label: '17 Dec', sales: 500, orders: 2 },
      { key: '2026-12-18', label: '18 Dec', sales: 750, orders: 3 }
    ],
    topDishes: [
      {
        menuItem: '111111111111111111111111',
        name: 'Butter Chicken',
        category: 'Mains',
        image: null,
        price: 200,
        quantity: 5,
        revenue: 1000,
        orders: 4
      }
    ]
  };

  beforeEach(async () => {
    analyticsService = jasmine.createSpyObj<AnalyticsService>('AnalyticsService', [
      'getAnalytics',
      'getPopularDishes'
    ]);
    analyticsService.getAnalytics.and.returnValue(of(response));

    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, AdminAnalyticsComponent],
      providers: [
        provideRouter([]),
        { provide: AnalyticsService, useValue: analyticsService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAnalyticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders sales totals, chart points and top dishes', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Sales Analytics');
    expect(element.textContent).toContain('Rs. 1,250');
    expect(element.textContent).toContain('Butter Chicken');
    expect(element.querySelectorAll('.sales-dot').length).toBe(2);
    expect(element.querySelectorAll('.order-bar').length).toBe(2);
    expect(element.querySelectorAll('.dish-row').length).toBe(1);
    expect(component.loading).toBe(false);
  });

  it('reloads analytics when the range or grouping changes', () => {
    analyticsService.getAnalytics.calls.reset();
    component.selectPreset('30d');
    component.selectGroup('week');
    fixture.detectChanges();

    expect(analyticsService.getAnalytics).toHaveBeenCalledTimes(2);
    expect(analyticsService.getAnalytics.calls.mostRecent().args[0].preset).toBe('30d');
    expect(analyticsService.getAnalytics.calls.mostRecent().args[0].group).toBe('week');
  });

  it('rejects an invalid custom date range', () => {
    analyticsService.getAnalytics.calls.reset();
    component.preset = 'custom';
    component.from = '2026-12-20';
    component.to = '2026-12-01';
    component.load();

    expect(analyticsService.getAnalytics).not.toHaveBeenCalled();
    expect(component.error).toContain('valid start and end date');
  });

  it('builds chart coordinates and compact axis labels', () => {
    expect(component.chartPoints.length).toBe(2);
    expect(component.chartPoints[1].y).toBeLessThan(component.chartPoints[0].y);
    expect(component.compact(1500)).toBe('1.5k');
    expect(component.compact(2500000)).toBe('25L');
  });
});
