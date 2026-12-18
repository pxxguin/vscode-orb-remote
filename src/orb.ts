import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { FolderSuggestion, FolderTarget, LIST_DIRS_SH } from './folders';

export interface Machine {
  name: string;
  state: string; // "running" | "stopped" | ...
  distro?: string;
  version?: string;
  arch?: string;
  prettyName?: string;
  isDefault?: boolean;
}

export const INSTALL_URL = 'https://orbstack.dev/download';

/** Thrown when the orbctl binary cannot be found or executed. */
export class OrbNotInstalledError extends Error {
  constructor() {
    super('OrbStack is not installed (orbctl not found).');
  }
}

const CANDIDATES = [
  '/usr/local/bin/orbctl',
  '/opt/homebrew/bin/orbctl',
  path.join(os.homedir(), '.orbstack', 'bin', 'orbctl'),
  '/Applications/OrbStack.app/Contents/MacOS/bin/orbctl',
];

export function orbctlPath(): string | undefined {
  const configured = vscode.workspace.getConfiguration('orbstack').get<string>('orbctlPath');
  if (configured) {
    return configured;
  }
  return CANDIDATES.find((p) => fs.existsSync(p));
}

export function isInstalled(): boolean {
  const p = orbctlPath();
  return !!p && fs.existsSync(p);
}

/** `orb` lives next to `orbctl`. */
export function orbPath(): string {
  const ctl = orbctlPath();
  const sibling = ctl ? path.join(path.dirname(ctl), 'orb') : '';
  return sibling && fs.existsSync(sibling) ? sibling : 'orb';
}

export function orbctl(args: string[], timeoutMs = 120_000): Promise<string> {
  const bin = orbctlPath();
  if (!bin) {
    return Promise.reject(new OrbNotInstalledError());
  }
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      if (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          reject(new OrbNotInstalledError());
          return;
        }
        if (err.killed) {
          reject(new Error(`orbctl ${args[0]} timed out`));
          return;
        }
        const msg = (stderr || stdout || err.message).toString().trim();
        reject(new Error(msg || err.message));
      } else {
        resolve(stdout.toString());
      }
    });
  });
}

export async function isRunning(): Promise<boolean> {
  try {
    const out = await orbctl(['status'], 10_000);
    return out.trim().toLowerCase() === 'running';
  } catch {
    return false;
  }
}

export async function listMachines(): Promise<Machine[]> {
  const [raw, def] = await Promise.all([
    orbctl(['list', '-f', 'json']),
    orbctl(['default']).catch(() => ''),
  ]);
  const defaultName = def.trim();
  let data: unknown;
  try {
    data = JSON.parse(raw || '[]');
  } catch {
    throw new Error(`Unexpected output from "orbctl list": ${raw.slice(0, 200)}`);
  }
  const items: any[] = Array.isArray(data) ? data : [];
  return items
    .map((m) => ({
      name: String(m.name ?? m.id ?? ''),
      state: String(m.state ?? m.status ?? 'unknown').toLowerCase(),
      distro: m.image?.distro ?? m.distro,
      version: m.image?.version ?? m.version,
      arch: m.image?.arch ?? m.arch,
      prettyName: m.os_release?.pretty_name,
      isDefault: (m.name ?? '') === defaultName,
    }))
    .filter((m) => m.name)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Home directory of the connecting user inside the machine (starts it if needed). */
export async function machineHome(machine: string): Promise<string> {
  const args = ['run', '-m', machine];
  const user = vscode.workspace.getConfiguration('orbstack').get<string>('defaultUser');
  if (user) {
    args.push('-u', user);
  }
  args.push('sh', '-c', 'printf %s "$HOME"');
  const out = await orbctl(args, 60_000);
  return out.trim() || '/';
}

/**
 * Make sure OrbStack is installed and running, offering to fix it if not.
 * Returns false if the user declined or it could not be fixed.
 */
export async function ensureOrbStackReady(): Promise<boolean> {
  if (!isInstalled()) {
    const pick = await vscode.window.showErrorMessage(
      'OrbStack is not installed. Orb Remote needs OrbStack to manage Linux machines.',
      'Download OrbStack',
      'Set orbctl Path',
    );
    if (pick === 'Download OrbStack') {
      vscode.env.openExternal(vscode.Uri.parse(INSTALL_URL));
    } else if (pick === 'Set orbctl Path') {
      vscode.commands.executeCommand('workbench.action.openSettings', 'orbstack.orbctlPath');
    }
    return false;
  }
  if (await isRunning()) {
    return true;
  }
  const pick = await vscode.window.showWarningMessage('OrbStack is not running.', 'Start OrbStack');
  if (pick !== 'Start OrbStack') {
    return false;
  }
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Starting OrbStack…' },
      () => orbctl(['start'], 120_000),
    );
    return true;
  } catch (e) {
    vscode.window.showErrorMessage(`Failed to start OrbStack: ${(e as Error).message}`);
    return false;
  }
}

/** Start a stopped machine so Remote-SSH does not hit its connect timeout. */
export async function ensureMachineRunning(machine: string): Promise<boolean> {
  const m = (await listMachines()).find((x) => x.name === machine);
  if (!m) {
    vscode.window.showErrorMessage(`OrbStack machine "${machine}" not found.`);
    return false;
  }
  if (m.state === 'running') {
    return true;
  }
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Starting ${machine}…` },
      () => orbctl(['start', machine], 120_000),
    );
    return true;
  } catch (e) {
    vscode.window.showErrorMessage(`Failed to start ${machine}: ${(e as Error).message}`);
    return false;
  }
}

/** Folder picker target for an OrbStack machine. */
export function machineTarget(machine: string): FolderTarget {
  const runArgs = () => {
    const args = ['run', '-m', machine];
    const user = vscode.workspace.getConfiguration('orbstack').get<string>('defaultUser');
    if (user) {
      args.push('-u', user);
    }
    return args;
  };
  return {
    kind: 'machine',
    name: machine,
    home: () => machineHome(machine),
    async listDirs(dir) {
      let out: string;
      try {
        out = await orbctl([...runArgs(), 'sh', '-c', LIST_DIRS_SH, 'sh', dir], 30_000);
      } catch {
        throw new Error(`Can't open ${dir}`);
      }
      return out.split('\n').filter(Boolean);
    },
    async suggestions(home) {
      const list: FolderSuggestion[] = [{ path: home, label: 'Home', icon: 'home' }];
      // OrbStack mounts macOS paths at the same location inside machines.
      for (const f of vscode.workspace.workspaceFolders ?? []) {
        if (f.uri.scheme === 'file') {
          list.push({
            path: f.uri.fsPath,
            label: f.name,
            icon: 'device-desktop',
            detail: `Open on this Mac. The same path is mounted inside ${machine}.`,
          });
        }
      }
      return list;
    },
  };
}
