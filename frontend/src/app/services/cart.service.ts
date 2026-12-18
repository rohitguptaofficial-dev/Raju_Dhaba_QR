import { Injectable } from '@angular/core';
import { MenuItem } from '../models/menu-item.model';

export interface CartItem {
  item: MenuItem;
  quantity: number;
}

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private items: CartItem[] = [];
  private tableNumber: number | null = null;

  getItems(): CartItem[] {
    return this.items;
  }

  getTableNumber(): number | null {
    return this.tableNumber;
  }

  setTableNumber(value: number | null): void {
    this.tableNumber = value;
  }

  addItem(item: MenuItem): void {
    const existing = this.items.find((entry) => entry.item._id === item._id);
    if (existing) {
      existing.quantity += 1;
      return;
    }
    this.items.push({ item, quantity: 1 });
  }

  increaseQuantity(itemId: string): void {
    const entry = this.items.find((line) => line.item._id === itemId);
    if (entry) {
      entry.quantity += 1;
    }
  }

  decreaseQuantity(itemId: string): void {
    const entry = this.items.find((line) => line.item._id === itemId);
    if (!entry) {
      return;
    }
    if (entry.quantity > 1) {
      entry.quantity -= 1;
      return;
    }
    this.removeItem(itemId);
  }

  removeItem(itemId: string): void {
    this.items = this.items.filter((line) => line.item._id !== itemId);
  }

  clear(): void {
    this.items = [];
  }

  totalCount(): number {
    return this.items.reduce((sum, entry) => sum + entry.quantity, 0);
  }

  totalAmount(): number {
    return this.items.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  }
}
