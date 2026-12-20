import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { MenuQuery, MenuService } from '../../services/menu.service';
import { MenuItem, MenuItemPayload } from '../../models/menu-item.model';

@Component({
  selector: 'app-admin-menu',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, AdminNavbarComponent],
  templateUrl: './admin-menu.component.html',
  styleUrl: './admin-menu.component.scss'
})
export class AdminMenuComponent implements OnInit, OnDestroy {
  private readonly menuService = inject(MenuService);
  private readonly fb = inject(FormBuilder);

  loading = true;
  saving = false;
  error = '';
  success = '';
  editingId: string | null = null;
  busyIds = new Set<string>();
  imageMode: 'url' | 'upload' = 'url';
  imagePreview = '';
  selectedFileName = '';
  items: MenuItem[] = [];
  filteredItems: MenuItem[] = [];
  categories: string[] = [];
  searchTerm = '';
  categoryFilter = 'All';
  priceMin: number | null = null;
  priceMax: number | null = null;
  readonly pricePresets: { label: string; min: number | null; max: number | null }[] = [
    { label: 'Any price', min: null, max: null },
    { label: 'Under Rs 100', min: 0, max: 100 },
    { label: 'Rs 100-200', min: 100, max: 200 },
    { label: 'Rs 200+', min: 200, max: null }
  ];
  viewMode: 'grid' | 'table' = 'grid';
  searching = false;
  filterError = '';

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequestId = 0;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    category: ['', [Validators.required, Validators.minLength(2)]],
    description: ['', [Validators.required, Validators.minLength(5)]],
    price: [0, [Validators.required, Validators.min(0)]],
    image: ['', [Validators.required]],
    available: [true]
  });

  ngOnInit(): void {
    this.loadCategories();
    this.loadItems();
  }

  get f() {
    return this.form.controls;
  }

  get availableCount(): number {
    return this.items.filter((item) => item.available).length;
  }

  get unavailableCount(): number {
    return this.items.length - this.availableCount;
  }

  loadCategories(): void {
    this.menuService.getCategories().subscribe({
      next: (categories) => {
        if (categories?.length) this.categories = categories;
      },
      error: () => undefined
    });
  }

  onFilterChange(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.runSearch(), 220);
  }

  selectPricePreset(preset: { min: number | null; max: number | null }): void {
    this.priceMin = preset.min;
    this.priceMax = preset.max;
    this.onFilterChange();
  }

  isPricePresetActive(preset: { min: number | null; max: number | null }): boolean {
    return this.priceMin === preset.min && this.priceMax === preset.max;
  }

  hasActiveFilters(): boolean {
    return (
      this.searchTerm.trim().length > 0 ||
      this.categoryFilter !== 'All' ||
      this.priceMin !== null ||
      this.priceMax !== null
    );
  }

  clearFilters(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTerm = '';
    this.categoryFilter = 'All';
    this.priceMin = null;
    this.priceMax = null;
    this.runSearch();
  }

  focusForm(): void {
    this.startAdd();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  loadItems(): void {
    this.loading = true;
    this.error = '';
    this.menuService.getMenuItems().subscribe({
      next: (items) => {
        this.items = items;
        if (!this.categories.length) {
          this.categories = Array.from(new Set(items.map((item) => item.category).filter(Boolean))).sort();
        }
        if (this.hasActiveFilters()) {
          this.loading = false;
          this.runSearch();
        } else {
          this.filteredItems = items;
          this.loading = false;
        }
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load menu items.';
        this.loading = false;
      }
    });
  }

  runSearch(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const query = this.buildQuery();
    if (!query) return;

    const requestId = ++this.searchRequestId;
    this.searching = true;
    this.filterError = '';
    this.menuService.getMenuItems(query).subscribe({
      next: (items) => {
        if (requestId !== this.searchRequestId) return;
        this.filteredItems = items;
        this.searching = false;
      },
      error: (err) => {
        if (requestId !== this.searchRequestId) return;
        this.filteredItems = [];
        this.filterError = err?.error?.message || 'Unable to search menu items.';
        this.searching = false;
      }
    });
  }

  private buildQuery(): MenuQuery | null {
    const minPrice = this.parsePrice(this.priceMin);
    const maxPrice = this.parsePrice(this.priceMax);
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      this.filterError = 'Minimum price cannot be greater than maximum price.';
      this.filteredItems = [];
      this.searching = false;
      return null;
    }

    return {
      q: this.searchTerm.trim(),
      category: this.categoryFilter,
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined
    };
  }

  private parsePrice(raw: number | string | null | undefined): number | null {
    if (raw === null || raw === undefined || raw === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  startAdd(): void {
    this.editingId = null;
    this.success = '';
    this.error = '';
    this.imageMode = 'url';
    this.selectedFileName = '';
    this.form.reset({
      name: '',
      category: '',
      description: '',
      price: 0,
      image: '',
      available: true
    });
    this.imagePreview = '';
  }

  startEdit(item: MenuItem): void {
    this.editingId = item._id;
    this.success = '';
    this.error = '';
    this.selectedFileName = '';
    this.form.reset({
      name: item.name,
      category: item.category,
      description: item.description,
      price: item.price,
      image: item.image,
      available: item.available
    });
    this.imagePreview = item.image || '';
    this.imageMode = (item.image || '').startsWith('data:image/') ? 'upload' : 'url';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  setImageMode(mode: 'url' | 'upload'): void {
    this.imageMode = mode;
    this.error = '';
    if (mode === 'url') {
      this.selectedFileName = '';
      this.imagePreview = (this.form.controls.image.value || '').trim();
    } else {
      const current = (this.form.controls.image.value || '').trim();
      this.imagePreview = current;
      if (!current.startsWith('data:image/')) {
        this.selectedFileName = '';
      }
    }
  }

  onImageUrlInput(): void {
    if (this.imageMode === 'url') {
      this.imagePreview = (this.form.controls.image.value || '').trim();
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.error = 'Please select a valid image file.';
      input.value = '';
      return;
    }
    const maxBytes = 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      this.error = 'Image file must be 2MB or smaller.';
      input.value = '';
      return;
    }

    this.error = '';
    this.selectedFileName = file.name;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        this.error = 'Unable to read selected image.';
        return;
      }
      this.form.controls.image.setValue(result);
      this.form.controls.image.markAsDirty();
      this.form.controls.image.markAsTouched();
      this.imagePreview = result;
    };
    reader.onerror = () => {
      this.error = 'Unable to read selected image.';
    };
    reader.readAsDataURL(file);
  }

  clearSelectedImage(): void {
    this.form.controls.image.setValue('');
    this.imagePreview = '';
    this.selectedFileName = '';
  }

  save(): void {
    this.success = '';
    this.error = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const payload = this.form.getRawValue() as MenuItemPayload;
    this.saving = true;

    const request = this.editingId
      ? this.menuService.updateMenuItem(this.editingId, payload)
      : this.menuService.addMenuItem(payload);

    request.subscribe({
      next: () => {
        this.success = this.editingId ? 'Menu item updated.' : 'Menu item added.';
        this.saving = false;
        this.startAdd();
        this.loadItems();
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.message || 'Unable to save menu item.';
      }
    });
  }

  deleteItem(item: MenuItem): void {
    if (!confirm(`Delete "${item.name}"?`)) {
      return;
    }
    this.error = '';
    this.success = '';
    this.busyIds.add(item._id);
    this.menuService.deleteMenuItem(item._id).subscribe({
      next: () => {
        if (this.editingId === item._id) {
          this.startAdd();
        }
        this.busyIds.delete(item._id);
        this.success = 'Menu item deleted.';
        this.loadItems();
      },
      error: (err) => {
        this.busyIds.delete(item._id);
        this.error = err?.error?.message || 'Unable to delete menu item.';
      }
    });
  }

  toggleAvailability(item: MenuItem): void {
    this.error = '';
    this.success = '';
    const nextValue = !item.available;
    this.busyIds.add(item._id);
    this.menuService.updateMenuItem(item._id, { available: nextValue }).subscribe({
      next: () => {
        this.busyIds.delete(item._id);
        this.loadItems();
      },
      error: (err) => {
        this.busyIds.delete(item._id);
        this.error = err?.error?.message || 'Unable to update availability.';
      }
    });
  }

  isBusy(id: string): boolean {
    return this.busyIds.has(id);
  }

  trackById(_: number, item: MenuItem): string {
    return item._id;
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }
}
