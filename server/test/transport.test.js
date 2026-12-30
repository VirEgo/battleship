const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const WebSocket = require('ws');
const { createServer } = require('../index');
const allowedOrigin = 'https://virego.github.io';

async function running(t, options = {}) {
  const server = createServer({ port:0, host:'127.0.0.1', production:false, ...options });
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    for (const client of server.clients) client.terminate();
    server.close(resolve);
  }));
  const port = server.address().port;
  return { server, httpUrl:'http://127.0.0.1:'+port, wsUrl:'ws://127.0.0.1:'+port };
}

test('HTTP health and production WebSocket share the same port', async t => {
  const { httpUrl, wsUrl } = await running(t, { production:true, allowedOrigins:[allowedOrigin] });
  const result = await fetch(httpUrl + '/health');
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{ok:true});
  assert.equal((await fetch(httpUrl + '/')).status,404);
  const peer = new WebSocket(wsUrl,{origin:allowedOrigin});
  const [raw] = await once(peer,'message');
  assert.equal(JSON.parse(raw.toString()).type,'connected');
  peer.close();
  await once(peer,'close');
});

test('a configured production server only accepts its frontend origin', async t => {
  const { wsUrl } = await running(t,{production:true,allowedOrigins:allowedOrigin});
  for (const options of [{origin:'http://localhost:4200'},{origin:allowedOrigin.replace('https:','http:')},{}]) {
    const peer = new WebSocket(wsUrl,options);
    await assert.rejects(once(peer,'open'), /403/);
  }
  assert.throws(() => createServer({port:0,production:true,allowedOrigins:[]}), /ALLOWED_ORIGINS/);
});

test('loopback development browser and CLI clients still connect', async t => {
  const { wsUrl } = await running(t,{allowedOrigins:[]});
  for (const options of [{origin:'http://localhost:4200'},{}]) {
    const peer = new WebSocket(wsUrl, options);
    const [raw] = await once(peer,'message');
    assert.equal(JSON.parse(raw.toString()).type,'connected');
    peer.close();
    await once(peer,'close');
  }
});
