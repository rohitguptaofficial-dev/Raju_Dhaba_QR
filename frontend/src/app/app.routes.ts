import { Routes } from '@angular/router';
import { CustomerMenuComponent } from './pages/customer-menu/customer-menu.component';
import { CustomerCartComponent } from './pages/customer-cart/customer-cart.component';
import { CustomerOrderHistoryComponent } from './pages/customer-order-history/customer-order-history.component';
import { AdminLoginComponent } from './pages/admin-login/admin-login.component';
import { AdminDashboardComponent } from './pages/admin-dashboard/admin-dashboard.component';
import { AdminOrdersComponent } from './pages/admin-orders/admin-orders.component';
import { AdminMenuComponent } from './pages/admin-menu/admin-menu.component';
import { AdminTablesComponent } from './pages/admin-tables/admin-tables.component';
import { AdminReviewsComponent } from './pages/admin-reviews/admin-reviews.component';
import { AdminInvoicesComponent } from './pages/admin-invoices/admin-invoices.component';
import { AdminAnalyticsComponent } from './pages/admin-analytics/admin-analytics.component';
import { AdminFavoritesComponent } from './pages/admin-favorites/admin-favorites.component';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'menu', pathMatch: 'full' },
  { path: 'menu', component: CustomerMenuComponent },
  { path: 'cart', component: CustomerCartComponent },
  { path: 'order-history', component: CustomerOrderHistoryComponent },
  { path: 'admin/login', component: AdminLoginComponent },
  {
    path: 'admin',
    canActivateChild: [authGuard],
    children: [
      { path: 'dashboard', component: AdminDashboardComponent },
      { path: 'analytics', component: AdminAnalyticsComponent },
      { path: 'favorites', component: AdminFavoritesComponent },
      { path: 'orders', component: AdminOrdersComponent },
      { path: 'invoices', component: AdminInvoicesComponent },
      { path: 'menu', component: AdminMenuComponent },
      { path: 'tables', component: AdminTablesComponent },
      { path: 'reviews', component: AdminReviewsComponent },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' }
    ]
  },
  { path: '**', redirectTo: 'menu' }
];
