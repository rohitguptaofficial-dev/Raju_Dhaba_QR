import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  CreateOrderPayload,
  CreateOrderResponse,
  Order,
  OrderStatus,
  OrderStatusSnapshot,
  WhatsappConfirmationResponse
} from '../models/order.model';

export interface OrderQuery {
  status?: OrderStatus;
  tableNumber?: number;
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  from?: string;
  to?: string;
}

export interface CustomerOrderHistoryQuery {
  phone: string;
  tableNumber?: number;
  status?: OrderStatus;
}

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  private readonly api = inject(ApiService);
  private readonly endpoint = '/orders';

  createOrder(payload: CreateOrderPayload): Observable<CreateOrderResponse> {
    return this.api.post<CreateOrderResponse>(this.endpoint, payload);
  }

  getOrders(query?: OrderQuery): Observable<Order[]> {
    const params: Record<string, string | number> = {};
    if (query?.status) {
      params['status'] = query.status;
    }
    if (query?.tableNumber !== undefined) {
      params['tableNumber'] = query.tableNumber;
    }
    if (query?.q && query.q.trim()) {
      params['q'] = query.q.trim();
    }
    if (query?.category && query.category !== 'All') {
      params['category'] = query.category;
    }
    if (query?.minPrice !== undefined && query.minPrice !== null) {
      params['minPrice'] = query.minPrice;
    }
    if (query?.maxPrice !== undefined && query.maxPrice !== null) {
      params['maxPrice'] = query.maxPrice;
    }
    if (query?.from) {
      params['from'] = query.from;
    }
    if (query?.to) {
      params['to'] = query.to;
    }

    return this.api.get<Order[]>(this.endpoint, Object.keys(params).length ? { params } : undefined);
  }

  getCategories(): Observable<string[]> {
    return this.api.get<string[]>(`${this.endpoint}/categories`);
  }

  getOrderHistory(query: CustomerOrderHistoryQuery): Observable<Order[]> {
    const params: Record<string, string | number> = { phone: query.phone };
    if (query.tableNumber !== undefined && query.tableNumber !== null) {
      params['tableNumber'] = query.tableNumber;
    }
    if (query.status) {
      params['status'] = query.status;
    }

    return this.api.get<Order[]>(`${this.endpoint}/history`, { params });
  }

  getOrderById(id: string): Observable<Order> {
    return this.api.get<Order>(`${this.endpoint}/${id}`);
  }

  getOrderStatus(id: string): Observable<OrderStatusSnapshot> {
    return this.api.get<OrderStatusSnapshot>(`${this.endpoint}/${id}/status`);
  }

  markWhatsappSent(id: string, phone: string): Observable<WhatsappConfirmationResponse> {
    return this.api.post<WhatsappConfirmationResponse>(`${this.endpoint}/${id}/whatsapp-sent`, { phone });
  }

  confirmWhatsappOrder(id: string, phone: string): Observable<WhatsappConfirmationResponse> {
    return this.api.post<WhatsappConfirmationResponse>(`${this.endpoint}/${id}/whatsapp-confirm`, { phone });
  }

  updateOrderStatus(id: string, status: OrderStatus): Observable<Order> {
    return this.api.put<Order>(`${this.endpoint}/${id}/status`, { status });
  }
}
