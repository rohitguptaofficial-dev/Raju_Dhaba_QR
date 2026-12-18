import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ReviewDialogComponent } from './review-dialog.component';
import { Review } from '../../models/review.model';

describe('ReviewDialogComponent', () => {
  let fixture: ComponentFixture<ReviewDialogComponent>;
  let component: ReviewDialogComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ReviewDialogComponent] }).compileComponents();
    fixture = TestBed.createComponent(ReviewDialogComponent);
    component = fixture.componentInstance;
  });

  it('shows existing reviews in view mode', () => {
    const review: Review = {
      _id: 'r1',
      order: 'o1',
      menuItem: 'm1',
      customerName: 'Asha',
      rating: 5,
      comment: 'Tasty and fresh',
      createdAt: '2026-01-01'
    };
    component.mode = 'view';
    component.reviews = [review];
    component.averageRating = 5;
    component.reviewCount = 1;
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.review-entry').length).toBe(1);
    expect(element.querySelector('.entry-comment')?.textContent).toContain('Tasty and fresh');
    expect(element.querySelector('.score-value')?.textContent).toContain('5.0');
  });

  it('blocks submission until a rating is selected', () => {
    component.mode = 'create';
    fixture.detectChanges();
    const emissions: { rating: number; comment: string }[] = [];
    component.submit.subscribe((value) => emissions.push(value));

    (fixture.nativeElement.querySelector('.submit-review') as HTMLButtonElement).click();

    expect(component.formError).toContain('rating');
    expect(emissions.length).toBe(0);
  });

  it('emits the selected rating and trimmed comment', () => {
    component.mode = 'create';
    fixture.detectChanges();
    const emissions: { rating: number; comment: string }[] = [];
    component.submit.subscribe((value) => emissions.push(value));

    component.setRating(4);
    const textarea = fixture.nativeElement.querySelector('.comment-input') as HTMLTextAreaElement;
    textarea.value = '  Loved it  ';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.submit-review') as HTMLButtonElement).click();

    expect(emissions.length).toBe(1);
    expect(emissions[0]).toEqual({ rating: 4, comment: 'Loved it' });
  });

  it('emits closed after the escape transition', fakeAsync(() => {
    let closed = false;
    component.closed.subscribe(() => (closed = true));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    tick(170);

    expect(closed).toBeTrue();
  }));
});
