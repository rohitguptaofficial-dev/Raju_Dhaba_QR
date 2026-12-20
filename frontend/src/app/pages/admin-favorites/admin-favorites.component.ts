import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { FavoriteService } from '../../services/favorite.service';
import { FavoriteDishSummary } from '../../models/favorite.model';

@Component({
  selector: 'app-admin-favorites',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent],
  templateUrl: './admin-favorites.component.html',
  styleUrl: './admin-favorites.component.scss'
})
export class AdminFavoritesComponent implements OnInit {
  private readonly favoriteService = inject(FavoriteService);

  items: FavoriteDishSummary[] = [];
  totalFavorites = 0;
  searchTerm = '';
  loading = true;
  error = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.favoriteService.getFavoriteSummary().subscribe({
      next: (response) => {
        this.items = response.items || [];
        this.totalFavorites = response.totalFavorites || 0;
        this.loading = false;
      },
      error: () => {
        this.items = [];
        this.totalFavorites = 0;
        this.error = 'Unable to load favorites right now. Please try again.';
        this.loading = false;
      }
    });
  }

  filteredItems(): FavoriteDishSummary[] {
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) return this.items;
    return this.items.filter((item) =>
      [item.name, item.category]
        .filter((value): value is string => typeof value === 'string')
        .some((value) => value.toLowerCase().includes(term))
    );
  }

  clearSearch(): void {
    this.searchTerm = '';
  }

  hasSearch(): boolean {
    return this.searchTerm.trim().length > 0;
  }

  maxCount(): number {
    return this.items.reduce((max, item) => Math.max(max, item.favoriteCount), 0);
  }

  barWidth(item: FavoriteDishSummary): number {
    const max = this.maxCount();
    return max > 0 ? Math.round((item.favoriteCount / max) * 100) : 0;
  }

  share(item: FavoriteDishSummary): number {
    if (!this.totalFavorites) return 0;
    return Math.round((item.favoriteCount / this.totalFavorites) * 100);
  }

  topDish(): FavoriteDishSummary | null {
    return this.items.length ? this.items[0] : null;
  }

  trackByMenuItem(_: number, item: FavoriteDishSummary): string {
    return item.menuItem;
  }
}
