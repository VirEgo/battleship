const starts = [[0,0],[0,5],[2,0],[2,4],[2,7],[4,0],[4,3],[4,5],[4,7],[4,9]];
function fleet() {
  const { SHIP_CONFIGS } = require('../game');
  return SHIP_CONFIGS.map(({type, size}, id) => ({
    id, type, size, isHorizontal: true, positions: Array.from({length: size}, (_, i) => ({
      row: starts[id][0], col: starts[id][1] + i
    }))
  }));
}
module.exports = { fleet };
