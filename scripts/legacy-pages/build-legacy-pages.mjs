import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { legacyDestination, verifiedOrigin } from './legacy-routing.mjs';

export function renderPage(game, rawOrigin) {
  const origin = verifiedOrigin(rawOrigin);
  const names = { bingo: 'Тихое бинго', battleship: 'Морской бой' };
  const title = Object.hasOwn(names, game) ? names[game] : null;
  if (!title) throw new Error('Expected bingo or battleship.');
  const fallback = new URL('/' + game + '/', origin).href;
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; connect-src 'none'">
  <title>${title} — FamilyGames</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;min-height:100dvh;padding:24px;
      display:grid;place-items:center;background:#f6f1e7;color:#294c4a;font:16px/1.5 system-ui,sans-serif}
    main{max-width:440px;padding:clamp(20px,5vw,36px);background:#fffdf6;
      border:1px solid #d2ddd3;border-radius:20px;box-shadow:0 10px 24px #294c4a14;text-align:center}
    h1{font-size:clamp(23px,6vw,32px);line-height:1.2;margin:0 0 16px}
    p{margin:0 0 16px}
    .sub{font-size:14px;color:#526b65}
    a{display:flex;align-items:center;justify-content:center;min-height:48px;
      padding:10px 16px;color:#fffdf6;background:#386c63;border-radius:12px;
      text-decoration:none;font-weight:650}
    a:focus-visible{outline:2px solid #294c4a;outline-offset:3px}
  </style>
</head>
<body>
  <main>
    <h1>${title} — новый адрес</h1>
    <p>Переходим к игре по новому адресу.</p>
    <p class="sub">Старые активные партии не переносятся между серверами. Если комната больше не существует, создайте новую.</p>
    <a id="open-game" href="${fallback}" rel="noreferrer" referrerpolicy="no-referrer">Открыть игру</a>
    <noscript><p class="sub">Автопереход выключен. Откройте игру по ссылке и при необходимости введите код комнаты вручную.</p></noscript>
  </main>
  <script>
    (() => {
      const map = ${legacyDestination.toString()};
      const next = map(${JSON.stringify(game)}, window.location.href, ${JSON.stringify(origin)});
      document.getElementById('open-game').href = next;
      // Replace the legacy page in history so Back does not create a redirect loop.
      window.location.replace(next);
    })();
  </script>
</body>
</html>
`;
}

export async function buildPage(game, outputDirectory, origin) {
  const html = renderPage(game, origin);
  await fs.mkdir(outputDirectory, { recursive: true });
  // GitHub Pages serves 404.html for a non-root legacy path. Use identical markup.
  await Promise.all(['index.html', '404.html'].map(name =>
    fs.writeFile(path.join(outputDirectory, name), html, 'utf8')));
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(thisFile)) {
  const [game, output] = process.argv.slice(2);
  if (!['bingo', 'battleship'].includes(game) || !output) {
    throw new Error('Usage: FAMILY_GAMES_ORIGIN=https://verified-new-host node build-legacy-pages.mjs <bingo|battleship> <output-directory>');
  }
  await buildPage(game, path.resolve(output), process.env.FAMILY_GAMES_ORIGIN);
  console.log('Legacy Pages artifact ready:', game);
}
