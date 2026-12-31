import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { runCycle } from './cycle.mjs';

async function buildBackend() {
  const archive = join(directory, 'backend.tar');
  execFileSync('git', ['-C', '../GIACPE', 'archive', 'HEAD', '-o', archive]);
  execFileSync('tar', ['-xf', archive, '-C', directory]);
  const mavenCommand = process.platform === 'win32' ? 'cmd.exe' : './mvnw';
  const mavenArgs = process.platform === 'win32'
    ? ['/d', '/s', '/c', 'mvnw.cmd -o -q -Dmaven.test.skip=true package']
    : ['-o', '-q', '-Dmaven.test.skip=true', 'package'];
  execFileSync(mavenCommand, mavenArgs, {
    cwd: directory, stdio: 'inherit',
  });
  const target = join(directory, 'target');
  const jars = (await readdir(target)).filter(name => name.endsWith('.jar'));
  if (jars.length !== 1) throw Error('Se esperaba un único JAR del backend.');
  return join(target, jars[0]);
}

const directory = await mkdtemp(join(tmpdir(), 'giacpe-cycle-'));
const password = 'Aa9!' + randomBytes(14).toString('hex');
const token = randomBytes(32).toString('base64url');
const docker = (...args) => execFileSync('docker', args, {
  encoding: 'utf8', env: { ...process.env, POSTGRES_PASSWORD: password },
}).trim();
let db, mailpit, spring, browser, server, jar;

async function stop() {
  if (spring && spring.exitCode === null && !spring.signalCode) {
    const exited = once(spring, 'exit');
    spring.kill();
    await exited;
  }
}

async function waitForDatabase() {
  for (let i = 0; i < 60; i++) {
    if (docker('exec', db, 'sh', '-c', 'pg_isready -h 127.0.0.1 -U postgres || true').includes('accepting')) return;
    await delay(250);
  }
  throw Error('PostgreSQL no está disponible');
}

async function startMailpit() {
  mailpit = docker('run', '--pull=never', '-d', '--rm',
    '-p', '127.0.0.1::1025', '-p', '127.0.0.1::8025', 'axllent/mailpit:latest');
  const webPort = docker('port', mailpit, '8025/tcp').split(':').at(-1);
  const url = 'http://127.0.0.1:' + webPort;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return { smtpPort: docker('port', mailpit, '1025/tcp').split(':').at(-1), url };
    } catch { /* Mailpit is still starting. */ }
    await delay(250);
  }
  throw Error('Mailpit no está disponible');
}

async function start(cameraId, smtpPort) {
  await stop();
  const port = docker('port', db, '5432/tcp').split(':').at(-1);
  const config = cameraId ? {
    // The recovery scenario needs communication tracking, disabled by default in Spring.
    'giacpe.detection-communication.enabled': true,
    'giacpe.detection-communication.timeout': '2m',
    ['giacpe.detection-ingestion.camera-token-hashes.' + cameraId]: createHash('sha256').update(token).digest('hex'),
  } : { 'giacpe.bootstrap-admin.enabled': true };
  spring = spawn('java', ['-jar', jar], {
    cwd: directory, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, SPRING_PROFILES_ACTIVE: 'dev',
      SERVER_ADDRESS: '127.0.0.1', SERVER_PORT: '0',
      DB_PORT: port, DB_HOST: '127.0.0.1', DB_USER: 'postgres', DB_NAME: 'postgres', DB_PASSWORD: password,
      GIACPE_BOOTSTRAP_ADMIN_NAME: 'Admin', GIACPE_BOOTSTRAP_ADMIN_EMAIL: 'admin@example.test',
      GIACPE_BOOTSTRAP_ADMIN_PASSWORD: password, SPRING_APPLICATION_JSON: JSON.stringify(config),
      SMTP_HOST: '127.0.0.1', SMTP_PORT: smtpPort, SMTP_USERNAME: '', SMTP_PASSWORD: '',
      SMTP_AUTH: 'false', SMTP_STARTTLS: 'false', SMTP_FROM: 'no-reply@example.test',
      GIACPE_ACTIVATION_PAGE_URL: 'http://127.0.0.1:5193/activate',
    },
  });
  let log = '';
  for (const stream of [spring.stdout, spring.stderr]) stream.on('data', chunk => { log += chunk; });
  for (let i = 0; i < 300; i++) {
    if (spring.exitCode !== null) break;
    const match = log.match(/Tomcat started on port (\d+)/);
    if (match && log.includes('Started ')) {
      const url = 'http://127.0.0.1:' + match[1];
      if ((await fetch(url + '/api/auth/me')).status === 401) return url;
    }
    await delay(150);
  }
  throw Error('Spring: ' + (log.match(/Caused by: [\w.]+/g) ?? []).join(', '));
}

try {
  jar = process.argv[2] ? resolve(process.argv[2]) : await buildBackend();
  const mail = await startMailpit();
  db = docker('run', '--pull=never', '-d', '--rm', '-e', 'POSTGRES_PASSWORD',
    '-v', '/var/lib/postgresql/data', '-p', '127.0.0.1::5432', 'postgres:17-alpine');
  await waitForDatabase();
  process.env.GIACPE_BACKEND_URL = await start(undefined, mail.smtpPort);
  server = await createServer({ cacheDir: join(directory, 'vite-cache'), server: { port: 5193, strictPort: true } });
  await server.listen();
  browser = await chromium.launch();
  const clip = execFileSync('git', ['-C', '../GIACPE', 'show', 'HEAD:src/test/resources/evidence/selected-clip.mp4']);
  await runCycle(browser, password, token, clip, async (cameraId, restartDatabase) => {
    await server.close();
    if (restartDatabase) {
      await stop();
      docker('restart', '-t', '5', db);
      await waitForDatabase();
    }
    process.env.GIACPE_BACKEND_URL = await start(cameraId, mail.smtpPort);
    server = await createServer({ cacheDir: join(directory, 'vite-cache'), server: { port: 5193, strictPort: true } });
    await server.listen();
  }, mail.url);
} finally {
  await browser?.close();
  await server?.close();
  await stop();
  if (mailpit) docker('stop', '-t', '3', mailpit);
  if (db) docker('stop', '-t', '3', db);
  await rm(directory, { recursive: true, force: true });
}
