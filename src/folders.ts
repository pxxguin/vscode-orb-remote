import * as vscode from 'vscode';

/** Something we can open a folder in: an OrbStack machine or a Docker container. */
export interface FolderTarget {
  kind: 'machine' | 'container';
  name: string;
  /** Path the picker treats as "~" and offers first. */
  home(): Promise<string>;
  /** Subdirectory names of `path` (not full paths). */
  listDirs(path: string): Promise<string[]>;
  /** Extra suggestions besides recent folders, e.g. home or mounts. */
  suggestions(home: string): Promise<FolderSuggestion[]>;
}

export interface FolderSuggestion {
  path: string;
  label: string;
  description?: string;
  detail?: string;
  icon: string;
}

/** What the user chose: a folder, or to connect without one. Undefined = cancelled. */
export type FolderChoice = { folder: string } | { folder: undefined };

interface RecentEntry {
  path: string;
  at: number;
}

const RECENT_KEY = 'orbstack.recentFolders';
const RECENT_MAX = 5;

export class RecentFolders {
  constructor(private readonly state: vscode.Memento) {}

  private key(t: { kind: string; name: string }): string {
    return `${t.kind}:${t.name}`;
  }

  get(t: { kind: string; name: string }): RecentEntry[] {
    const all = this.state.get<Record<string, RecentEntry[]>>(RECENT_KEY, {});
    return all[this.key(t)] ?? [];
  }

  last(t: { kind: string; name: string }): string | undefined {
    return this.get(t)[0]?.path;
  }

  async add(t: { kind: string; name: string }, path: string): Promise<void> {
    const all = this.state.get<Record<string, RecentEntry[]>>(RECENT_KEY, {});
    const list = (all[this.key(t)] ?? []).filter((e) => e.path !== path);
    list.unshift({ path, at: Date.now() });
    all[this.key(t)] = list.slice(0, RECENT_MAX);
    await this.state.update(RECENT_KEY, all);
  }
}

export function timeAgo(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

function tilde(path: string, home: string): string {
  if (home !== '/' && (path === home || path.startsWith(home + '/'))) {
    return '~' + path.slice(home.length);
  }
  return path;
}

function expand(input: string, home: string): string {
  const p = input.trim();
  if (p === '~') return home;
  if (p.startsWith('~/')) return home.replace(/\/$/, '') + p.slice(1);
  return p;
}

function join(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

function parent(dir: string): string {
  const i = dir.replace(/\/+$/, '').lastIndexOf('/');
  return i <= 0 ? '/' : dir.slice(0, i);
}

type Item = vscode.QuickPickItem & { path?: string; action?: 'browse' | 'none' | 'typed' };

/**
 * Ask which folder to open in `target` before the remote window opens.
 * Offers recent folders, target-specific suggestions, a typed path,
 * a directory browser, and connecting without a folder.
 */
export async function pickFolder(target: FolderTarget, recent: RecentFolders): Promise<FolderChoice | undefined> {
  const home = await target.home();
  const qp = vscode.window.createQuickPick<Item>();
  qp.title = `Open Folder in ${target.name}`;
  qp.placeholder = 'Type a path, or pick one below';
  qp.matchOnDescription = true;
  qp.busy = true;
  qp.show();

  let suggestions: FolderSuggestion[] = [];
  try {
    suggestions = await target.suggestions(home);
  } catch {
    // Suggestions are a convenience; the picker still works without them.
  }
  qp.busy = false;

  const recentEntries = recent.get(target);
  const recentPaths = new Set(recentEntries.map((e) => e.path));
  const base: Item[] = [];
  if (recentEntries.length) {
    base.push({ label: 'Recent', kind: vscode.QuickPickItemKind.Separator });
    for (const e of recentEntries) {
      const name = e.path === home ? '~' : e.path.split('/').pop() || '/';
      base.push({
        label: `$(history) ${name}`,
        description: `${tilde(e.path, home)}  ·  ${timeAgo(e.at)}`,
        path: e.path,
      });
    }
  }
  const fresh = suggestions.filter((s) => !recentPaths.has(s.path));
  if (fresh.length) {
    base.push({ label: 'Suggested', kind: vscode.QuickPickItemKind.Separator });
    for (const s of fresh) {
      base.push({ label: `$(${s.icon}) ${s.label}`, description: s.description ?? tilde(s.path, home), detail: s.detail, path: s.path });
    }
  }
  base.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
  base.push({ label: '$(folder-opened) Browse…', description: `Pick a folder inside ${target.name}`, action: 'browse', alwaysShow: true });
  base.push({
    label: target.kind === 'machine' ? '$(window) Connect without a folder' : '$(window) Attach without a folder',
    action: 'none',
    alwaysShow: true,
  });

  const render = () => {
    const v = qp.value.trim();
    if (v.startsWith('/') || v.startsWith('~')) {
      const p = expand(v, home);
      qp.items = [{ label: `$(arrow-right) Open ${v}`, description: p !== v ? p : undefined, path: p, action: 'typed', alwaysShow: true }, ...base];
    } else {
      qp.items = base;
    }
  };
  render();
  qp.onDidChangeValue(render);

  const picked = await new Promise<Item | undefined>((resolve) => {
    qp.onDidAccept(() => resolve(qp.selectedItems[0]));
    qp.onDidHide(() => resolve(undefined));
  });
  qp.dispose();

  if (!picked) return undefined;
  if (picked.action === 'none') return { folder: undefined };
  if (picked.action === 'browse') {
    const folder = await browse(target, home, home);
    return folder === undefined ? undefined : { folder };
  }
  return picked.path ? { folder: picked.path } : undefined;
}

/** Walk directories inside the target one level at a time. */
async function browse(target: FolderTarget, home: string, start: string): Promise<string | undefined> {
  let dir = start;
  for (;;) {
    const qp = vscode.window.createQuickPick<Item>();
    qp.title = `${target.name}: ${tilde(dir, home)}`;
    qp.placeholder = 'Pick a folder to go into, or open this one';
    qp.busy = true;
    qp.items = [{ label: '$(check) Open this folder', description: tilde(dir, home), path: dir, action: 'typed' }];
    qp.show();
    let names: string[] = [];
    let error: string | undefined;
    try {
      names = await target.listDirs(dir);
    } catch (e) {
      error = (e as Error).message;
    }
    qp.busy = false;
    const items: Item[] = [{ label: '$(check) Open this folder', description: tilde(dir, home), path: dir, action: 'typed' }];
    if (dir !== '/') items.push({ label: '$(arrow-up) ..', description: tilde(parent(dir), home), path: parent(dir) });
    if (error) items.push({ label: `$(warning) ${error}` });
    for (const n of names.sort((a, b) => a.localeCompare(b))) {
      items.push({ label: `$(folder) ${n}`, path: join(dir, n) });
    }
    qp.items = items;
    const picked = await new Promise<Item | undefined>((resolve) => {
      qp.onDidAccept(() => resolve(qp.selectedItems[0]));
      qp.onDidHide(() => resolve(undefined));
    });
    qp.dispose();
    if (!picked) return undefined;
    if (picked.action === 'typed') return picked.path;
    if (picked.path) dir = picked.path;
  }
}

/** Shell snippet that prints the non-hidden subdirectories of "$1", one per line. */
export const LIST_DIRS_SH = 'cd "$1" 2>/dev/null || exit 2; for d in */; do [ -d "$d" ] && printf "%s\\n" "${d%/}"; done; exit 0';
