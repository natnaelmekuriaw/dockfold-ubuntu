# DockFold

**Group your apps. Keep your dock.**

DockFold is a lightweight, open-source GNOME Shell extension that brings intuitive application grouping to Ubuntu Dock without replacing or redesigning it.

Organize your favorite applications into compact groups with 2×2 icon previews, access them through native-looking popups, and keep your desktop clean and organized.

### Planned Features

- Native Ubuntu Dock integration
- Compact 2×2 application group icons
- Drag-and-drop grouping and organization
- Simple application picker popup
- Customizable group names
- Persistent groups across sessions
- Lightweight implementation using TypeScript and GJS

### Project Status

🚧 Under development — initial release coming after implementation and testing.

### Technology

TypeScript · GJS · GNOME Shell · GSettings

### Development

The first target is Ubuntu 26.04 LTS with GNOME Shell 50 and Ubuntu Dock 105.
The development preview shows Postman and IntelliJ IDEA Community as one
**Development** group when both Snap apps are pinned on the primary dock.
Click the group to launch or focus either app. Disabling DockFold restores
the individual icons in their original order. See [Architecture](ARCHITECTURE.md)
for the integration plan.

```sh
npm ci
npm run check
npm run pack:extension
```

The pack command uses `gnome-extensions` and creates
`dist/dockfold@natnaelmekuriaw.github.io.shell-extension.zip`. Test development
builds in an isolated GNOME session.

Run the temporary slot test on GNOME Shell 50 with Ubuntu Dock 105 installed:

```sh
bash tests/dock-slot/run.sh
```

The test starts a headless session with a private D-Bus and in-memory settings.
It checks that an appended slot is allocated, survives dock refreshes, and is
removed cleanly while the stock icons and favorites retain their order. The
test extension is separate from the DockFold package.

### License

GNU General Public License v2.0 or later (GPL-2.0-or-later).
