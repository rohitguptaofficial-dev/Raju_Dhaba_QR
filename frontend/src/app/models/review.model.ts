export interface Review {
  _id: string;
  order: string;
  menuItem: string | { _id: string; name?: string };
  customerName: string;
  rating: number;
  comment: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateReviewPayload {
  orderId: string;
  menuItem: string;
  rating: number;
  comment?: string;
}

export interface ReviewSummary {
  avgRating: number;
  count: number;
}

export type ReviewSummaryMap = Record<string, ReviewSummary>;
