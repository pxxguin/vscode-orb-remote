import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

/**
 * OrbStack exposes every machine through one SSH host alias, "orb", defined in
 * ~/.orbstack/ssh/config. The SSH user selects the machine:
 *   <machine>@orb          -> default user
 *   <user>@<machine>@orb   -> specific user
 * Remote-SSH accepts the same "user@host" form as its authority.
 */
export function sshHost(machine: string): string {
  const user = vscode.workspace.getConfiguration('orbstack').get<string>('defaultUser');
  return user ? `${user}@${machine}@orb` : `${machine}@orb`;
}

export function remoteAuthority(machine: string): string {
  return `ssh-remote+${sshHost(machine)}`;
}

export function remoteFolderUri(machine: string, folder: string): vscode.Uri {
  const p = folder.startsWith('/') ? folder : `/${folder}`;
  return vscode.Uri.from({ scheme: 'vscode-remote', authority: remoteAuthority(machine), path: p });
}

export async function openWindow(machine: string, newWindow: boolean): Promise<void> {
  await vscode.commands.executeCommand('vscode.newWindow', {
    remoteAuthority: remoteAuthority(machine),
    reuseWindow: !newWindow,
  });
}

export async function openFolder(machine: string, folder: string, newWindow: boolean): Promise<void> {
  await vscode.commands.executeCommand('vscode.openFolder', remoteFolderUri(machine, folder), {
    forceNewWindow: newWindow,
  });
}

/** Tell Remote-SSH the "orb" host is Linux so it never prompts for the platform. */
export async function ensureRemotePlatform(): Promise<void> {
  const cfg = vscode.workspace.getConfiguration('remote.SSH');
  const current = cfg.get<Record<string, string>>('remotePlatform') ?? {};
  if (current['orb'] !== 'linux') {
    await cfg.update('remotePlatform', { ...current, orb: 'linux' }, vscode.ConfigurationTarget.Global);
  }
}

const INCLUDE_LINE = 'Include ~/.orbstack/ssh/config';

/**
 * OrbStack normally adds the Include line to ~/.ssh/config itself, but it won't
 * re-add it once removed. Offer to restore it, since Remote-SSH needs it.
 */
export async function ensureSshInclude(): Promise<boolean> {
  const sshDir = path.join(os.homedir(), '.ssh');
  const configPath = path.join(sshDir, 'config');
  const orbConfig = path.join(os.homedir(), '.orbstack', 'ssh', 'config');
  if (!fs.existsSync(orbConfig)) {
    return false; // OrbStack not set up; nothing we can include.
  }
  const content = fs.existsSync(configPath) ? fs.readFileSync(configPath, 'utf8') : '';
  if (/^\s*Include\s+\S*\.orbstack\/ssh\/config\s*$/im.test(content)) {
    return true;
  }
  const choice = await vscode.window.showWarningMessage(
    'OrbStack SSH config is not included in ~/.ssh/config, so Remote-SSH cannot reach "orb". Add it?',
    'Add Include',
    'Cancel',
  );
  if (choice !== 'Add Include') {
    return false;
  }
  fs.mkdirSync(sshDir, { recursive: true, mode: 0o700 });
  // Must come before any Host block to apply globally.
  const header = `# Added by vscode-orbstack: 'orb' SSH host for OrbStack machines\n${INCLUDE_LINE}\n\n`;
  fs.writeFileSync(configPath, header + content, { mode: 0o600 });
  return true;
}

export const DEV_CONTAINERS_ID = 'ms-vscode-remote.remote-containers';

/** Dev Containers' authority for attaching to a running container by name. */
export function containerAuthority(container: string): string {
  const spec = JSON.stringify({ containerName: `/${container}` });
  return `attached-container+${Buffer.from(spec, 'utf8').toString('hex')}`;
}

export async function openContainer(container: string, folder: string | undefined, newWindow: boolean): Promise<void> {
  const authority = containerAuthority(container);
  if (folder) {
    const uri = vscode.Uri.from({ scheme: 'vscode-remote', authority, path: folder });
    await vscode.commands.executeCommand('vscode.openFolder', uri, { forceNewWindow: newWindow });
  } else {
    await vscode.commands.executeCommand('vscode.newWindow', { remoteAuthority: authority, reuseWindow: !newWindow });
  }
}

/**
 * Containers are opened through Dev Containers, which is not a hard dependency:
 * people who only use Linux machines don't need it. Offer to install it here.
 */
export async function ensureDevContainers(): Promise<boolean> {
  if (vscode.extensions.getExtension(DEV_CONTAINERS_ID)) {
    return true;
  }
  const pick = await vscode.window.showInformationMessage(
    'Opening Docker containers needs the Dev Containers extension. Install it now? Linux machines keep working without it.',
    'Install Dev Containers',
    'Not Now',
  );
  if (pick !== 'Install Dev Containers') {
    return false;
  }
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Installing Dev Containers…' },
      () => Promise.resolve(vscode.commands.executeCommand('workbench.extensions.installExtension', DEV_CONTAINERS_ID)),
    );
    return true;
  } catch (e) {
    vscode.window.showErrorMessage(`Failed to install Dev Containers: ${(e as Error).message}`);
    return false;
  }
}
