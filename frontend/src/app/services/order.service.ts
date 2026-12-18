import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  CreateOrderPayload,
  CreateOrderResponse,
  Order,
  OrderStatus
} from '../models/order.model';

export interface OrderQuery {
  status?: OrderStatus;
  tableNumber?: number;
  q?: string;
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

    return this.api.get<Order[]>(this.endpoint, Object.keys(params).length ? { params } : undefined);
  }

  getOrderById(id: string): Observable<Order> {
    return this.api.get<Order>(`${this.endpoint}/${id}`);
  }

  updateOrderStatus(id: string, status: OrderStatus): Observable<Order> {
    return this.api.put<Order>(`${this.endpoint}/${id}/status`, { status });
  }
}
