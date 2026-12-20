export type AnalyticsPreset = 'today' | '7d' | '30d' | '90d' | 'custom';
export type AnalyticsGroup = 'day' | 'week' | 'month';

export interface AnalyticsQuery {
  preset: AnalyticsPreset;
  group: AnalyticsGroup;
  from?: string;
  to?: string;
}

export interface AnalyticsSummary {
  totalSales: number;
  totalOrders: number;
  averageOrderValue: number;
  itemsSold: number;
  cancelledOrders: number;
}

export interface AnalyticsPoint {
  key: string;
  label: string;
  sales: number;
  orders: number;
}

export interface TopDish {
  menuItem: string;
  name: string;
  category: string | null;
  image: string | null;
  price: number | null;
  quantity: number;
  revenue: number;
  orders: number;
}

export interface AnalyticsResponse {
  range: {
    preset: AnalyticsPreset;
    group: AnalyticsGroup;
    from: string;
    to: string;
  };
  summary: AnalyticsSummary;
  points: AnalyticsPoint[];
  topDishes: TopDish[];
}

export interface PopularDish {
  menuItem: string;
  name: string;
  category: string | null;
  image: string | null;
  price: number | null;
  quantity: number;
  revenue: number;
  orders: number;
}

export interface PopularDishesResponse {
  range: {
    days: number;
    from: string;
    to: string;
  };
  dishes: PopularDish[];
}
