import { OrderStatus } from './order.model';

export interface InvoiceItem {
  name: string;
  price: number;
  quantity: number;
}

export interface InvoiceRecord {
  _id: string;
  invoiceNumber: string;
  orderId: string;
  restaurantName: string;
  tableNumber: number;
  customerName: string;
  customerPhone: string;
  items: InvoiceItem[];
  totalAmount: number;
  status: OrderStatus;
  issuedAt: string;
}
