const { spawn } = require('child_process');

const apps = [
  { name: 'API', args: ['run', 'dev:api'], color: '\x1b[36m' },
  { name: 'WEB', args: ['run', 'dev:web'], color: '\x1b[32m' },
  { name: 'WORKER', args: ['run', 'dev:worker'], color: '\x1b[33m' },
];

const reset = '\x1b[0m';
const useColor = process.stdout.isTTY;

function prefixStream(stream, label, color, target) {
  if (!stream) return;
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const tag = useColor ? `${color}[${label}]${reset}` : `[${label}]`;
      target.write(`${tag} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      const tag = useColor ? `${color}[${label}]${reset}` : `[${label}]`;
      target.write(`${tag} ${buffer}\n`);
    }
  });
}

const children = apps.map(({ name, args, color }) => {
  const child = spawn('npm', args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
  });

  prefixStream(child.stdout, name.padEnd(6), color, process.stdout);
  prefixStream(child.stderr, name.padEnd(6), color, process.stderr);

  child.on('error', (err) => {
    console.error(`[${name}] failed to start: ${err.message}`);
  });

  child.on('exit', (code, signal) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with error code ${code}`);
    } else if (signal) {
      console.log(`[${name}] terminated by signal ${signal}`);
    } else {
      console.log(`[${name}] exited cleanly`);
    }
  });

  return child;
});

let isShuttingDown = false;
function shutdown() {
  if (isShuttingDown) return;
  isShuttingDown = true;
  for (const child of children) {
    try {
      if (child && !child.killed) {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', child.pid.toString(), '/f', '/t']);
        } else {
          child.kill('SIGTERM');
        }
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', shutdown);
