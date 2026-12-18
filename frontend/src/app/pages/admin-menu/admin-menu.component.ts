import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { MenuService } from '../../services/menu.service';
import { MenuItem, MenuItemPayload } from '../../models/menu-item.model';

@Component({
  selector: 'app-admin-menu',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, AdminNavbarComponent],
  templateUrl: './admin-menu.component.html',
  styleUrl: './admin-menu.component.scss'
})
export class AdminMenuComponent implements OnInit {
  private readonly menuService = inject(MenuService);
  private readonly fb = inject(FormBuilder);

  items: MenuItem[] = [];
  loading = true;
  saving = false;
  error = '';
  success = '';
  editingId: string | null = null;
  busyIds = new Set<string>();
  imageMode: 'url' | 'upload' = 'url';
  imagePreview = '';
  selectedFileName = '';
  searchTerm = '';
  categoryFilter = 'All';
  viewMode: 'grid' | 'table' = 'grid';

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    category: ['', [Validators.required, Validators.minLength(2)]],
    description: ['', [Validators.required, Validators.minLength(5)]],
    price: [0, [Validators.required, Validators.min(0)]],
    image: ['', [Validators.required]],
    available: [true]
  });

  ngOnInit(): void {
    this.loadItems();
  }

  get f() {
    return this.form.controls;
  }

  get categories(): string[] {
    return Array.from(new Set(this.items.map((item) => item.category).filter(Boolean))).sort();
  }

  get filteredItems(): MenuItem[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.items.filter((item) => {
      const matchesCategory = this.categoryFilter === 'All' || item.category === this.categoryFilter;
      const haystack = `${item.name} ${item.category} ${item.description}`.toLowerCase();
      return matchesCategory && (!query || haystack.includes(query));
    });
  }

  get availableCount(): number {
    return this.items.filter((item) => item.available).length;
  }

  get unavailableCount(): number {
    return this.items.length - this.availableCount;
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.categoryFilter = 'All';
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
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load menu items.';
        this.loading = false;
      }
    });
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
      next: (saved) => {
        if (this.editingId) {
          this.items = this.items.map((item) => (item._id === saved._id ? saved : item));
          this.success = 'Menu item updated.';
        } else {
          this.items = [saved, ...this.items];
          this.success = 'Menu item added.';
        }
        this.saving = false;
        this.startAdd();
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
        this.items = this.items.filter((entry) => entry._id !== item._id);
        if (this.editingId === item._id) {
          this.startAdd();
        }
        this.busyIds.delete(item._id);
        this.success = 'Menu item deleted.';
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
      next: (updated) => {
        item.available = updated.available;
        this.busyIds.delete(item._id);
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
}
