import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'frontend');
const pythonExe = path.join(backendDir, '.venv', 'Scripts', 'python.exe');

function checkHealth() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:8000/api/health', { timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForBackend(timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await checkHealth()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  let backendProc = null;

  const alreadyRunning = await checkHealth();
  if (alreadyRunning) {
    console.log('[Civic Connect] Backend already responding on http://127.0.0.1:8000');
  } else if (fs.existsSync(pythonExe) && fs.existsSync(path.join(backendDir, 'app', 'main.py'))) {
    console.log('[Civic Connect] Starting FastAPI backend on http://127.0.0.1:8000 ...');
    backendProc = spawn(
      pythonExe,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'],
      { cwd: backendDir, stdio: 'inherit' }
    );
    backendProc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        console.error(`[Civic Connect] Backend exited with code ${code}`);
      }
    });
    const ready = await waitForBackend();
    if (ready) {
      console.log('[Civic Connect] Backend healthy at http://127.0.0.1:8000/api/health');
    } else {
      console.warn('[Civic Connect] Backend is still initializing; starting Vite now...');
    }
  } else {
    console.warn('[Civic Connect] backend\\.venv not found; starting frontend only.');
  }

  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  console.log('[Civic Connect] Starting Vite frontend on http://127.0.0.1:5173/ ...');
  const frontendProc = spawn(npmBin, ['run', 'dev'], {
    cwd: frontendDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  const shutdown = () => {
    if (backendProc && !backendProc.killed) {
      backendProc.kill();
    }
    if (!frontendProc.killed) {
      frontendProc.kill();
    }
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  frontendProc.on('exit', (code) => {
    if (backendProc && !backendProc.killed) {
      backendProc.kill();
    }
    process.exit(code ?? 0);
  });
}

main();
