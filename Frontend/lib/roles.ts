export const homePathFor = (role?: string | null) => {
  const name = (role || '').toLowerCase();
  if (name.includes('admin')) return '/admin/dashboard';
  if (name.includes('staff')) return '/staff/dashboard';
  if (name.includes('guest') || name.includes('visitor')) return '/guest';
  return '/dashboard';
};
