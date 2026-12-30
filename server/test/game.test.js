const test = require('node:test');
const assert = require('node:assert/strict');
const { autoPlaceShips, validCoordinate, boardFromFleet, publicBoard, checkHit, allShipsSunk } = require('../game');
const { fleet } = require('../test-support/fleet');

test('manual fleet preserves all 20 cells and disregards supplied damage', () => {
  const chosen = fleet();
  chosen[0].positions.reverse();
  chosen[0].hits = 4;
  chosen[0].isSunk = true;
  const board = boardFromFleet(chosen.reverse());
  assert.equal(board.ships.length, 10);
  assert.equal(board.cells.flat().filter(c => c.state === 'ship').length, 20);
  assert.equal(board.ships[0].hits, 0);
  assert.equal(board.ships[0].isSunk, false);
  assert.equal(board.cells[4][9].shipId, 9);
});
test('fleet validator requires ten separated straight hulls inside the grid', () => {
  assert.equal(boardFromFleet(fleet().slice(1)), null);
  for (const pos of [{row:3,col:1},{row:4,col:3},{row:10,col:9}]) {
    const chosen = fleet(); chosen[9].positions = [pos]; assert.equal(boardFromFleet(chosen), null);
  }
  const bent = fleet(); bent[0].positions[2] = {row:1,col:2};
  assert.equal(boardFromFleet(bent), null);
  const vertical = fleet(); vertical[9].positions = [{row:8,col:9}];
  vertical[5].positions = [{row:4,col:0},{row:5,col:0}];
  assert.equal(boardFromFleet(vertical).ships[5].isHorizontal, false);
});
test('random placement never returns a partial fleet, even when RNG repeats', () => {
  for (const rng of [() => 0, () => .99, Math.random]) {
    const board = autoPlaceShips(rng);
    assert.ok(boardFromFleet(board.ships));
    assert.equal(board.ships.length, 10);
  }
});
test('fog of war exposes only shot outcomes, including water around a sunk ship', () => {
  const board = boardFromFleet(fleet());
  assert.ok(publicBoard(board).flat().every(c => c.state === 'empty' && c.shipId === undefined));
  assert.equal(checkHit(board,0,9).hit, false);
  assert.equal(checkHit(board,0,0).hit, true);
  assert.equal(checkHit(board,4,9).sunk, true);
  const visible = publicBoard(board);
  assert.equal(visible[0][9].state,'miss'); assert.equal(visible[0][0].state,'hit');
  assert.equal(visible[4][9].state,'sunk'); assert.equal(visible[3][9].state,'miss');
  assert.equal(visible[0][1].state,'empty'); assert.equal(allShipsSunk(board),false);
});
test('grid indices must be integers between 0 and 9 inclusive', () => {
  for (const n of [0,3,9]) assert.equal(validCoordinate(n),true);
  for (const n of [-1,10,1.5,undefined,null,'0']) assert.equal(validCoordinate(n),false);
});
