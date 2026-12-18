# Orb Remote for OrbStack

Open any [OrbStack](https://orbstack.dev) Linux machine or Docker container in VS Code with one click, and pick the folder to open as you connect. No `~/.ssh/config` editing, no host setup.

> **Unofficial.** This extension is a community project and is not affiliated with or endorsed by OrbStack.

## Features

- **Two sidebar sections** in the Activity Bar: **Linux Machines** and **Docker Containers**. Containers are grouped by Docker Compose project, and every item shows whether it's running.
- **Pick a folder every time you connect.** Before the remote window opens you choose what to open:
  - machines: recent folders, your home folder, and the folder open on your Mac (OrbStack mounts macOS paths at the same location inside machines)
  - containers: recent folders, the image's `WORKDIR`, bind mounts, volumes and `/`
  - type any path, browse folders inside the machine or container, or connect without a folder
- **Connect to OrbStack…** in the Command Palette and in the remote indicator menu (the `><` button in the bottom-left corner) lists machines and containers together.
- **Machine actions**: connect in the current or a new window, open an `orb` shell in the terminal, start, stop, restart, set as default, create, delete.
- **Container actions**: attach in the current or a new window, open a shell, follow logs, start, stop, restart.
- Stopped machines, stopped containers and OrbStack itself are started automatically before connecting.

## Requirements

- macOS with [OrbStack](https://orbstack.dev/download) installed
- [Remote - SSH](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh), installed automatically with this extension, for Linux machines
- [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers) for Docker containers. It's optional: you're offered an install the first time you open a container.

## How it works

OrbStack exposes every machine through a single SSH host, `orb`, defined in `~/.orbstack/ssh/config`. The SSH user selects the machine: `ubuntu@orb` opens machine `ubuntu` as your default user, and `root@ubuntu@orb` opens it as `root`. Orb Remote hands that host to Remote - SSH. Before connecting it also:

- checks that `~/.ssh/config` includes OrbStack's SSH config, and offers to add the `Include` line if it's missing
- sets `remote.SSH.remotePlatform` for `orb` to `linux`, so you aren't asked which platform the host runs

Containers are opened with Dev Containers' "attach to a running container".

## Settings

| Setting | Description |
| --- | --- |
| `orbstack.orbctlPath` | Path to `orbctl`. Leave empty to auto-detect. |
| `orbstack.dockerPath` | Path to `docker`. Leave empty to auto-detect. |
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
