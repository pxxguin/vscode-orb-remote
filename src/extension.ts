import * as vscode from 'vscode';
import { MachineItem, MachinesProvider } from './machinesView';
import {
  Machine,
  OrbNotInstalledError,
  ensureMachineRunning,
  ensureOrbStackReady,
  listMachines,
  machineHome,
  orbPath,
  orbctl,
} from './orb';
import { ensureRemotePlatform, ensureSshInclude, openFolder, openWindow, sshHost } from './remote';

const DISTROS = [
  'ubuntu', 'debian', 'fedora', 'arch', 'alpine', 'alma', 'centos', 'rocky', 'oracle',
  'opensuse', 'nixos', 'kali', 'gentoo', 'void', 'devuan', 'openeuler',
];

export function activate(context: vscode.ExtensionContext): void {
  const provider = new MachinesProvider();
  const view = vscode.window.createTreeView('orbstack.machines', { treeDataProvider: provider });
  context.subscriptions.push(view);

  /** Resolve a machine name from a tree item, a string, or by asking. */
  async function pickMachine(arg?: unknown, placeHolder = 'Select an OrbStack machine'): Promise<string | undefined> {
    if (arg instanceof MachineItem) {
      return arg.machine.name;
    }
    if (typeof arg === 'string') {
      return arg;
    }
    const machines = await loadMachines();
    if (!machines) {
      return undefined;
    }
    if (machines.length === 0) {
      const create = await vscode.window.showInformationMessage('No OrbStack machines yet.', 'Create Machine');
      if (create) {
        return vscode.commands.executeCommand<string | undefined>('orbstack.createMachine');
      }
      return undefined;
    }
    const pick = await vscode.window.showQuickPick(
      machines.map((m) => ({
        label: m.name,
        description: m.prettyName ?? [m.distro, m.version].filter(Boolean).join(' '),
        detail: m.state + (m.isDefault ? ' · default' : ''),
      })),
      { placeHolder },
    );
    return pick?.label;
  }

  /** List machines after making sure OrbStack is installed and running. */
  async function loadMachines(): Promise<Machine[] | undefined> {
    if (!(await ensureOrbStackReady())) {
      return undefined;
    }
    try {
      return await listMachines();
    } catch (e) {
      showError(e);
      return undefined;
    }
  }

  function showError(e: unknown): void {
    if (e instanceof OrbNotInstalledError) {
      void ensureOrbStackReady();
      return;
    }
    vscode.window.showErrorMessage(`Orb Remote: ${(e as Error).message}`);
  }

  /** Everything that must hold before handing a machine to Remote-SSH. */
  async function prepare(machine: string): Promise<boolean> {
    if (!(await ensureOrbStackReady())) {
      return false;
    }
    if (!(await ensureSshInclude())) {
      return false;
    }
    await ensureRemotePlatform();
    const ok = await ensureMachineRunning(machine);
    provider.refresh();
    return ok;
  }

  async function withProgress<T>(title: string, task: () => Promise<T>): Promise<T | undefined> {
    try {
      return await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title },
        task,
      );
    } catch (e) {
      showError(e);
      return undefined;
    } finally {
      provider.refresh();
    }
  }

  const reg = (id: string, fn: (...args: any[]) => unknown) =>
    context.subscriptions.push(vscode.commands.registerCommand(id, fn));

  reg('orbstack.refresh', () => provider.refresh());

  // Main entry point: pick a machine from `orbctl list` and connect.
  // Enter = new window; the inline button connects the current window.
  reg('orbstack.connectToMachine', async () => {
    const machines = await loadMachines();
    if (!machines) {
      return;
    }
    type Item = vscode.QuickPickItem & { machine?: string; create?: boolean };
    const currentWindow: vscode.QuickInputButton = {
      iconPath: new vscode.ThemeIcon('window'),
      tooltip: 'Connect in current window',
    };
    const qp = vscode.window.createQuickPick<Item>();
    qp.title = 'Connect to OrbStack Machine';
    qp.placeholder = 'Select a machine (Enter opens a new window)';
    qp.items = [
      ...machines.map<Item>((m) => ({
        label: `$(vm) ${m.name}`,
        description: m.prettyName ?? [m.distro, m.version].filter(Boolean).join(' '),
        detail: `${m.state === 'running' ? '$(circle-filled) running' : '$(circle-outline) ' + m.state}` +
          `${m.arch ? ' · ' + m.arch : ''}${m.isDefault ? ' · default' : ''} · ${sshHost(m.name)}`,
        machine: m.name,
        buttons: [currentWindow],
      })),
      { label: '', kind: vscode.QuickPickItemKind.Separator },
      { label: '$(add) Create New Machine...', create: true },
    ];
    const choice = await new Promise<{ item: Item; newWindow: boolean } | undefined>((resolve) => {
      qp.onDidAccept(() => resolve(qp.selectedItems[0] && { item: qp.selectedItems[0], newWindow: true }));
      qp.onDidTriggerItemButton((e) => resolve({ item: e.item, newWindow: false }));
      qp.onDidHide(() => resolve(undefined));
      qp.show();
    });
    qp.dispose();
    if (!choice) {
      return;
    }
    if (choice.item.create) {
      await vscode.commands.executeCommand('orbstack.createMachine');
    } else if (choice.item.machine && (await prepare(choice.item.machine))) {
      await openWindow(choice.item.machine, choice.newWindow);
    }
  });

  reg('orbstack.startOrbStack', () => withProgress('Starting OrbStack…', () => orbctl(['start'])));

  reg('orbstack.connect', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (name && (await prepare(name))) {
      await openWindow(name, false);
    }
  });

  reg('orbstack.connectNewWindow', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (name && (await prepare(name))) {
      await openWindow(name, true);
    }
  });

  reg('orbstack.openFolder', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (!name) {
      return;
    }
    const home = (await withProgress(`Connecting to ${name}…`, () => machineHome(name))) ?? '/';
    const folder = await vscode.window.showInputBox({
      title: `Open folder in ${name}`,
      prompt: 'Linux path to open. Your Mac files are also available under the same /Users/... path.',
      value: home,
    });
    if (folder && (await prepare(name))) {
      await openFolder(name, folder, true);
    }
  });

  // OrbStack mounts macOS paths at the same location inside machines, so the
  // current local folder can be reopened remotely as-is.
  reg('orbstack.reopenWorkspaceInMachine', async () => {
    const ws = vscode.workspace.workspaceFolders?.[0];
    if (!ws || ws.uri.scheme !== 'file') {
      vscode.window.showWarningMessage('Open a local folder first.');
      return;
    }
    const name = await pickMachine(undefined, `Reopen ${ws.name} in…`);
    if (name && (await prepare(name))) {
      await openFolder(name, ws.uri.fsPath, false);
    }
  });

  reg('orbstack.openTerminal', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (!name) {
      return;
    }
    const args = ['-m', name];
    const user = vscode.workspace.getConfiguration('orbstack').get<string>('defaultUser');
    if (user) {
      args.push('-u', user);
    }
    const term = vscode.window.createTerminal({
      name: `orb: ${name}`,
      shellPath: orbPath(),
      shellArgs: args,
      iconPath: new vscode.ThemeIcon('vm'),
    });
    term.show();
    provider.refresh();
  });

  reg('orbstack.startMachine', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (name) {
      await withProgress(`Starting ${name}…`, () => orbctl(['start', name]));
    }
  });

  reg('orbstack.stopMachine', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (name) {
      await withProgress(`Stopping ${name}…`, () => orbctl(['stop', name]));
    }
  });

  reg('orbstack.restartMachine', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (name) {
      await withProgress(`Restarting ${name}…`, () => orbctl(['restart', name]));
    }
  });

  reg('orbstack.setDefaultMachine', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (name) {
      await withProgress(`Setting ${name} as default…`, () => orbctl(['default', name]));
    }
  });

  reg('orbstack.deleteMachine', async (arg?: unknown) => {
    const name = await pickMachine(arg);
    if (!name) {
      return;
    }
    const ok = await vscode.window.showWarningMessage(
      `Delete machine "${name}"? All data inside it will be lost.`,
      { modal: true },
      'Delete',
    );
    if (ok === 'Delete') {
      await withProgress(`Deleting ${name}…`, () => orbctl(['delete', '-f', name]));
    }
  });

  reg('orbstack.createMachine', async (): Promise<string | undefined> => {
    const distro = await vscode.window.showQuickPick(DISTROS, { placeHolder: 'Distribution' });
    if (!distro) {
      return undefined;
    }
    const version = await vscode.window.showInputBox({
      title: `${distro} version`,
      prompt: 'Leave empty for the default version (e.g. 24.04, bookworm)',
    });
    if (version === undefined) {
      return undefined;
    }
    const name = await vscode.window.showInputBox({
      title: 'Machine name',
      value: distro,
      validateInput: (v) => (/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(v) ? undefined : 'Letters, digits, - _ . only'),
    });
    if (!name) {
      return undefined;
    }
    const image = version ? `${distro}:${version}` : distro;
    const done = await withProgress(`Creating ${name} (${image})…`, () =>
      orbctl(['create', image, name], 15 * 60_000),
    );
    if (done === undefined) {
      return undefined;
    }
    const next = await vscode.window.showInformationMessage(
      `Machine "${name}" is ready (${sshHost(name)}).`,
      'Connect',
    );
    if (next === 'Connect' && (await prepare(name))) {
      await openWindow(name, true);
    }
    return name;
  });

  // Keep the list fresh while the view is visible (machines change outside VS Code).
  const timer = setInterval(() => view.visible && provider.refresh(), 15_000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
}

export function deactivate(): void {}
