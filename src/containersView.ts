import * as vscode from 'vscode';
import { Container, dockerPath, listContainers } from './docker';

export class ContainerItem extends vscode.TreeItem {
  constructor(public readonly container: Container) {
    super(container.service ?? container.name, vscode.TreeItemCollapsibleState.None);
    const running = container.state === 'running';
    this.id = `container:${container.id}`;
    this.description = `${container.image} · ${running ? container.status : container.state}`;
    this.tooltip = new vscode.MarkdownString(
      `**${container.name}**\n\n` +
        `- Image: \`${container.image}\`\n` +
        `- Status: ${container.status}\n` +
        (container.ports ? `- Ports: ${container.ports}\n` : '') +
        (container.project ? `- Compose: ${container.project} / ${container.service}\n` : ''),
    );
    this.iconPath = new vscode.ThemeIcon(
      'package',
      new vscode.ThemeColor(running ? 'charts.green' : 'disabledForeground'),
    );
    this.contextValue = running ? 'container-running' : 'container-stopped';
  }
}

export class ComposeItem extends vscode.TreeItem {
  constructor(
    public readonly project: string,
    public readonly containers: Container[],
  ) {
    super(project, vscode.TreeItemCollapsibleState.Expanded);
    const running = containers.filter((c) => c.state === 'running').length;
    this.id = `compose:${project}`;
    this.description = `compose · ${running}/${containers.length} running`;
    this.iconPath = new vscode.ThemeIcon('layers');
    this.contextValue = 'compose';
  }
}

class MessageItem extends vscode.TreeItem {
  constructor(label: string, icon: string) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon(icon);
  }
}

export class ContainersProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  refresh(): void {
    this.emitter.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
    if (element instanceof ComposeItem) {
      return element.containers.map((c) => new ContainerItem(c));
    }
    if (element) {
      return [];
    }
    if (!dockerPath()) {
      return [new MessageItem('Docker CLI not found — set orbstack.dockerPath', 'warning')];
    }
    let containers: Container[];
    try {
      containers = await listContainers();
    } catch (e) {
      const msg = (e as Error).message;
      const hint = /daemon|connect/i.test(msg) ? 'Docker is not running — start OrbStack' : `Failed to list containers: ${msg}`;
      return [new MessageItem(hint, 'warning')];
    }
    // Compose projects first (grouped), then standalone containers.
    const groups = new Map<string, Container[]>();
    const loose: Container[] = [];
    for (const c of containers) {
      if (c.project) {
        groups.set(c.project, [...(groups.get(c.project) ?? []), c]);
      } else {
        loose.push(c);
      }
    }
    const items: vscode.TreeItem[] = [...groups.keys()]
      .sort((a, b) => a.localeCompare(b))
      .map((p) => new ComposeItem(p, groups.get(p)!));
    return [...items, ...loose.map((c) => new ContainerItem(c))];
  }
}
