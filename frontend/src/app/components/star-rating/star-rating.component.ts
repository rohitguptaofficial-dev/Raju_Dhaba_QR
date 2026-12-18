import {
  AfterViewInit,
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output
} from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-star-rating',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './star-rating.component.html',
  styleUrl: './star-rating.component.scss'
})
export class StarRatingComponent implements AfterViewInit, OnDestroy {
  @Input() value = 0;
  @Input() interactive = false;
  @Input() disabled = false;
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() label = '';
  @Input() showValue = false;

  @Output() readonly valueChange = new EventEmitter<number>();

  readonly stars = [1, 2, 3, 4, 5];
  hovered = 0;
  lastClicked = 0;
  revealed = false;

  private revealTimer: ReturnType<typeof setTimeout> | null = null;
  private popTimer: ReturnType<typeof setTimeout> | null = null;

  ngAfterViewInit(): void {
    if (!this.interactive) {
      this.revealTimer = setTimeout(() => (this.revealed = true), 40);
    }
  }

  ngOnDestroy(): void {
    if (this.revealTimer) clearTimeout(this.revealTimer);
    if (this.popTimer) clearTimeout(this.popTimer);
  }

  get activeValue(): number {
    return this.hovered || Math.round(this.value || 0);
  }

  get fillPercent(): number {
    if (!this.revealed) return 0;
    const rating = Math.max(0, Math.min(5, Number(this.value) || 0));
    return (rating / 5) * 100;
  }

  get ariaLabel(): string {
    if (this.label) return this.label;
    const rating = this.interactive ? this.activeValue : Number(this.value) || 0;
    return `${rating} out of 5 stars`;
  }

  preview(star: number): void {
    if (this.disabled) return;
    this.hovered = star;
  }

  clearPreview(): void {
    if (this.disabled) return;
    this.hovered = 0;
  }

  select(star: number): void {
    if (this.disabled) return;
    this.lastClicked = star;
    if (this.popTimer) clearTimeout(this.popTimer);
    this.popTimer = setTimeout(() => (this.lastClicked = 0), 450);
    this.valueChange.emit(star);
  }
}
