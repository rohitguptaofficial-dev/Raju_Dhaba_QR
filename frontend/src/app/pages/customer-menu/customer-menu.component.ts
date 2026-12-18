import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MenuService } from '../../services/menu.service';
import { CartService } from '../../services/cart.service';
import { ReviewService } from '../../services/review.service';
import { MenuItem } from '../../models/menu-item.model';
import { Review, ReviewSummaryMap } from '../../models/review.model';
import { StarRatingComponent } from '../../components/star-rating/star-rating.component';
import { ReviewDialogComponent } from '../../components/review-dialog/review-dialog.component';

@Component({
  selector: 'app-customer-menu',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, StarRatingComponent, ReviewDialogComponent],
  templateUrl: './customer-menu.component.html',
  styleUrl: './customer-menu.component.scss'
})
export class CustomerMenuComponent implements OnInit, OnDestroy {
  private readonly menuService = inject(MenuService);
  private readonly route = inject(ActivatedRoute);
  private readonly reviewService = inject(ReviewService);
  readonly cart = inject(CartService);

  menuItems: MenuItem[] = [];
  filteredItems: MenuItem[] = [];
  categories: string[] = [];
  selectedCategory = 'All';
  searchTerm = '';
  loading = true;
  error = '';
  tableLabel = 'Table Not Selected';
  selectedTable: number | null = null;
  justAddedItemId: string | null = null;
  cartPulse = false;
  toastVisible = false;
  toastMessage = '';
  reviewSummaries: ReviewSummaryMap = {};
  reviewsByItem: Record<string, Review[]> = {};
  reviewsLoading: Record<string, boolean> = {};
  activeReviewItem: MenuItem | null = null;

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private addPulseTimer: ReturnType<typeof setTimeout> | null = null;
  private cartPulseTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      this.selectedTable = this.parseTableNumber(params.get('table'));
      this.tableLabel = this.selectedTable ? `Table ${this.selectedTable}` : 'Table Not Selected';
      this.cart.setTableNumber(this.selectedTable);
    });

    this.menuService.getMenuItems().subscribe({
      next: (items) => {
        this.menuItems = items.filter((item) => item.available);
        this.categories = ['All', ...Array.from(new Set(this.menuItems.map((item) => item.category)))];
        this.applyFilter();
        this.loading = false;
        this.loadReviewSummaries();
      },
      error: () => {
        this.error = 'Unable to load menu right now. Please try again.';
        this.loading = false;
      }
    });
  }

  selectCategory(category: string): void {
    this.selectedCategory = category;
    this.applyFilter();
  }

  clearFilters(): void {
    this.selectedCategory = 'All';
    this.searchTerm = '';
    this.applyFilter();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.applyFilter();
  }

  onSearchChange(): void {
    this.applyFilter();
  }

  hasActiveFilters(): boolean {
    return this.selectedCategory !== 'All' || this.searchTerm.trim().length > 0;
  }

  categoryCount(category: string): number {
    return category === 'All'
      ? this.menuItems.length
      : this.menuItems.filter((item) => item.category === category).length;
  }

  addToCart(item: MenuItem, event?: Event): void {
    this.cart.addItem(item);
    this.triggerAddFeedback(item, event);
  }

  ngOnDestroy(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.addPulseTimer) clearTimeout(this.addPulseTimer);
    if (this.cartPulseTimer) clearTimeout(this.cartPulseTimer);
  }

  private triggerAddFeedback(item: MenuItem, event?: Event): void {
    const button = event?.currentTarget as HTMLElement | null;
    if (button) {
      button.classList.remove('just-added');
      // restart animation on rapid taps
      void button.offsetWidth;
      button.classList.add('just-added');
    }

    this.justAddedItemId = item._id;
    if (this.addPulseTimer) clearTimeout(this.addPulseTimer);
    this.addPulseTimer = setTimeout(() => {
      if (this.justAddedItemId === item._id) this.justAddedItemId = null;
      button?.classList.remove('just-added');
    }, 420);

    this.cartPulse = false;
    void setTimeout(() => (this.cartPulse = true), 0);
    if (this.cartPulseTimer) clearTimeout(this.cartPulseTimer);
    this.cartPulseTimer = setTimeout(() => (this.cartPulse = false), 420);

    this.toastMessage = `${item.name} added to cart`;
    this.toastVisible = true;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toastVisible = false), 1400);

    this.triggerHaptic();
  }

  private triggerHaptic(): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(18);
      }
    } catch {
      // ignore unsupported/blocked vibration
    }
  }

  cartCount(): number {
    return this.cart.totalCount();
  }

  cartTotal(): number {
    return this.cart.totalAmount();
  }

  cartQueryParams(): { table?: number } {
    return this.selectedTable ? { table: this.selectedTable } : {};
  }

  trackById(_: number, item: MenuItem): string {
    return item._id;
  }

  loadReviewSummaries(): void {
    const ids = this.menuItems.map((m) => m._id);
    if (!ids.length) return;
    this.reviewService.getSummaries(ids).subscribe({
      next: (s) => (this.reviewSummaries = s || {}),
      error: () => (this.reviewSummaries = {})
    });
  }

  summaryFor(itemId: string) {
    return this.reviewSummaries[itemId] || { avgRating: 0, count: 0 };
  }

  get activeReviews(): Review[] {
    const item = this.activeReviewItem;
    return item ? this.reviewsByItem[item._id] || [] : [];
  }

  openReviews(item: MenuItem): void {
    this.activeReviewItem = item;
    if (this.reviewsByItem[item._id]) return;

    this.reviewsLoading[item._id] = true;
    this.reviewService.getReviews({ menuItem: item._id }).subscribe({
      next: (rows) => {
        this.reviewsByItem[item._id] = rows || [];
        this.reviewsLoading[item._id] = false;
      },
      error: () => {
        this.reviewsByItem[item._id] = [];
        this.reviewsLoading[item._id] = false;
      }
    });
  }

  closeReviews(): void {
    this.activeReviewItem = null;
  }

  private applyFilter(): void {
    const term = this.searchTerm.trim().toLowerCase();
    this.filteredItems = this.menuItems.filter((item) => {
      const matchesCategory =
        this.selectedCategory === 'All' || item.category === this.selectedCategory;
      const matchesSearch =
        !term ||
        [item.name, item.category, item.description]
          .filter((value): value is string => typeof value === 'string')
          .some((value) => value.toLowerCase().includes(term));
      return matchesCategory && matchesSearch;
    });
  }

  private parseTableNumber(rawTable: string | null): number | null {
    if (!rawTable) {
      return null;
    }
    const value = Number(rawTable);
    if (!Number.isInteger(value) || value < 1) {
      return null;
    }
    return value;
  }
}
