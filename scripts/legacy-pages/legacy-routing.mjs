/** Pure URL mapping used by the static compatibility pages; no storage or network. */
export function verifiedOrigin(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('FAMILY_GAMES_ORIGIN is required.');
  const value = raw.trim();
  const url = new URL(value);
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash ||
      (value !== url.origin && value !== url.origin + '/')) {
    throw new Error('Expected canonical HTTPS origin without a path, credentials or parameters.');
  }
  return url.origin;
}

/** Returns a new URL made only from a fixed game route and a valid share code.
 * Legacy session/resume credentials and unrelated query/hash values are never copied. */
export function legacyDestination(game, current, origin) {
  // origin is a trusted build-time constant, separately validated by the builder.
  const source = new URL(current);
  const oldPath = source.pathname;
  if (game === 'bingo') {
    const target = new URL('/bingo/', origin);
    const root = /^\/BingoGame\/?$/i.test(oldPath);
    const pathCode = /^\/BingoGame\/room\/([a-z0-9]{5})\/?$/i.exec(oldPath)?.[1]?.toUpperCase();
    const hashCode = /^\/room\/([a-z0-9]{5})\/?$/i.exec(source.hash.slice(1).split('?', 1)[0])?.[1]?.toUpperCase();
    const code = root ? hashCode : pathCode && (!hashCode || pathCode === hashCode) ? pathCode : undefined;
    if (code) target.pathname = '/bingo/room/' + code;
    return target.href;
  }
  if (game === 'battleship') {
    const target = new URL('/battleship/', origin);
    const root = /^\/battleship\/?$/i.test(oldPath);
    const pathCode = /^\/battleship\/game\/([a-z0-9]{6})\/?$/i.exec(oldPath)?.[1]?.toUpperCase();
    const values = source.searchParams.getAll('room');
    const queryCode = values.length === 1 && /^[a-z0-9]{6}$/i.test(values[0]) ? values[0].toUpperCase() : undefined;
    if ((!root && !pathCode) || (values.length > 0 && !queryCode) ||
        (pathCode && queryCode && pathCode !== queryCode)) return target.href;
    const code = queryCode || pathCode;
    if (code) target.searchParams.set('room', code);
    return target.href;
  }
  throw new Error('Unknown legacy game.');
}
