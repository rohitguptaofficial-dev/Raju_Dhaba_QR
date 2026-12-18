export interface Admin {
  id: string;
  name: string;
  email: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponse {
  message: string;
  token: string;
  admin: Admin;
}

export interface DashboardData {
  totalTables: number;
  totalMenuItems: number;
  totalOrders: number;
  pendingOrders: number;
  todaySales: number;
}
