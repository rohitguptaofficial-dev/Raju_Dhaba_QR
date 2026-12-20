import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdminOrdersComponent } from './admin-orders.component';
import { OrderService } from '../../services/order.service';

describe('AdminOrdersComponent', () => {
  let component: AdminOrdersComponent;
  let fixture: ComponentFixture<AdminOrdersComponent>;
  let getOrders: jasmine.Spy;
  let getCategories: jasmine.Spy;

  beforeEach(async () => {
    getOrders = jasmine.createSpy('getOrders').and.returnValue(of([]));
    getCategories = jasmine.createSpy('getCategories').and.returnValue(of(['Mains']));
    await TestBed.configureTestingModule({
      imports: [AdminOrdersComponent],
      providers: [
        {
          provide: OrderService,
          useValue: {
            getOrders,
            getCategories,
            updateOrderStatus: () => of({})
          }
        }
      ]
    })
      .overrideComponent(AdminOrdersComponent, { set: { template: '', styles: [] } })
      .compileComponents();

    fixture = TestBed.createComponent(AdminOrdersComponent);
    component = fixture.componentInstance;
  });

  it('uses the new ordered status flow', () => {
    expect(component.nextStatus('Pending')).toBe('Preparing');
    expect(component.nextStatus('Accepted')).toBe('Preparing');
    expect(component.nextStatus('Preparing')).toBe('Ready');
    expect(component.nextStatus('Ready')).toBe('Completed');
    expect(component.nextStatus('Completed')).toBeNull();
  });

  it('styles the Ready status', () => {
    expect(component.statusClass('Ready')).toBe('status-ready');
  });

  it('sends name, phone, date and status filters to order history API', () => {
    component.searchCustomer = '9876543210';
    component.dateFrom = '2026-01-01';
    component.dateTo = '2026-01-31';
    component.statusFilter = 'Completed';
    component.loadOrders();

    expect(getOrders).toHaveBeenCalledWith({
      q: '9876543210',
      status: 'Completed',
      from: '2026-01-01',
      to: '2026-01-31'
    });
  });

  it('sends dish category and price filters to admin order search', () => {
    getOrders.calls.reset();
    component.searchCustomer = 'Butter';
    component.categoryFilter = 'Mains';
    component.priceMin = 100;
    component.priceMax = 250;
    component.loadOrders();

    expect(getOrders).toHaveBeenCalledWith({
      q: 'Butter',
      category: 'Mains',
      minPrice: 100,
      maxPrice: 250
    });
  });

  it('loads order categories from the API', () => {
    fixture.detectChanges();
    expect(getCategories).toHaveBeenCalled();
    expect(component.categories).toEqual(['Mains']);
  });

  it('rejects an inverted price range without querying orders', () => {
    getOrders.calls.reset();
    component.priceMin = 300;
    component.priceMax = 100;
    component.loadOrders();

    expect(getOrders).not.toHaveBeenCalled();
    expect(component.filterError).toContain('Minimum price');
  });
});
