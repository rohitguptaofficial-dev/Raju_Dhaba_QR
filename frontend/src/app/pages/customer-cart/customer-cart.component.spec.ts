import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { CustomerCartComponent } from './customer-cart.component';
import { CartService } from '../../services/cart.service';
import { OrderService } from '../../services/order.service';
import { ReviewService } from '../../services/review.service';
import { Order, OrderStatusSnapshot } from '../../models/order.model';

describe('CustomerCartComponent', () => {
  let component: CustomerCartComponent;
  let fixture: ComponentFixture<CustomerCartComponent>;
  let getOrderStatus: jasmine.Spy;
  let markWhatsappSent: jasmine.Spy;
  let confirmWhatsappOrder: jasmine.Spy;
  let navigate: jasmine.Spy;

  const baseOrder: Order = {
    _id: '507f1f77bcf86cd799439011',
    tableNumber: 4,
    customerName: 'Rahul Test',
    customerPhone: '9876543210',
    items: [{ menuItem: '507f1f77bcf86cd799439012', name: 'Dosa', price: 100, quantity: 1 }],
    totalAmount: 100,
    status: 'Pending',
    statusHistory: [{ status: 'Pending', changedAt: '2026-12-18T10:00:00.000Z' }]
  };

  const preparingSnapshot: OrderStatusSnapshot = {
    _id: baseOrder._id,
    orderId: baseOrder._id,
    tableNumber: baseOrder.tableNumber,
    status: 'Preparing',
    statusMessage: 'Your order is being prepared.',
    statusHistory: [
      { status: 'Pending', changedAt: '2026-12-18T10:00:00.000Z' },
      { status: 'Preparing', changedAt: '2026-12-18T10:05:00.000Z' }
    ],
    isLive: true
  };

  const completedSnapshot: OrderStatusSnapshot = {
    _id: baseOrder._id,
    orderId: baseOrder._id,
    tableNumber: baseOrder.tableNumber,
    status: 'Completed',
    statusMessage: 'Order completed. Enjoy your meal!',
    statusHistory: [
      { status: 'Pending', changedAt: '2026-12-18T10:00:00.000Z' },
      { status: 'Completed', changedAt: '2026-12-18T10:12:00.000Z' }
    ],
    isLive: false
  };

  const sentResponse = {
    orderId: baseOrder._id,
    whatsappStatus: 'Sent' as const,
    whatsappConfirmed: false,
    whatsappSentAt: '2026-12-19T10:00:00.000Z',
    whatsappConfirmedAt: null,
    isWhatsappConfirmed: false
  };

  const confirmedResponse = {
    orderId: baseOrder._id,
    whatsappStatus: 'Confirmed' as const,
    whatsappConfirmed: true,
    whatsappSentAt: '2026-12-19T10:00:00.000Z',
    whatsappConfirmedAt: '2026-12-19T10:01:00.000Z',
    isWhatsappConfirmed: true
  };

  beforeEach(async () => {
    getOrderStatus = jasmine
      .createSpy('getOrderStatus')
      .and.returnValues(of(preparingSnapshot), of(completedSnapshot));
    markWhatsappSent = jasmine.createSpy('markWhatsappSent').and.returnValue(of(sentResponse));
    confirmWhatsappOrder = jasmine.createSpy('confirmWhatsappOrder').and.returnValue(of(confirmedResponse));
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);

    await TestBed.configureTestingModule({
      imports: [CustomerCartComponent],
      providers: [
        { provide: CartService, useValue: {} },
        {
          provide: OrderService,
          useValue: { getOrderStatus, markWhatsappSent, confirmWhatsappOrder }
        },
        { provide: ReviewService, useValue: {} },
        { provide: Router, useValue: { navigate } }
      ]
    })
      .overrideComponent(CustomerCartComponent, { set: { template: '', styles: [] } })
      .compileComponents();

    fixture = TestBed.createComponent(CustomerCartComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => component.ngOnDestroy());

  it('polls the public status endpoint until the order is terminal', fakeAsync(() => {
    component.placedOrder = { ...baseOrder };
    (component as unknown as { startStatusPolling: () => void }).startStatusPolling();

    tick(0);
    expect(getOrderStatus).toHaveBeenCalledTimes(1);
    expect(component.placedOrder?.status).toBe('Preparing');
    expect(component.trackerStepClass(1)).toBe('is-active');

    tick(5000);
    expect(getOrderStatus).toHaveBeenCalledTimes(2);
    expect(component.placedOrder?.status).toBe('Completed');
    expect(component.trackerLive).toBeFalse();

    tick(10000);
    expect(getOrderStatus).toHaveBeenCalledTimes(2);
  }));

  it('records the WhatsApp sent step without confirming the order', () => {
    component.placedOrder = { ...baseOrder };
    component.customerPhone = baseOrder.customerPhone;

    component.markWhatsappSent();

    expect(markWhatsappSent).toHaveBeenCalledWith(baseOrder._id, baseOrder.customerPhone);
    expect(component.whatsappStatus).toBe('Sent');
    expect(component.whatsappConfirmed).toBeFalse();
    expect(component.placedOrder?.whatsappConfirmedAt).toBeNull();
  });

  it('confirms the WhatsApp step, then redirects to order history', fakeAsync(() => {
    component.placedOrder = { ...baseOrder };
    component.customerPhone = baseOrder.customerPhone;
    component.whatsappUrl = 'https://wa.me/919999999999?text=order';
    getOrderStatus.and.returnValue(of(completedSnapshot));

    component.confirmWhatsappSent();

    expect(confirmWhatsappOrder).toHaveBeenCalledWith(baseOrder._id, baseOrder.customerPhone);
    expect(component.whatsappConfirmed).toBeTrue();
    expect(component.placedOrder?.whatsappConfirmed).toBeTrue();
    expect(component.orderMessage).toContain('Order Confirmed');

    tick(0);
    tick(1600);
    expect(navigate).toHaveBeenCalledWith(['/order-history'], {
      queryParams: { phone: baseOrder.customerPhone, table: baseOrder.tableNumber }
    });
  }));

  it('maps legacy Accepted orders to the preparing tracker step', () => {
    component.placedOrder = {
      ...baseOrder,
      status: 'Accepted',
      statusHistory: [
        { status: 'Pending', changedAt: '2026-12-18T10:00:00.000Z' },
        { status: 'Accepted', changedAt: '2026-12-18T10:03:00.000Z' }
      ]
    };

    expect(component.trackerStatus).toBe('Preparing');
    expect(component.statusTime('Preparing')).toBe('2026-12-18T10:03:00.000Z');
  });
});
