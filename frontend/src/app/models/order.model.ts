import type { InvoiceRecord } from './invoice.model';

export type OrderStatus = 'Pending' | 'Accepted' | 'Preparing' | 'Completed' | 'Cancelled';

export interface OrderItem {
  menuItem: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  _id: string;
  invoiceNumber?: string;
  tableNumber: number;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateOrderItemPayload {
  menuItem: string;
  quantity: number;
}

export interface CreateOrderPayload {
  tableNumber: number;
  customerName: string;
  customerPhone: string;
  items: CreateOrderItemPayload[];
}

export interface CreateOrderResponse {
  order: Order;
  invoice?: InvoiceRecord | null;
  whatsappUrl: string;
  whatsappMessage: {
    tableNumber: number;
    customerName: string;
    customerPhone: string;
    items: OrderItem[];
    totalAmount: number;
  };
}
