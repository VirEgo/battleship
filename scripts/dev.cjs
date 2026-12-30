// Launch Node directly so Windows and Unix share the same process lifecycle.
const { spawn } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const children = new Set();
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
}

function start(args) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' });
  children.add(child);
  child.on('error', (err) => {
    console.error(err.message);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    children.delete(child);
    stop(code ?? (signal === 'SIGINT' ? 130 : 1));
  });
}

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
start(['server/index.js']);
start(['node_modules/@angular/cli/bin/ng.js', 'serve', ...process.argv.slice(2)]);
