export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const existing = process.env.JWT_SECRET?.trim() || '';
    if (!existing || existing.length < 16 || existing.startsWith('replace-with-')) {
      const { randomBytes } = await import('crypto');
      process.env.JWT_SECRET = randomBytes(32).toString('hex');
    }
  }
}
