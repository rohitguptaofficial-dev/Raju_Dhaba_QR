import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InvoiceService } from './invoice.service';

describe('InvoiceService', () => {
  let service: InvoiceService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(InvoiceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists invoices with filters', () => {
    let count = 0;
    service.getInvoices({ q: 'RD-1', status: 'Completed', tableNumber: 4 }).subscribe(() => count++);

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/invoices'));
    expect(request.request.params.get('q')).toBe('RD-1');
    expect(request.request.params.get('status')).toBe('Completed');
    expect(request.request.params.get('tableNumber')).toBe('4');
    request.flush([]);
    expect(count).toBe(1);
  });

  it('fetches printable html and download blob from the invoice endpoints', () => {
    service.getInvoiceHtml('order-1').subscribe();
    service.downloadInvoice('order-1').subscribe();

    const htmlRequest = httpMock.expectOne((req) => req.url.endsWith('/api/invoices/order-1/html'));
    const downloadRequest = httpMock.expectOne((req) => req.url.endsWith('/api/invoices/order-1/download'));

    expect(htmlRequest.request.responseType).toBe('text');
    expect(downloadRequest.request.responseType).toBe('blob');
    htmlRequest.flush('<html>Invoice</html>');
    downloadRequest.flush(new Blob(['invoice']));
  });
});
