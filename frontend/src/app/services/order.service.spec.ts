import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrderService } from './order.service';

describe('OrderService', () => {
  let service: OrderService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(OrderService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('updates an order status through the admin endpoint', () => {
    service.updateOrderStatus('507f1f77bcf86cd799439011', 'Ready').subscribe();

    const request = httpMock.expectOne((req) =>
      req.url.endsWith('/api/orders/507f1f77bcf86cd799439011/status') && req.method === 'PUT'
    );
    expect(request.request.body).toEqual({ status: 'Ready' });
    request.flush({ _id: '507f1f77bcf86cd799439011', status: 'Ready' });
  });

  it('fetches the public status snapshot for customer polling', () => {
    let receivedStatus = '';
    service.getOrderStatus('507f1f77bcf86cd799439011').subscribe((snapshot) => {
      receivedStatus = snapshot.status;
    });

    const request = httpMock.expectOne((req) =>
      req.url.endsWith('/api/orders/507f1f77bcf86cd799439011/status') && req.method === 'GET'
    );
    request.flush({
      _id: '507f1f77bcf86cd799439011',
      orderId: '507f1f77bcf86cd799439011',
      tableNumber: 4,
      status: 'Preparing',
      statusMessage: 'Your order is being prepared.',
      statusHistory: [{ status: 'Pending', changedAt: '2026-12-18T10:00:00.000Z' }],
      isLive: true
    });
    expect(receivedStatus).toBe('Preparing');
  });

  it('records the WhatsApp sent step through the public endpoint', () => {
    let confirmed = false;
    service.markWhatsappSent('507f1f77bcf86cd799439011', '9876543210').subscribe((response) => {
      confirmed = response.isWhatsappConfirmed;
    });

    const request = httpMock.expectOne((req) =>
      req.url.endsWith('/api/orders/507f1f77bcf86cd799439011/whatsapp-sent') && req.method === 'POST'
    );
    expect(request.request.body).toEqual({ phone: '9876543210' });
    request.flush({
      orderId: '507f1f77bcf86cd799439011',
      whatsappStatus: 'Sent',
      whatsappConfirmed: false,
      whatsappSentAt: '2026-12-19T10:00:00.000Z',
      whatsappConfirmedAt: null,
      isWhatsappConfirmed: false
    });
    expect(confirmed).toBeFalse();
  });

  it('confirms the WhatsApp step through the public endpoint', () => {
    let confirmed = false;
    service.confirmWhatsappOrder('507f1f77bcf86cd799439011', '9876543210').subscribe((response) => {
      confirmed = response.isWhatsappConfirmed;
    });

    const request = httpMock.expectOne((req) =>
      req.url.endsWith('/api/orders/507f1f77bcf86cd799439011/whatsapp-confirm') && req.method === 'POST'
    );
    expect(request.request.body).toEqual({ phone: '9876543210' });
    request.flush({
      orderId: '507f1f77bcf86cd799439011',
      whatsappStatus: 'Confirmed',
      whatsappConfirmed: true,
      whatsappSentAt: '2026-12-19T10:00:00.000Z',
      whatsappConfirmedAt: '2026-12-19T10:01:00.000Z',
      isWhatsappConfirmed: true
    });
    expect(confirmed).toBeTrue();
  });

  it('requests customer order history by phone and table', () => {
    let rows = 0;
    service.getOrderHistory({ phone: '9876543210', tableNumber: 7 }).subscribe((orders) => {
      rows = orders.length;
    });

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/orders/history'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('phone')).toBe('9876543210');
    expect(request.request.params.get('tableNumber')).toBe('7');
    request.flush([{ _id: 'order-1' }]);
    expect(rows).toBe(1);
  });

  it('passes date filters to admin order history', () => {
    service.getOrders({ from: '2026-01-01', to: '2026-01-31', status: 'Completed' }).subscribe();

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/orders'));
    expect(request.request.params.get('from')).toBe('2026-01-01');
    expect(request.request.params.get('to')).toBe('2026-01-31');
    expect(request.request.params.get('status')).toBe('Completed');
    request.flush([]);
  });

  it('passes smart search, category and price filters to admin orders', () => {
    service.getOrders({ q: 'butter', category: 'Mains', minPrice: 100, maxPrice: 250 }).subscribe();

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/orders'));
    expect(request.request.params.get('q')).toBe('butter');
    expect(request.request.params.get('category')).toBe('Mains');
    expect(request.request.params.get('minPrice')).toBe('100');
    expect(request.request.params.get('maxPrice')).toBe('250');
    request.flush([]);
  });

  it('fetches order categories from the admin API', () => {
    let categories: string[] = [];
    service.getCategories().subscribe((value) => (categories = value));

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/orders/categories'));
    expect(request.request.method).toBe('GET');
    request.flush(['Breads', 'Mains']);
    expect(categories).toEqual(['Breads', 'Mains']);
  });
});
