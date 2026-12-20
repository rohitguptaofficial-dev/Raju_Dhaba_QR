export interface FavoriteItem {
  _id: string;
  menuItem: string;
  name: string;
  category: string;
  price: number;
  image: string | null;
  createdAt: string;
}

export interface FavoriteDishSummary {
  menuItem: string;
  name: string;
  category: string;
  price: number;
  image: string | null;
  favoriteCount: number;
  latestAt: string;
}

export interface FavoriteSummaryResponse {
  items: FavoriteDishSummary[];
  totalFavorites: number;
}
