import type { InvoiceRecord } from './invoice.model';

export type OrderStatus = 'Pending' | 'Accepted' | 'Preparing' | 'Ready' | 'Completed' | 'Cancelled';

export type WhatsappStatus = 'Pending' | 'Sent' | 'Confirmed';

export interface WhatsappConfirmationResponse {
  orderId: string;
  whatsappStatus: WhatsappStatus;
  whatsappConfirmed: boolean;
  whatsappSentAt: string | null;
  whatsappConfirmedAt: string | null;
  isWhatsappConfirmed: boolean;
}

export interface OrderStatusChange {
  status: OrderStatus;
  changedAt: string;
}

export interface OrderStatusSnapshot {
  _id: string;
  orderId: string;
  invoiceNumber?: string;
  tableNumber: number;
  status: OrderStatus;
  statusMessage: string;
  statusChangedAt?: string;
  statusHistory: OrderStatusChange[];
  createdAt?: string;
  updatedAt?: string;
  whatsappStatus?: WhatsappStatus;
  whatsappConfirmed?: boolean;
  whatsappSentAt?: string | null;
  whatsappConfirmedAt?: string | null;
  isWhatsappConfirmed?: boolean;
  isLive: boolean;
}

export interface OrderItem {
  menuItem: string;
  name: string;
  category?: string;
  price: number;
  quantity: number;
  lineTotal?: number;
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
  statusChangedAt?: string;
  statusHistory?: OrderStatusChange[];
  whatsappStatus?: WhatsappStatus;
  whatsappConfirmed?: boolean;
  whatsappSentAt?: string | null;
  whatsappConfirmedAt?: string | null;
  isWhatsappConfirmed?: boolean;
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
