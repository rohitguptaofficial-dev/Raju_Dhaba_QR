import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MenuQuery, MenuService } from '../../services/menu.service';
import { CartService } from '../../services/cart.service';
import { ReviewService } from '../../services/review.service';
import { AnalyticsService } from '../../services/analytics.service';
import { FavoriteService } from '../../services/favorite.service';
import { FavoriteItem } from '../../models/favorite.model';
import { PopularDish } from '../../models/analytics.model';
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
  private readonly analyticsService = inject(AnalyticsService);
  private readonly favoriteService = inject(FavoriteService);
  readonly cart = inject(CartService);

  menuItems: MenuItem[] = [];
  filteredItems: MenuItem[] = [];
  categories: string[] = [];
  selectedCategory = 'All';
  searchTerm = '';
  priceMin: number | null = null;
  priceMax: number | null = null;
  readonly pricePresets: { label: string; min: number | null; max: number | null }[] = [
    { label: 'Any price', min: null, max: null },
    { label: 'Under Rs 100', min: 0, max: 100 },
    { label: 'Rs 100-200', min: 100, max: 200 },
    { label: 'Rs 200+', min: 200, max: null }
  ];
  loading = true;
  searching = false;
  error = '';
  tableLabel = 'Table Not Selected';
  selectedTable: number | null = null;
  justAddedItemId: string | null = null;
  cartPulse = false;
  toastVisible = false;
  toastMessage = '';
  popularDishes: PopularDish[] = [];
  popularLoading = true;
  favoritePhone = '';
  favoriteError = '';
  favoriteItems: FavoriteItem[] = [];
  favoriteIds = new Set<string>();
  favoriteSaving: Record<string, boolean> = {};
  favoritePulseId: string | null = null;
  favoritesLoading = false;
  reviewSummaries: ReviewSummaryMap = {};
  reviewsByItem: Record<string, Review[]> = {};
  reviewsLoading: Record<string, boolean> = {};
  activeReviewItem: MenuItem | null = null;

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private addPulseTimer: ReturnType<typeof setTimeout> | null = null;
  private cartPulseTimer: ReturnType<typeof setTimeout> | null = null;
  private favoritePulseTimer: ReturnType<typeof setTimeout> | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequestId = 0;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      this.selectedTable = this.parseTableNumber(params.get('table'));
      this.tableLabel = this.selectedTable ? `Table ${this.selectedTable}` : 'Table Not Selected';
      this.cart.setTableNumber(this.selectedTable);
      const requestedPhone = params.get('phone') || this.readSavedFavoritePhone();
      if (requestedPhone) {
        this.favoritePhone = requestedPhone;
        if (this.isValidPhone(requestedPhone)) this.loadFavorites();
      }
    });

    this.menuService.getMenuItems({ availableOnly: true }).subscribe({
      next: (items) => {
        this.menuItems = items.filter((item) => item.available);
        this.filteredItems = this.menuItems;
        this.categories = ['All', ...Array.from(new Set(this.menuItems.map((item) => item.category)))];
        this.loading = false;
        this.loadCategories();
        this.loadReviewSummaries();
        this.loadPopularDishes();
      },
      error: () => {
        this.error = 'Unable to load menu right now. Please try again.';
        this.loading = false;
      }
    });
  }

  loadCategories(): void {
    this.menuService.getCategories().subscribe({
      next: (categories) => {
        if (categories?.length) {
          this.categories = ['All', ...categories];
        }
      },
      error: () => undefined
    });
  }

  selectCategory(category: string): void {
    this.selectedCategory = category;
    this.scheduleSearch();
  }

  selectPricePreset(preset: { min: number | null; max: number | null }): void {
    this.priceMin = preset.min;
    this.priceMax = preset.max;
    this.scheduleSearch();
  }

  isPricePresetActive(preset: { min: number | null; max: number | null }): boolean {
    return this.priceMin === preset.min && this.priceMax === preset.max;
  }

  onPriceChange(): void {
    this.scheduleSearch();
  }

  clearFilters(): void {
    this.selectedCategory = 'All';
    this.searchTerm = '';
    this.priceMin = null;
    this.priceMax = null;
    this.runSearch();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.runSearch();
  }

  onSearchChange(): void {
    this.scheduleSearch();
  }

  runSearch(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }

    const query = this.buildMenuQuery();
    if (!query) return;

    const requestId = ++this.searchRequestId;
    this.searching = true;
    this.error = '';
    this.menuService.getMenuItems(query).subscribe({
      next: (items) => {
        if (requestId !== this.searchRequestId) return;
        this.filteredItems = items.filter((item) => item.available);
        this.searching = false;
      },
      error: () => {
        if (requestId !== this.searchRequestId) return;
        this.filteredItems = [];
        this.error = 'Unable to search dishes right now. Please try again.';
        this.searching = false;
      }
    });
  }

  hasActiveFilters(): boolean {
    return (
      this.selectedCategory !== 'All' ||
      this.searchTerm.trim().length > 0 ||
      this.priceMin !== null ||
      this.priceMax !== null
    );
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

  onFavoritePhoneChange(): void {
    this.favoriteError = '';
    if (!this.favoritePhone.trim()) {
      this.favoriteItems = [];
      this.favoriteIds = new Set<string>();
      return;
    }
    if (!this.isValidPhone(this.favoritePhone)) return;
    this.saveFavoritePhone(this.favoritePhone);
    this.loadFavorites();
  }

  loadFavorites(): void {
    const phone = this.normalizePhone(this.favoritePhone);
    if (!this.isValidPhone(phone)) {
      this.favoriteError = 'Enter a valid 10-digit mobile number to see saved dishes.';
      return;
    }

    this.favoriteError = '';
    this.favoritesLoading = true;
    this.favoriteService.getFavorites(phone).subscribe({
      next: (items) => {
        this.favoriteItems = items || [];
        this.favoriteIds = new Set(this.favoriteItems.map((item) => item.menuItem));
        this.favoritesLoading = false;
      },
      error: () => {
        this.favoriteItems = [];
        this.favoriteIds = new Set<string>();
        this.favoriteError = 'Unable to load favorites right now. Please try again.';
        this.favoritesLoading = false;
      }
    });
  }

  toggleFavorite(menuItemId: string, name: string, event?: Event): void {
    if (!this.isValidPhone(this.favoritePhone)) {
      this.favoriteError = 'Enter a valid 10-digit mobile number to save favorites.';
      this.showToast('Enter your mobile number to save favorites');
      document.getElementById('favorite-phone')?.focus();
      return;
    }
    if (this.favoriteSaving[menuItemId]) return;

    const phone = this.normalizePhone(this.favoritePhone);
    const shouldAdd = !this.favoriteIds.has(menuItemId);
    this.favoriteSaving[menuItemId] = true;
    this.setFavoriteState(menuItemId, shouldAdd);
    this.pulseFavorite(menuItemId, event);

    const handleError = () => {
      this.setFavoriteState(menuItemId, !shouldAdd);
      if (shouldAdd) {
        this.favoriteItems = this.favoriteItems.filter((item) => item.menuItem !== menuItemId);
      }
      this.favoriteError = 'Unable to update favorites. Please try again.';
      this.showToast('Could not update favorites');
    };
    const handleComplete = () => {
      delete this.favoriteSaving[menuItemId];
    };

    if (shouldAdd) {
      this.favoriteService.addFavorite(phone, menuItemId).subscribe({
        next: (favorite) => {
          this.favoriteItems = [
            favorite,
            ...this.favoriteItems.filter((item) => item.menuItem !== menuItemId)
          ];
          this.showToast(`${name} added to favorites`);
        },
        error: handleError,
        complete: handleComplete
      });
      return;
    }

    this.favoriteService.removeFavorite(phone, menuItemId).subscribe({
      next: () => {
        this.favoriteItems = this.favoriteItems.filter((item) => item.menuItem !== menuItemId);
        this.showToast(`${name} removed from favorites`);
      },
      error: handleError,
      complete: handleComplete
    });
  }

  removeSavedFavorite(favorite: FavoriteItem): void {
    this.toggleFavorite(favorite.menuItem, favorite.name);
  }

  addFavoriteToCart(favorite: FavoriteItem, event?: Event): void {
    const item = this.menuItems.find((menuItem) => menuItem._id === favorite.menuItem);
    if (!item || !item.available) {
      this.showToast(`${favorite.name} is currently unavailable`);
      return;
    }
    this.addToCart(item, event);
  }

  isFavorite(menuItemId: string): boolean {
    return this.favoriteIds.has(menuItemId);
  }

  favoriteQueryParams(): { table?: number; phone?: string } {
    const params: { table?: number; phone?: string } = {};
    if (this.selectedTable) params.table = this.selectedTable;
    const phone = this.normalizePhone(this.favoritePhone);
    if (this.isValidPhone(phone)) params.phone = phone;
    return params;
  }

  trackByFavorite(_: number, favorite: FavoriteItem): string {
    return favorite._id || favorite.menuItem;
  }

  ngOnDestroy(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.addPulseTimer) clearTimeout(this.addPulseTimer);
    if (this.cartPulseTimer) clearTimeout(this.cartPulseTimer);
    if (this.favoritePulseTimer) clearTimeout(this.favoritePulseTimer);
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  private setFavoriteState(menuItemId: string, isFavorite: boolean): void {
    const next = new Set(this.favoriteIds);
    if (isFavorite) {
      next.add(menuItemId);
    } else {
      next.delete(menuItemId);
    }
    this.favoriteIds = next;
  }

  private pulseFavorite(menuItemId: string, event?: Event): void {
    const button = event?.currentTarget as HTMLElement | null;
    if (button) {
      button.classList.remove('favorite-burst');
      void button.offsetWidth;
      button.classList.add('favorite-burst');
    }

    this.favoritePulseId = menuItemId;
    if (this.favoritePulseTimer) clearTimeout(this.favoritePulseTimer);
    this.favoritePulseTimer = setTimeout(() => {
      this.favoritePulseId = null;
      button?.classList.remove('favorite-burst');
    }, 520);

    this.triggerHaptic();
  }

  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastVisible = true;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toastVisible = false), 1400);
  }

  private normalizePhone(raw: string | null | undefined): string {
    if (!raw) return '';
    const digits = String(raw).trim().replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
  }

  private isValidPhone(raw: string | null | undefined): boolean {
    return /^[6-9]\d{9}$/.test(this.normalizePhone(raw));
  }

  private readSavedFavoritePhone(): string {
    try {
      return localStorage.getItem('rdFavoritePhone') || '';
    } catch {
      return '';
    }
  }

  private saveFavoritePhone(raw: string): void {
    try {
      localStorage.setItem('rdFavoritePhone', this.normalizePhone(raw));
    } catch {
      return;
    }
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

  historyQueryParams(): { table?: number } {
    return this.selectedTable ? { table: this.selectedTable } : {};
  }

  trackById(_: number, item: MenuItem): string {
    return item._id;
  }

  loadPopularDishes(): void {
    this.popularLoading = true;
    this.analyticsService.getPopularDishes(4).subscribe({
      next: (response) => {
        const byId = new Map(this.menuItems.map((item) => [item._id, item]));
        this.popularDishes = (response.dishes || [])
          .filter((dish) => byId.has(dish.menuItem))
          .slice(0, 4)
          .map((dish) => {
            const item = byId.get(dish.menuItem);
            return {
              ...dish,
              image: item?.image || dish.image,
              price: item?.price ?? dish.price
            };
          });
        this.popularLoading = false;
      },
      error: () => {
        this.popularDishes = [];
        this.popularLoading = false;
      }
    });
  }

  popularMenuItem(dish: PopularDish): MenuItem | undefined {
    return this.menuItems.find((item) => item._id === dish.menuItem);
  }

  addPopularDish(dish: PopularDish, event?: Event): void {
    const item = this.popularMenuItem(dish);
    if (item) this.addToCart(item, event);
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

  private buildMenuQuery(): MenuQuery | null {
    const minPrice = this.parsePrice(this.priceMin);
    const maxPrice = this.parsePrice(this.priceMax);
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      this.error = 'Minimum price cannot be greater than maximum price.';
      this.filteredItems = [];
      this.searching = false;
      return null;
    }

    return {
      q: this.searchTerm.trim(),
      category: this.selectedCategory,
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      availableOnly: true
    };
  }

  private scheduleSearch(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.runSearch(), 220);
  }

  private parsePrice(raw: number | string | null | undefined): number | null {
    if (raw === null || raw === undefined || raw === '') return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return null;
    return value;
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
