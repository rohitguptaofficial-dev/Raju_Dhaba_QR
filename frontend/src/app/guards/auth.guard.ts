import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminService } from '../services/admin.service';

export const authGuard: CanActivateFn = () => {
  const adminService = inject(AdminService);
  const router = inject(Router);
  const token = adminService.getToken();

  if (token && isJwtTokenValid(token)) {
    return true;
  }

  adminService.logout();
  return router.createUrlTree(['/admin/login']);
};

function isJwtTokenValid(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as { exp?: number };

    if (typeof payload.exp !== 'number') {
      return true;
    }

    return payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function decodeBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return atob(padded);
}
