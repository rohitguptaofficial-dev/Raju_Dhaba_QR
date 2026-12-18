export interface MenuItem {
  _id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  available: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type MenuItemPayload = Omit<MenuItem, '_id' | 'createdAt' | 'updatedAt'>;
