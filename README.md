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
DockFold starts with a **Development** group for the Postman and IntelliJ IDEA
Community Snap apps. A group appears on the primary dock when all of its apps
are installed and pinned. Click the group to launch or focus an app, or choose
**Ungroup** to restore its individual icons and remove the saved group.
The popup also lets you rename the group, move apps up or down in its saved
order, and remove an individual app while keeping it pinned. The **Ungroup**
action remains available to remove the whole group.

Removing a member from a two-app group dissolves the group and restores both
app icons, since DockFold requires at least two members per group.

Drag an ungrouped pinned app onto the highlighted center of another ungrouped
pinned app to save a group. The drop target is listed first in the group.
Drag an ungrouped pinned app onto an existing group's highlighted center to
save it at the end of that group's app list. The app stays pinned, and the
group's name and existing member order are preserved.
Drop between icons or near their leading or trailing edges to reorder them
using the dock's normal placeholder. Groups stay collapsed during drags from
the dock. Press Escape to cancel.

Grouped icons use a quiet rounded surface so they remain distinct without
overpowering the stock dock.
Hover and keyboard focus add only a small contrast lift to that surface.
The stronger accent outline remains reserved for an active drag target.

To create another group, pin the apps, then open **DockFold → Preferences** in
the GNOME Extensions app. Enter a name and choose at least two pinned apps.
Each app can belong to one group. Groups are saved in GSettings and remain
saved when DockFold is disabled. See [Architecture](ARCHITECTURE.md) for the
integration plan.

```sh
npm ci
npm run check
npm run pack:extension
npm run test:group-style
```

The pack command uses `glib-compile-schemas` and `gnome-extensions` and creates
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

Run the drop-zone checks and the pointer drag test with:

```sh
npm run test:drop-zone
npm run test:group-membership
bash tests/dock-drag/run.sh dist/dockfold@natnaelmekuriaw.github.io.shell-extension.zip
bash tests/dock-drag/run.sh dist/dockfold@natnaelmekuriaw.github.io.shell-extension.zip left append
```

The pointer test uses the packaged extension and an isolated dock to verify
center drops, gap reordering, cancellation, and restoration of the native
drag handlers on disable. It defaults to a left dock. Pass `bottom` after the
bundle path to exercise the horizontal layout.
The `append` scenario also verifies adding an app, reordering beside a
collapsed group, and persistence across two isolated Shell sessions.

### License

GNU General Public License v2.0 or later (GPL-2.0-or-later).
