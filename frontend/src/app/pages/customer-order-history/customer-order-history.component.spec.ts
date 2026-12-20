import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { CustomerOrderHistoryComponent } from './customer-order-history.component';
import { OrderService } from '../../services/order.service';
import { CartService } from '../../services/cart.service';
import { Order } from '../../models/order.model';

describe('CustomerOrderHistoryComponent', () => {
  let component: CustomerOrderHistoryComponent;
  let fixture: ComponentFixture<CustomerOrderHistoryComponent>;
  let getOrderHistory: jasmine.Spy;
  let getOrderStatus: jasmine.Spy;

  const order: Order = {
    _id: '507f1f77bcf86cd799439011',
    orderId: '507f1f77bcf86cd799439011',
    tableNumber: 4,
    customerName: 'Rahul Test',
    customerPhone: '9876543210',
    items: [{ menuItem: '507f1f77bcf86cd799439012', name: 'Dosa', price: 100, quantity: 2 }],
    totalAmount: 200,
    status: 'Completed',
    createdAt: '2026-12-18T10:00:00.000Z'
  } as Order;

  beforeEach(async () => {
    getOrderHistory = jasmine.createSpy('getOrderHistory').and.returnValue(of([order]));
    getOrderStatus = jasmine.createSpy('getOrderStatus').and.returnValue(of({
      orderId: order._id,
      tableNumber: order.tableNumber,
      status: 'Preparing',
      statusMessage: 'Your order is being prepared.',
      statusHistory: [{ status: 'Pending', changedAt: '2026-12-18T10:00:00.000Z' }],
      isWhatsappConfirmed: true,
      isLive: true
    }));

    await TestBed.configureTestingModule({
      imports: [CustomerOrderHistoryComponent],
      providers: [
        { provide: OrderService, useValue: { getOrderHistory, getOrderStatus } },
        { provide: CartService, useValue: { getTableNumber: () => 4 } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({ phone: '+91 98765 43210', table: '4' }))
          }
        }
      ]
    })
      .overrideComponent(CustomerOrderHistoryComponent, { set: { template: '', styles: [] } })
      .compileComponents();

    fixture = TestBed.createComponent(CustomerOrderHistoryComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => component.ngOnDestroy());

  it('loads saved orders from query parameters with a normalized phone number', () => {
    component.ngOnInit();

    expect(component.phone).toBe('9876543210');
    expect(component.tableNumber).toBe(4);
    expect(getOrderHistory).toHaveBeenCalledWith({ phone: '9876543210', tableNumber: 4 });
    expect(component.orders.length).toBe(1);
    expect(component.totalSpent).toBe(200);
  });

  it('rejects invalid mobile numbers without calling the API', () => {
    component.phone = '12345';
    component.loadHistory();

    expect(getOrderHistory).not.toHaveBeenCalled();
    expect(component.error).toContain('valid 10-digit mobile number');
  });

  it('polls live status for non-terminal orders', fakeAsync(() => {
    const liveOrder: Order = {
      ...order,
      status: 'Pending',
      whatsappStatus: 'Confirmed',
      isWhatsappConfirmed: true
    };
    getOrderHistory.and.returnValue(of([liveOrder]));
    getOrderStatus.and.returnValue(of({
      orderId: liveOrder._id,
      tableNumber: liveOrder.tableNumber,
      status: 'Completed',
      statusMessage: 'Order completed. Enjoy your meal!',
      statusHistory: [{ status: 'Completed', changedAt: '2026-12-19T10:10:00.000Z' }],
      whatsappStatus: 'Confirmed',
      isWhatsappConfirmed: true,
      isLive: false
    }));
    component.phone = '9876543210';

    component.loadHistory();
    tick(0);

    expect(getOrderStatus).toHaveBeenCalledWith(liveOrder._id);
    expect(component.orders[0].status).toBe('Completed');
    expect(component.orders[0].whatsappStatus).toBe('Confirmed');
  }));

  it('opens and closes order details', () => {
    component.openDetails(order);
    expect(component.selectedOrder).toBe(order);

    component.closeDetails();
    expect(component.selectedOrder).toBeNull();
  });
});
