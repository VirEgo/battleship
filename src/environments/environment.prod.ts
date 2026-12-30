// GitHub Pages supplies this public URL via Angular CLI --define. With no
// deployment configuration, multiplayer is disabled gracefully; solo still works.
declare const BATTLESHIP_WS_URL: string;

function configuredEndpoint(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'wss:' && url.hostname && !url.username && !url.password && !url.search && !url.hash
      ? url.href : '';
  } catch {
    return '';
  }
}

export const environment = {
  production: true,
  wsUrl: configuredEndpoint(typeof BATTLESHIP_WS_URL === 'string' ? BATTLESHIP_WS_URL : ''),
};
