import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AdminService } from '../services/admin.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const adminService = inject(AdminService);
  const token = adminService.getToken();

  if (!token || req.headers.has('Authorization')) {
    return next(req);
  }

  const isApiRequest = req.url.startsWith('/api') || /^https?:\/\/[^/]+\/api(\/|$)/.test(req.url);
  if (!isApiRequest) {
    return next(req);
  }

  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
