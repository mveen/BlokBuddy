// Sign-in name helpers (pure, no Firebase).

// "anna" -> "anna@<loginDomain>", so the girls can sign in with just their name.
export function loginEmail(name, loginDomain) {
  const n = String(name ?? '').trim().toLowerCase();
  if (!n) return '';
  if (n.includes('@')) return n;
  return `${n}@${loginDomain}`;
}

export function displayName(user) {
  if (!user) return '';
  if (user.displayName) return user.displayName;
  const local = String(user.email ?? '').split('@')[0];
  return local ? local[0].toUpperCase() + local.slice(1) : 'Ik';
}
