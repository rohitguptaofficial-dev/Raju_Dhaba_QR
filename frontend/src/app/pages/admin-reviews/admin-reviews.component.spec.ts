import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminReviewsComponent } from './admin-reviews.component';
import { Review } from '../../models/review.model';
import { environment } from '../../../environments/environment';

describe('AdminReviewsComponent', () => {
  let fixture: ComponentFixture<AdminReviewsComponent>;
  let component: AdminReviewsComponent;
  let httpMock: HttpTestingController;

  const makeReview = (id: string, name: string, rating: number, customer: string, comment: string): Review => ({
    _id: id,
    order: `order-${id}`,
    menuItem: { _id: `dish-${id}`, name },
    customerName: customer,
    rating,
    comment,
    createdAt: '2026-01-01T10:00:00.000Z'
  });

  const reviews = [
    makeReview('r1', 'Butter Chicken', 5, 'Asha', 'Loved it'),
    makeReview('r2', 'Paneer Tikka', 4, 'Ravi', 'Good portion'),
    makeReview('r3', 'Biryani', 5, 'Meera', 'Great aroma')
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, AdminReviewsComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminReviewsComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('filters reviews by search text and selected rating', () => {
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/reviews`).flush(reviews);
    fixture.detectChanges();

    expect(component.filtered.length).toBe(3);
    expect(component.averageRating).toBe(4.7);
    expect(component.fiveStarCount).toBe(2);

    component.search = 'biryani';
    fixture.detectChanges();
    expect(component.filtered.map((r) => r._id)).toEqual(['r3']);

    component.search = '';
    component.ratingFilter = 5;
    fixture.detectChanges();
    expect(component.filtered.map((r) => r._id)).toEqual(['r1', 'r3']);

    component.clearFilters();
    fixture.detectChanges();
    expect(component.filtered.length).toBe(3);
  });

  it('waits for confirmation before deleting a review', () => {
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/reviews`).flush([reviews[0]]);
    fixture.detectChanges();

    expect(component.pendingDelete).toBeNull();

    (fixture.nativeElement.querySelector('.delete-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.pendingDelete?._id).toBe('r1');
    expect(fixture.nativeElement.querySelector('.confirm-dialog')).toBeTruthy();
    httpMock.expectNone(`${environment.apiUrl}/reviews/r1`);

    (fixture.nativeElement.querySelector('.confirm-btn') as HTMLButtonElement).click();
    const request = httpMock.expectOne(`${environment.apiUrl}/reviews/r1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ message: 'Review deleted' });
    fixture.detectChanges();

    expect(component.reviews.length).toBe(0);
    expect(component.pendingDelete).toBeNull();
  });

  it('cancels the delete confirmation on escape', () => {
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/reviews`).flush([reviews[0]]);
    fixture.detectChanges();

    component.requestDelete(reviews[0]);
    fixture.detectChanges();
    expect(component.pendingDelete).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.pendingDelete).toBeNull();
    expect(fixture.nativeElement.querySelector('.confirm-dialog')).toBeNull();
  });
});
