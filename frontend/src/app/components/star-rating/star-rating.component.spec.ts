import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { StarRatingComponent } from './star-rating.component';

describe('StarRatingComponent', () => {
  let fixture: ComponentFixture<StarRatingComponent>;
  let component: StarRatingComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [StarRatingComponent] }).compileComponents();
    fixture = TestBed.createComponent(StarRatingComponent);
    component = fixture.componentInstance;
  });

  it('fills a fractional average rating after reveal', fakeAsync(() => {
    component.value = 4.3;
    fixture.detectChanges();
    tick(50);
    fixture.detectChanges();

    const fill = fixture.nativeElement.querySelector('.star-layer.fill') as HTMLElement;
    expect(fill.style.width).toBe('86%');
  }));

  it('previews and emits a clicked star in interactive mode', fakeAsync(() => {
    component.interactive = true;
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('.star-button') as NodeListOf<HTMLButtonElement>;
    expect(buttons.length).toBe(5);

    let emitted = 0;
    component.valueChange.subscribe((value) => (emitted = value));

    buttons[3].dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(buttons[3].classList.contains('filled')).toBeTrue();

    buttons[4].click();
    fixture.detectChanges();
    expect(emitted).toBe(5);
    expect(buttons[4].classList.contains('popped')).toBeTrue();
    tick(500);
  }));
});
