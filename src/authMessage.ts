const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/email-already-in-use': 'That email already has an account.',
  'auth/weak-password': 'Use a longer password (at least 6 characters).',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
}
export const authMessage = (e: unknown) =>
  AUTH_ERRORS[(e as { code?: string }).code ?? ''] ?? (e as Error).message
