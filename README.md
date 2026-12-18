# Orb Remote for OrbStack

Open any [OrbStack](https://orbstack.dev) Linux machine in VS Code with one click. No `~/.ssh/config` editing, no host setup.

> **Unofficial.** This extension is a community project and is not affiliated with or endorsed by OrbStack.

## Features

- **Connect to Machine…**: pick a machine from `orb list` and open it in a remote window. It's in the Command Palette and in the remote indicator menu (the `><` button in the bottom-left corner).
- **Machines view** in the Activity Bar shows every machine with its distro, state and default flag. Click a machine to connect.
- **Machine actions**: connect in the current or a new window, open a folder, open an `orb` shell in the terminal, start/stop/restart, set as default, delete.
- **Create Machine…**: pick a distro and version, then connect right away.
- **Reopen Current Folder in Machine…**: OrbStack mounts macOS paths at the same location inside machines, so your local `/Users/...` folder opens inside Linux as-is.
- Stopped machines (and OrbStack itself) are started automatically before connecting.

## Requirements

- macOS with [OrbStack](https://orbstack.dev/download) installed
- [Remote - SSH](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh), which is installed automatically with this extension

## How it works

OrbStack exposes every machine through a single SSH host, `orb`, defined in `~/.orbstack/ssh/config`. The SSH user selects the machine: `ubuntu@orb` opens machine `ubuntu` as your default user, and `root@ubuntu@orb` opens it as `root`.

Orb Remote hands that host to Remote - SSH. Before connecting it also:

- checks that `~/.ssh/config` includes OrbStack's SSH config, and offers to add the `Include` line if it's missing
- sets `remote.SSH.remotePlatform` for `orb` to `linux`, so you aren't asked which platform the host runs

## Settings

| Setting | Description |
| --- | --- |
| `orbstack.orbctlPath` | Path to `orbctl`. Leave empty to auto-detect. |
| `orbstack.defaultUser` | Linux user to connect as. Leave empty to use OrbStack's default (your macOS user name). |

## Development

```sh
npm install
npm test             # type-check + smoke test against your local OrbStack (needs one machine)
# Press F5 in VS Code to launch an Extension Development Host
npm run package      # build a .vsix
```

## License

MIT
