// Client-side helper for consistent author identity and ownership verification token
export function getAuthorCredentials(): { authorId: string; ownerSecret: string } {
  if (typeof window === 'undefined') {
    return { authorId: '', ownerSecret: '' };
  }

  let authorId = localStorage.getItem('vibe_author_id') || '';
  if (!authorId) {
    authorId = 'stu_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    localStorage.setItem('vibe_author_id', authorId);
  }

  let ownerSecret = localStorage.getItem('vibe_author_secret') || '';
  if (!ownerSecret) {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      ownerSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      ownerSecret = Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
    localStorage.setItem('vibe_author_secret', ownerSecret);
  }

  return { authorId, ownerSecret };
}
