import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminInvoicesComponent } from './admin-invoices.component';
import { InvoiceRecord } from '../../models/invoice.model';
import { environment } from '../../../environments/environment';

describe('AdminInvoicesComponent', () => {
  let fixture: ComponentFixture<AdminInvoicesComponent>;
  let component: AdminInvoicesComponent;
  let httpMock: HttpTestingController;

  const invoices: InvoiceRecord[] = [
    {
      _id: 'inv-1',
      invoiceNumber: 'RD-20261018-NEW1',
      orderId: '111111111111111111111111',
      restaurantName: 'Raju Dhaba',
      tableNumber: 4,
      customerName: 'Rahul New',
      customerPhone: '9876543210',
      items: [{ name: 'Thali', price: 150, quantity: 2 }],
      totalAmount: 300,
      status: 'Pending',
      issuedAt: '2026-12-18T10:00:00.000Z'
    },
    {
      _id: '222222222222222222222222',
      invoiceNumber: 'RD-20250101-LEGACY',
      orderId: '222222222222222222222222',
      restaurantName: 'Raju Dhaba',
      tableNumber: 12,
      customerName: 'Legacy Customer',
      customerPhone: '9123456789',
      items: [{ name: 'Legacy Meal', price: 80, quantity: 2 }],
      totalAmount: 160,
      status: 'Completed',
      issuedAt: '2025-01-01T10:00:00.000Z'
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, AdminInvoicesComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminInvoicesComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('shows new and legacy invoice records with all bill fields', () => {
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/invoices`).flush(invoices);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const rows = element.querySelectorAll('.invoices-table tbody tr');

    expect(rows.length).toBe(2);
    expect(element.textContent).toContain('RD-20261018-NEW1');
    expect(element.textContent).toContain('11111111');
    expect(element.textContent).toContain('RD-20250101-LEGACY');
    expect(element.textContent).toContain('Legacy Customer');
    expect(element.textContent).toContain('+91 9123456789');
    expect(element.textContent).toContain('Legacy Meal');
    expect(element.textContent).toContain('Rs. 160');
    expect(element.textContent).toContain('Completed');
    expect(component.totalBilled).toBe(460);
    expect(element.querySelectorAll('.btn-action').length).toBe(6);
  });

  it('filters legacy and new records locally by table or order id', () => {
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/invoices`).flush(invoices);
    fixture.detectChanges();

    component.searchTable = '12';
    fixture.detectChanges();
    expect(component.filteredInvoices.map((invoice) => invoice._id)).toEqual([
      '222222222222222222222222'
    ]);

    component.searchTable = '11111111';
    fixture.detectChanges();
    expect(component.filteredInvoices.map((invoice) => invoice._id)).toEqual(['inv-1']);
  });

  it('reloads invoices when filters are cleared', () => {
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/invoices`).flush(invoices);

    component.search = 'Legacy';
    component.statusFilter = 'Completed';
    component.clearFilters();

    const request = httpMock.expectOne(`${environment.apiUrl}/invoices`);
    expect(request.request.params.keys().length).toBe(0);
    request.flush(invoices);
    fixture.detectChanges();

    expect(component.search).toBe('');
    expect(component.statusFilter).toBe('All');
  });
});
