const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const WebSocket = require('ws');
const { createServer } = require('../index');
const { fleet } = require('../test-support/fleet');

async function game(t, reconnectMs = 60_000, options = {}) {
  const server = createServer({ port:0, host:'127.0.0.1', reconnectMs, production:false, ...options });
  await once(server,'listening');
  t.after(() => new Promise(resolve => {
    for (const client of server.clients) client.terminate();
    server.close(resolve);
  }));
  function peer() {
    const socket = new WebSocket('ws://127.0.0.1:' + server.address().port);
    const inbox = [];
    const waiters = new Map();
    socket.on('message', raw => {
      const msg = JSON.parse(raw);
      const waiter = waiters.get(msg.type);
      if (waiter) { waiters.delete(msg.type); waiter(msg); } else inbox.push(msg);
    });
    function wait(type) {
      const i = inbox.findIndex(msg => msg.type === type);
      if (i !== -1) return Promise.resolve(inbox.splice(i,1)[0]);
      return new Promise((resolve,reject) => {
        const timer = setTimeout(() => { waiters.delete(type); reject(Error('Missing event: '+type)); }, 3000);
        waiters.set(type, msg => { clearTimeout(timer); resolve(msg); });
      });
    }
    const closed = once(socket, 'close').then(([code]) => code);
    return { wait, closed, send:(type,data = {}) => socket.send(JSON.stringify({type,...data})), close:() => socket.close() };
  }
  const host = peer(), guest = peer();
  const [hostSession, guestSession] = await Promise.all([host.wait('connected'),guest.wait('connected')]);
  host.send('create_room');
  const {code} = await host.wait('room_created');
  guest.send('join_room',{code});
  await Promise.all([guest.wait('room_joined'),host.wait('opponent_joined')]);
  return { host, guest, hostSession, guestSession, code, peer };
}

test('two actual clients retain their chosen fleets, hit keeps turn, win notifies both', async t => {
  const {host,guest,hostSession,code,peer} = await game(t);
  const chosen = fleet();
  host.send('place_ships',{ships:[...chosen].reverse()}); guest.send('place_ships',{ships:[...chosen].reverse()});
  const confirmation = await guest.wait('ships_placed');
  assert.deepEqual(confirmation.ships.map(s=>s.positions),chosen.map(s=>s.positions));
  assert.equal((await host.wait('game_start')).currentTurn,hostSession.playerId);
  for (const [i,pos] of chosen.flatMap(s=>s.positions).entries()) {
    host.send('shoot',pos);
    const [a,b] = await Promise.all([host.wait('shot_result'),guest.wait('shot_result')]);
    assert.deepEqual(a,b); assert.equal(a.result.hit,true);
    if(i < 19) assert.equal((await host.wait('turn_change')).currentTurn,hostSession.playerId);
  }
  assert.equal((await host.wait('game_over')).winner,'host');
  assert.equal((await guest.wait('game_over')).winner,'host');
  host.close();
  await guest.wait('opponent_disconnected');
  const back = peer(); await back.wait('connected');
  back.send('reconnect',{code,oldPlayerId:hostSession.playerId,resumeToken:hostSession.resumeToken});
  const snapshot = await back.wait('reconnected');
  assert.equal(snapshot.phase,'finished'); assert.equal(snapshot.winner,'host');
  assert.equal(snapshot.guestHealth,0); assert.equal(snapshot.myShotCount,20);
});

test('refresh restores the same seat, turn, shots and private fleet; explicit leave closes immediately', async t => {
  const {host,guest,hostSession,guestSession,code,peer} = await game(t);
  host.send('place_ships',{ships:fleet()}); guest.send('place_ships',{ships:fleet()});
  await host.wait('game_start');
  host.send('shoot',{row:9,col:9});
  assert.equal((await guest.wait('turn_change')).currentTurn,guestSession.playerId);
  guest.send('shoot',{row:9,col:9});
  await host.wait('shot_result'); await guest.wait('turn_change');
  host.close(); await guest.wait('opponent_disconnected');
  const back = peer(); await back.wait('connected');
  back.send('reconnect',{code,oldPlayerId:hostSession.playerId,resumeToken:hostSession.resumeToken});
  const snap = await back.wait('reconnected');
  assert.equal(snap.playerId,hostSession.playerId); assert.equal(snap.currentTurn,snap.playerId);
  assert.equal(snap.myBoard[9][9].state,'miss'); assert.equal(snap.myShips.length,10);
  assert.equal(snap.enemyBoard[9][9].state,'miss'); assert.equal(snap.enemyBoard[0][0].state,'empty');
  assert.equal(snap.myShotCount,1); assert.equal(snap.enemyShotCount,1); assert.equal(snap.opponentConnected,true);
  await guest.wait('opponent_reconnected');
  back.send('shoot',{row:4,col:9}); assert.equal((await back.wait('shot_result')).result.sunk,true);
  back.send('leave_room'); await guest.wait('opponent_left');
  guest.send('create_room'); assert.ok((await guest.wait('room_created')).code);
});

test('disconnect grace period ends before a seat can be resumed again', async t => {
  const {host,guest,guestSession,code,peer} = await game(t,40);
  guest.close(); await host.wait('opponent_disconnected'); await host.wait('opponent_left');
  const back = peer(); await back.wait('connected');
  back.send('reconnect',{code,oldPlayerId:guestSession.playerId,resumeToken:guestSession.resumeToken});
  assert.equal((await back.wait('error')).code,'resume_rejected');
});

test('legacy automatic placement remains playable',async t => {
  const {host,guest} = await game(t);
  host.send('place_ships'); guest.send('place_ships');
  assert.equal((await host.wait('ships_placed')).ships.length,10);
  await guest.wait('game_start');
});


test('a later connection restoring the same seat replaces the earlier tab without closing the room', async t => {
  const {host,guest,hostSession,code,peer} = await game(t);
  const oldClosed = host.closed;
  const newTab = peer(); await newTab.wait('connected');
  newTab.send('reconnect',{code,oldPlayerId:hostSession.playerId,resumeToken:hostSession.resumeToken});
  assert.equal((await newTab.wait('reconnected')).playerId, hostSession.playerId);
  assert.equal(await oldClosed,4001);
  await guest.wait('opponent_reconnected');
  newTab.send('place_ships'); guest.send('place_ships');
  assert.equal((await guest.wait('game_start')).currentTurn,hostSession.playerId);
});


test('full room capacity is reported and becomes available after leaving a room', async t => {
  const {host,guest,peer} = await game(t,60_000,{maxRooms:1});
  const visitor = peer(); await visitor.wait('connected');
  visitor.send('create_room'); assert.equal((await visitor.wait('error')).code,'server_busy');
  host.send('leave_room'); await guest.wait('opponent_left');
  visitor.send('create_room'); assert.ok((await visitor.wait('room_created')).code);
});

test('lobby request limit does not block the current game or restoring its session', async t => {
  const {host,guest,hostSession,code,peer} = await game(t,60_000,{maxLobbyRequests:2,maxLobbyRequestsPerSocket:1});
  const visitor = peer(); await visitor.wait('connected');
  visitor.send('create_room'); assert.equal((await visitor.wait('error')).code,'rate_limited');
  host.send('place_ships'); guest.send('place_ships');
  assert.equal((await guest.wait('game_start')).currentTurn,hostSession.playerId);
  host.close(); await guest.wait('opponent_disconnected');
  visitor.send('reconnect',{code,oldPlayerId:hostSession.playerId,resumeToken:hostSession.resumeToken});
  assert.equal((await visitor.wait('reconnected')).phase,'playing');
  visitor.send('shoot',{row:0,col:0});
  assert.equal((await visitor.wait('shot_result')).shotBy,hostSession.playerId);
});

test('per-socket lobby allowance is separate from the shared allowance', async t => {
  const {host,guest,peer} = await game(t,60_000,{maxLobbyRequestsPerSocket:1});
  host.send('leave_room'); await guest.wait('opponent_left');
  host.send('create_room'); assert.equal((await host.wait('error')).code,'rate_limited');
  const visitor = peer(); await visitor.wait('connected');
  visitor.send('create_room'); assert.ok((await visitor.wait('room_created')).code);
});
