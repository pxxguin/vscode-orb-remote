import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

export interface Container {
  id: string;
  name: string;
  image: string;
  state: string; // "running" | "exited" | "paused" | "created" | ...
  status: string; // human text, e.g. "Up 2 hours"
  ports: string;
  project?: string; // docker compose project
  service?: string; // docker compose service
}

const CANDIDATES = [
  '/usr/local/bin/docker',
  path.join(os.homedir(), '.orbstack', 'bin', 'docker'),
  '/opt/homebrew/bin/docker',
  '/Applications/OrbStack.app/Contents/MacOS/xbin/docker',
];

export function dockerPath(): string | undefined {
  const configured = vscode.workspace.getConfiguration('orbstack').get<string>('dockerPath');
  if (configured) {
    return configured;
  }
  return CANDIDATES.find((p) => fs.existsSync(p));
}

export function docker(args: string[], timeoutMs = 60_000): Promise<string> {
  const bin = dockerPath();
  if (!bin) {
    return Promise.reject(new Error('Docker CLI not found. Set orbstack.dockerPath.'));
  }
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || stdout || err.message).toString().trim();
        reject(new Error(msg || err.message));
      } else {
        resolve(stdout.toString());
      }
    });
  });
}

function parseLabels(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof raw !== 'string') {
    return out;
  }
  for (const pair of raw.split(',')) {
    const i = pair.indexOf('=');
    if (i > 0) {
      out[pair.slice(0, i)] = pair.slice(i + 1);
    }
  }
  return out;
}

export async function listContainers(): Promise<Container[]> {
  const raw = await docker(['ps', '-a', '--no-trunc', '--format', '{{json .}}']);
  const list: Container[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) {
      continue;
    }
    let c: any;
    try {
      c = JSON.parse(line);
    } catch {
      continue;
    }
    const labels = parseLabels(c.Labels);
    list.push({
      id: String(c.ID ?? ''),
      name: String(c.Names ?? '').split(',')[0],
      image: String(c.Image ?? ''),
      state: String(c.State ?? '').toLowerCase(),
      status: String(c.Status ?? ''),
      ports: String(c.Ports ?? ''),
      project: labels['com.docker.compose.project'],
      service: labels['com.docker.compose.service'],
    });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** Command line that opens an interactive shell, preferring bash. */
export function shellCommand(container: string): string[] {
  return ['exec', '-it', container, 'sh', '-c', 'command -v bash >/dev/null 2>&1 && exec bash || exec sh'];
}
