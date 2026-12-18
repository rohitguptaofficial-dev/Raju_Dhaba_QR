import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StarRatingComponent } from '../star-rating/star-rating.component';
import { Review } from '../../models/review.model';

@Component({
  selector: 'app-review-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, StarRatingComponent],
  templateUrl: './review-dialog.component.html',
  styleUrl: './review-dialog.component.scss'
})
export class ReviewDialogComponent implements OnDestroy {
  @Input() mode: 'view' | 'create' = 'view';
  @Input() title = '';
  @Input() subtitle = '';
  @Input() reviews: Review[] = [];
  @Input() loading = false;
  @Input() error = '';
  @Input() submitting = false;
  @Input() done = false;
  @Input() averageRating = 0;
  @Input() reviewCount = 0;

  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly submit = new EventEmitter<{ rating: number; comment: string }>();

  readonly ratingLabels = ['', 'Not great', 'Could be better', 'Good', 'Very good', 'Loved it!'];
  rating = 0;
  comment = '';
  closing = false;
  formError = '';

  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  ngOnDestroy(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
  }

  get ratingLabel(): string {
    return this.ratingLabels[this.rating] || 'Tap a star to rate';
  }

  setRating(value: number): void {
    this.rating = value;
    this.formError = '';
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.closeTimer = setTimeout(() => this.closed.emit(), 170);
  }

  submitReview(): void {
    if (this.submitting || this.done) return;
    if (this.rating < 1 || this.rating > 5) {
      this.formError = 'Please choose a rating from 1 to 5 stars.';
      return;
    }
    this.formError = '';
    this.submit.emit({ rating: this.rating, comment: this.comment.trim().slice(0, 500) });
  }

  trackByReview(_: number, review: Review): string {
    return review._id;
  }

  initials(name: string): string {
    return String(name || '?').trim().charAt(0).toUpperCase();
  }
}
