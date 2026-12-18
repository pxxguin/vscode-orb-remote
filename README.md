<p align="center">
  <img src="https://raw.githubusercontent.com/pxxguin/vscode-orb-remote/main/media/icon.png" alt="Orb Remote logo" width="128" height="128">
</p>

<h1 align="center">Orb Remote for OrbStack</h1>

<p align="center">
  Open <a href="https://orbstack.dev">OrbStack</a> Linux machines and Docker containers in VS Code with one click,<br>
  and pick the folder to open as you connect.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=Hongseo.orb-remote"><img src="https://img.shields.io/visual-studio-marketplace/v/Hongseo.orb-remote?label=VS%20Marketplace&color=7b61ff" alt="VS Marketplace version"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=Hongseo.orb-remote"><img src="https://img.shields.io/visual-studio-marketplace/i/Hongseo.orb-remote?color=7b61ff" alt="Installs"></a>
  <a href="https://open-vsx.org/extension/Hongseo/orb-remote"><img src="https://img.shields.io/open-vsx/v/Hongseo/orb-remote?label=Open%20VSX&color=7b61ff" alt="Open VSX version"></a>
  <a href="https://github.com/pxxguin/vscode-orb-remote/blob/main/LICENSE"><img src="https://img.shields.io/github/license/pxxguin/vscode-orb-remote?color=7b61ff" alt="License"></a>
</p>

> **Unofficial.** Orb Remote is a community project. It is not affiliated with or endorsed by OrbStack.

## Why

OrbStack already gives every Linux machine an SSH endpoint, but connecting VS Code to it means remembering host names like `ubuntu@orb`, keeping `~/.ssh/config` in order, and picking a folder once the window is open. Containers need yet another extension and command.

Orb Remote puts all of that in one sidebar. You pick a machine or container, then pick a folder, and the remote window opens there.

## Features

### Machines and containers, side by side

The **Orb Remote** view in the Activity Bar has two sections:

- **Linux Machines**: each OrbStack machine with its distro, state and default flag.
- **Docker Containers**: grouped by Docker Compose project, with image and status.

A green icon means running. Click any item to connect.

### Choose the folder before the window opens

Every connection asks which folder to open, so you land in the right place the first time.

| Opening a… | Suggested folders |
| --- | --- |
| Linux machine | Recent folders, your home folder, and the folder open on your Mac (OrbStack mounts macOS paths at the same location inside machines) |
| Docker container | Recent folders, the image's `WORKDIR`, bind mounts, volumes and `/` |

You can also type any path, browse folders one level at a time, or connect without a folder.

### Connect to OrbStack from anywhere

Run **OrbStack: Connect to OrbStack…** from the Command Palette, or click the remote indicator (`><`) in the bottom-left corner. Machines and containers are listed together. **Enter** opens a new window, and the window button on each row connects the current one.

### Manage what you connect to

- **Machines**: open an `orb` shell in the terminal, start, stop, restart, create, delete, set as default.
- **Containers**: open a shell, follow logs, start, stop, restart.

Stopped machines, stopped containers and OrbStack itself are started for you before connecting.

## Install

- **VS Code**: install [Orb Remote for OrbStack](https://marketplace.visualstudio.com/items?itemName=Hongseo.orb-remote) from the Marketplace, or run `code --install-extension Hongseo.orb-remote`.
- **VSCodium, Cursor and other editors**: install it from [Open VSX](https://open-vsx.org/extension/Hongseo/orb-remote).

## Quick Start

1. Install [OrbStack](https://orbstack.dev/download) and create a machine: `orb create ubuntu`.
2. Click the **Orb Remote** icon in the Activity Bar.
3. Click **ubuntu** under **Linux Machines**.
4. Pick a folder. The remote window opens in it.

For a container, start one (for example `docker compose up -d`) and click it under **Docker Containers**.

## Requirements

| | Needed for | How you get it |
| --- | --- | --- |
| macOS with [OrbStack](https://orbstack.dev/download) | Everything | Install OrbStack |
| A Remote - SSH extension | Linux machines | VS Code: [Remote - SSH](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh) is installed with Orb Remote. Other editors: you're offered the right one (Cursor's own, or [Open Remote - SSH](https://open-vsx.org/extension/jeanp413/open-remote-ssh)). |
| A Dev Containers extension | Docker containers | Optional. You're offered [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers) the first time you open a container. |

## Commands

| Command | What it does |
| --- | --- |
| OrbStack: Connect to OrbStack… | Pick a machine or container, then a folder |
| OrbStack: Connect in Current Window / New Window | Connect to a machine |
| OrbStack: Reopen Current Folder in Machine… | Open the local folder at the same path inside a machine |
| OrbStack: Open Shell in Terminal | `orb` shell for a machine |
| OrbStack: Start / Stop / Restart Machine | Machine lifecycle |
| OrbStack: Create Machine… | Pick a distro and version, then connect |
| OrbStack: Delete Machine… | Delete a machine and its data |
| OrbStack: Set as Default Machine | Default machine for `orb` |
| OrbStack: Attach in Current Window / New Window | Connect to a container |
| OrbStack: Open Shell in Container | `bash` or `sh` inside a container |
| OrbStack: Show Container Logs | Follow `docker logs` |
| OrbStack: Start / Stop / Restart Container | Container lifecycle |

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `orbstack.orbctlPath` | auto-detect | Path to `orbctl` |
| `orbstack.dockerPath` | auto-detect | Path to `docker` |
| `orbstack.defaultUser` | OrbStack's default | Linux user to connect to machines as (your macOS user name by default) |

## How it works

- **Machines**: OrbStack exposes every machine through one SSH host, `orb`, defined in `~/.orbstack/ssh/config`. The SSH user picks the machine: `ubuntu@orb` is machine `ubuntu` as your default user, and `root@ubuntu@orb` is the same machine as `root`. Orb Remote hands that host to your Remote - SSH extension. It also makes sure `~/.ssh/config` includes OrbStack's config and tells Remote - SSH that `orb` runs Linux, so you aren't asked.
- **Containers**: Orb Remote uses Dev Containers' "attach to running container" with the container you picked.
- **Recent folders** are kept per machine and container in VS Code's global state. Nothing is sent anywhere.

## FAQ

**The window hangs at "Opening Remote…" the first time I open a container.**
Dev Containers shows a one-time notice that attaching to a container may run code from it. Look for that notice in the new window and confirm it.

**"Could not establish connection to orb".**
Run `ssh ubuntu@orb` (with your machine's name) in a terminal. If that fails too, check that `~/.ssh/config` starts with `Include ~/.orbstack/ssh/config`. Orb Remote offers to add it when it's missing.

**Can I open containers in VSCodium?**
Not yet. Opening containers needs a Dev Containers extension, and Microsoft's only runs in VS Code. In VSCodium you can still open a shell, follow logs, and start or stop containers.

**Where are my Mac files inside a machine?**
At the same path. `/Users/you/project` on your Mac is `/Users/you/project` inside every OrbStack machine.

## Development

```sh
npm install
npm test             # type-check + smoke test against your local OrbStack (needs one machine)
# Press F5 in VS Code to launch an Extension Development Host
npm run package      # build a .vsix
```

Releases: bump `version` in `package.json` and `CHANGELOG.md`, then push a `vX.Y.Z` tag. GitHub Actions publishes to the VS Code Marketplace and Open VSX.

## License

[MIT](LICENSE)
