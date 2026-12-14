export type Role = 'professor' | 'student';

export function dashboard(role: Role): string {
  return '/' + role + '/dashboard';
}

export function accessRedirect(role: Role | undefined, recovery: boolean, allowed?: readonly Role[]): string | null {
  if (recovery) return '/reset-password';
  if (!role) return '/login';
  return allowed && !allowed.includes(role) ? dashboard(role) : null;
}
