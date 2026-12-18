export interface DiningTable {
  _id: string;
  tableNumber: number;
  qrCode: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TablePayload {
  tableNumber: number;
  isActive?: boolean;
}
