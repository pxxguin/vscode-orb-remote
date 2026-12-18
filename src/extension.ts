import * as vscode from 'vscode';
import { MachinesProvider } from './machinesView';
import { OrbNotInstalledError, ensureOrbStackReady, orbctl } from './orb';

export function activate(context: vscode.ExtensionContext): void {
  const provider = new MachinesProvider();
  const view = vscode.window.createTreeView('orbstack.machines', { treeDataProvider: provider });
  context.subscriptions.push(view);

  function showError(e: unknown): void {
    if (e instanceof OrbNotInstalledError) {
      void ensureOrbStackReady();
      return;
    }
    vscode.window.showErrorMessage(`Orb Remote: ${(e as Error).message}`);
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

  reg('orbstack.startOrbStack', () => withProgress('Starting OrbStack…', () => orbctl(['start'])));

  // Keep the list fresh while the view is visible (machines change outside VS Code).
  const timer = setInterval(() => view.visible && provider.refresh(), 15_000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
}

export function deactivate(): void {}
