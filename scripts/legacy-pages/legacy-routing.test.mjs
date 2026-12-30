import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { verifiedOrigin, legacyDestination } from './legacy-routing.mjs';
import { buildPage, renderPage } from './build-legacy-pages.mjs';

const origin = 'https://familygames.example';
const old = 'https://virego.github.io';
const cases = [
  ['bingo', '/BingoGame/', '/bingo/'],
  ['bingo', '/BingoGame', '/bingo/'],
  ['bingo', '/BingoGame/#/room/abcde', '/bingo/room/ABCDE'],
  ['bingo', '/BingoGame/#/room/ABCDE/', '/bingo/room/ABCDE'],
  ['bingo', '/BingoGame/?session=PRIVATE#/room/ABCDE?resumeToken=PRIVATE', '/bingo/room/ABCDE'],
  ['bingo', '/BingoGame/room/abcde', '/bingo/room/ABCDE'],
  ['bingo', '/BingoGame/room/ABCDE?token=PRIVATE#/room/ABCDE', '/bingo/room/ABCDE'],
  ['bingo', '/BingoGame/room/ABCDE#/room/FGHIJ', '/bingo/'],
  ['bingo', '/BingoGame/#/room/ABCDEx', '/bingo/'],
  ['bingo', '/BingoGame/#/room/A%2FBCD', '/bingo/'],
  ['bingo', '/BingoGame/#/room/<x>', '/bingo/'],
  ['bingo', '/BingoGame/#/room/ABCDE/other', '/bingo/'],
  ['bingo', '/BingoGame/?redirect=https://evil.example/PRIVATE', '/bingo/'],
  ['bingo', '/not-BingoGame/#/room/ABCDE', '/bingo/'],
  ['battleship', '/battleship/', '/battleship/'],
  ['battleship', '/battleship', '/battleship/'],
  ['battleship', '/battleship/?room=abc123', '/battleship/?room=ABC123'],
  ['battleship', '/battleship/?room=%41BC123&resumeToken=PRIVATE#PRIVATE', '/battleship/?room=ABC123'],
  ['battleship', '/battleship/game/abc123', '/battleship/?room=ABC123'],
  ['battleship', '/battleship/game/abc123/?room=ABC123&session=PRIVATE', '/battleship/?room=ABC123'],
  ['battleship', '/battleship/game/ABC123?room=DEF456', '/battleship/'],
  ['battleship', '/battleship/game/ABC123?room=', '/battleship/'],
  ['battleship', '/battleship/?room=ABC123&room=ABC123', '/battleship/'],
  ['battleship', '/battleship/?room=ABC123%2F', '/battleship/'],
  ['battleship', '/battleship/?room=ABC1234', '/battleship/'],
  ['battleship', '/battleship/?room=ABC123%0A', '/battleship/'],
  ['battleship', '/battleship/game/ABC123/extra', '/battleship/'],
  ['battleship', '/battleship/other?room=ABC123', '/battleship/'],
  ['battleship', '/battleship/?url=https://evil.example/PRIVATE', '/battleship/'],
];

test('validate only exact canonical HTTPS origins', () => {
  assert.equal(verifiedOrigin(origin + '/'), origin);
  assert.equal(verifiedOrigin(origin), origin);
  for (const invalid of ['', 'http://familygames.example', origin+'/bingo/', origin+'?q=x', origin+'#x',
      'https://user:pass@familygames.example','https://familygames.example\\secret',
      'https://familygames.example:443/', 'javascript:alert(1)', 'https://familygames.example/<script>']) {
    assert.throws(() => verifiedOrigin(invalid), invalid);
  }
});

for (const [game, pathname, expected] of cases) {
  test(game + ' ' + pathname, () => {
    const result = legacyDestination(game, old + pathname, origin);
    assert.equal(result, origin + expected);
    assert(!result.includes('PRIVATE'));
    assert.equal(new URL(result).origin, origin);
  });
}

test('the generated inline script uses exactly the tested mapping', () => {
  for (const [game, pathname, expected] of cases) {
    const html = renderPage(game, origin);
    assert.match(html, /name="referrer" content="no-referrer"/);
    assert.match(html, /rel="noreferrer" referrerpolicy="no-referrer"/);
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
    let actual;
    const link = { href: '' };
    vm.runInNewContext(script, {
      URL,
      document: { getElementById: () => link },
      window: { location: { href: old + pathname, replace: value => { actual = value; } } },
    });
    assert.equal(actual, origin + expected);
    assert.equal(link.href, actual);
  }
});

test('both generated files are identical and missing/invalid origin fails safe', async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'familygames-test-artifact-'));
  for (const game of ['bingo', 'battleship']) {
    const output = path.join(temporary, game);
    await buildPage(game, output, origin);
    const index = await fs.readFile(path.join(output, 'index.html'), 'utf8');
    assert.equal(index, await fs.readFile(path.join(output, '404.html'), 'utf8'));
    assert(index.includes('href="' + origin + '/' + game + '/"'));
  }
  await assert.rejects(() => buildPage('bingo', path.join(temporary, 'bad'), undefined));
});
