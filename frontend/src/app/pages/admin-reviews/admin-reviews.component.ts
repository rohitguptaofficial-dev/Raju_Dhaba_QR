import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { StarRatingComponent } from '../../components/star-rating/star-rating.component';
import { ReviewService } from '../../services/review.service';
import { Review } from '../../models/review.model';

@Component({
  selector: 'app-admin-reviews',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent, StarRatingComponent],
  templateUrl: './admin-reviews.component.html',
  styleUrl: './admin-reviews.component.scss'
})
export class AdminReviewsComponent implements OnInit {
  private readonly reviewService = inject(ReviewService);

  readonly ratingFilters = [1, 2, 3, 4, 5];

  reviews: Review[] = [];
  loading = true;
  error = '';
  search = '';
  ratingFilter = 0;
  deletingIds = new Set<string>();
  pendingDelete: Review | null = null;

  ngOnInit(): void {
    this.load();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cancelDelete();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.reviewService.getReviews().subscribe({
      next: (rows) => {
        this.reviews = rows || [];
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load reviews.';
        this.loading = false;
      }
    });
  }

  get filtered(): Review[] {
    const q = this.search.trim().toLowerCase();
    return this.reviews.filter((r) => {
      if (this.ratingFilter && Number(r.rating) !== this.ratingFilter) return false;
      if (!q) return true;

      const values = [this.itemName(r), r.customerName, r.comment, r.rating, r.order, r.createdAt];
      return values.some((value) => String(value || '').toLowerCase().includes(q));
    });
  }

  get hasFilters(): boolean {
    return !!this.search.trim() || this.ratingFilter !== 0;
  }

  get averageRating(): number {
    if (!this.reviews.length) return 0;
    const total = this.reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
    return Math.round((total / this.reviews.length) * 10) / 10;
  }

  get fiveStarCount(): number {
    return this.reviews.filter((r) => Number(r.rating) === 5).length;
  }

  get fiveStarPercent(): number {
    if (!this.reviews.length) return 0;
    return Math.round((this.fiveStarCount / this.reviews.length) * 100);
  }

  itemName(r: Review): string {
    if (r.menuItem && typeof r.menuItem === 'object') {
      return r.menuItem.name || 'Unnamed dish';
    }
    const id = String(r.menuItem || '');
    return id ? `Dish #${id.slice(-6).toUpperCase()}` : '-';
  }

  shortOrder(r: Review): string {
    return String(r.order || '').slice(-6).toUpperCase();
  }

  initial(name: string): string {
    return String(name || '?').trim().charAt(0).toUpperCase();
  }

  ratingCount(rating: number): number {
    return rating === 0 ? this.reviews.length : this.reviews.filter((r) => Number(r.rating) === rating).length;
  }

  ratingClass(rating: number): string {
    if (rating >= 4) return 'high';
    if (rating >= 3) return 'medium';
    return 'low';
  }

  clearFilters(): void {
    this.search = '';
    this.ratingFilter = 0;
  }

  requestDelete(r: Review): void {
    if (!r?._id || this.deletingIds.has(r._id)) return;
    this.pendingDelete = r;
  }

  cancelDelete(): void {
    this.pendingDelete = null;
  }

  confirmDelete(): void {
    const review = this.pendingDelete;
    if (!review?._id || this.deletingIds.has(review._id)) return;

    this.deletingIds.add(review._id);
    this.pendingDelete = null;
    this.reviewService.deleteReview(review._id).subscribe({
      next: () => {
        this.reviews = this.reviews.filter((r) => r._id !== review._id);
        this.deletingIds.delete(review._id);
      },
      error: (err) => {
        this.error = err?.error?.message || 'Failed to delete review.';
        this.deletingIds.delete(review._id);
      }
    });
  }

  isDeleting(id: string): boolean {
    return this.deletingIds.has(id);
  }

  trackById(_: number, r: Review): string {
    return r._id;
  }
}
