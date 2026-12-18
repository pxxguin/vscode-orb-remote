import * as vscode from 'vscode';
import { INSTALL_URL, Machine, isInstalled, isRunning, listMachines } from './orb';

export class MachineItem extends vscode.TreeItem {
  constructor(public readonly machine: Machine) {
    super(machine.name, vscode.TreeItemCollapsibleState.None);
    const running = machine.state === 'running';
    const distro = machine.prettyName ?? [machine.distro, machine.version].filter(Boolean).join(' ');
    this.description = [distro, machine.state, machine.isDefault ? 'default' : '']
      .filter(Boolean)
      .join(' · ');
    this.tooltip = new vscode.MarkdownString(
      `**${machine.name}**\n\n` +
        `- Distro: ${distro || 'unknown'}\n` +
        `- Arch: ${machine.arch ?? 'unknown'}\n` +
        `- State: ${machine.state}\n` +
        `- SSH: \`ssh ${machine.name}@orb\``,
    );
    this.iconPath = new vscode.ThemeIcon(
      'vm',
      new vscode.ThemeColor(running ? 'charts.green' : 'disabledForeground'),
    );
    this.contextValue = running ? 'machine-running' : 'machine-stopped';
    // Single click: open a remote window for this machine.
    this.command = {
      command: 'orbstack.connectNewWindow',
      title: 'Connect',
      arguments: [this],
    };
  }
}

class MessageItem extends vscode.TreeItem {
  constructor(label: string, icon: string, command?: vscode.Command) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon(icon);
    this.command = command;
  }
}

export class MachinesProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;
  machines: Machine[] = [];

  refresh(): void {
    this.emitter.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
    if (element) {
      return [];
    }
    if (!isInstalled()) {
      this.machines = [];
      return [
        new MessageItem('OrbStack is not installed — click to download', 'warning', {
          command: 'vscode.open',
          title: 'Download OrbStack',
          arguments: [vscode.Uri.parse(INSTALL_URL)],
        }),
      ];
    }
    if (!(await isRunning())) {
      this.machines = [];
      return [
        new MessageItem('OrbStack is not running — click to start', 'warning', {
          command: 'orbstack.startOrbStack',
          title: 'Start OrbStack',
        }),
      ];
    }
    try {
      this.machines = await listMachines();
    } catch (e) {
      this.machines = [];
      return [new MessageItem(`Failed to list machines: ${(e as Error).message}`, 'error')];
    }
    // Empty array lets the viewsWelcome content show.
    return this.machines.map((m) => new MachineItem(m));
  }
}
