import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrderDetailsDialogComponent } from './order-details-dialog.component';
import { Order } from '../../models/order.model';

describe('OrderDetailsDialogComponent', () => {
  let component: OrderDetailsDialogComponent;
  let fixture: ComponentFixture<OrderDetailsDialogComponent>;

  const order: Order = {
    _id: '507f1f77bcf86cd799439011',
    tableNumber: 4,
    customerName: 'Rahul Test',
    customerPhone: '9876543210',
    items: [{ menuItem: '507f1f77bcf86cd799439012', name: 'Dosa', price: 100, quantity: 1 }],
    totalAmount: 100,
    status: 'Preparing',
    whatsappStatus: 'Confirmed',
    whatsappConfirmedAt: '2026-12-19T10:01:00.000Z',
    isWhatsappConfirmed: true,
    statusHistory: [
      { status: 'Pending', changedAt: '2026-12-19T10:00:00.000Z' },
      { status: 'Preparing', changedAt: '2026-12-19T10:05:00.000Z' }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrderDetailsDialogComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(OrderDetailsDialogComponent);
    component = fixture.componentInstance;
    component.order = { ...order };
  });

  it('shows WhatsApp confirmation and the four-step live tracker', () => {
    expect(component.whatsappConfirmed).toBeTrue();
    expect(component.whatsappLabel).toBe('WhatsApp confirmed');
    expect(component.trackerStatus).toBe('Preparing');
    expect(component.trackerIndex).toBe(1);
    expect(component.trackerStepClass(0)).toBe('is-done');
    expect(component.trackerStepClass(1)).toBe('is-active');
    expect(component.statusTime('Preparing')).toBe('2026-12-19T10:05:00.000Z');
  });

  it('maps legacy Accepted orders to the preparing tracker step', () => {
    component.order = {
      ...order,
      status: 'Accepted',
      statusHistory: [{ status: 'Accepted', changedAt: '2026-12-19T10:03:00.000Z' }]
    };

    expect(component.trackerStatus).toBe('Preparing');
    expect(component.statusTime('Preparing')).toBe('2026-12-19T10:03:00.000Z');
  });
});
