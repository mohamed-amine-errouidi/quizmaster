import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { accessRedirect, type Role } from '../access';
import { AuthService } from '../services/auth.service';

function checkAccess(roles?: readonly Role[]): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.ready;
    const redirect = accessRedirect(auth.profile()?.role, auth.recovering(), roles);
    return redirect ? router.parseUrl(redirect) : true;
  };
}

export const authGuard = checkAccess();
export const roleGuard = (...roles: Role[]): CanActivateFn => checkAccess(roles);
