# Changelog

## 0.2.1

- Published on Open VSX for VSCodium, Cursor and other editors.
- Uses whichever Remote - SSH extension the editor has (Microsoft, Cursor or Open Remote - SSH), and offers the right one when none is installed.
- Containers also open with Cursor's Dev Containers. Editors without one now explain why containers can't be opened.

## 0.2.0

- Docker containers get their own sidebar section, grouped by Compose project, with attach, shell, logs, start, stop and restart.
- Containers open through Dev Containers. If it is missing, you are offered an install the first time you open a container.
- Connecting to a machine or container now asks which folder to open: recent folders, home, the folder open on your Mac, the image WORKDIR, mounts, a typed path, or a folder browser.
- Connect to OrbStack lists machines and containers together.
- Removed "Open Folder in Machine…", which connecting now covers.

## 0.1.1

- New extension icon and a matching sidebar icon.

## 0.1.0

- First release.
- Connect to OrbStack machines through Remote - SSH (`<machine>@orb`).
- Machines view, Connect to Machine quick pick, and remote indicator menu entry.
- Start, stop, restart, create, delete, and set the default machine.
- Open an `orb` shell in the terminal; reopen the current folder inside a machine.
- Detects a missing or stopped OrbStack and starts stopped machines before connecting.
