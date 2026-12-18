import { Injectable, inject } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { ApiService } from './api.service';
import { Admin, DashboardData, LoginPayload, LoginResponse } from '../models/admin.model';

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  private readonly api = inject(ApiService);
  private readonly tokenKey = 'raju_dhaba_admin_token';
  private readonly adminKey = 'raju_dhaba_admin';

  login(credentials: LoginPayload): Observable<LoginResponse> {
    return this.api.post<LoginResponse>('/admin/login', credentials).pipe(
      tap((response) => {
        this.storeToken(response.token);
        this.storeAdmin(response.admin);
      })
    );
  }

  storeToken(token: string): void {
    localStorage.setItem(this.tokenKey, token);
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  getAdmin(): Admin | null {
    const raw = localStorage.getItem(this.adminKey);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as Admin;
    } catch {
      return null;
    }
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }

  getDashboardData(): Observable<DashboardData> {
    return this.api.get<DashboardData>('/admin/dashboard', {
      headers: this.authHeaders()
    });
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.adminKey);
  }

  private storeAdmin(admin: Admin): void {
    localStorage.setItem(this.adminKey, JSON.stringify(admin));
  }

  private authHeaders(): HttpHeaders {
    const token = this.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token ?? ''}`
    });
  }
}
