# DockFold architecture

## First target

Development starts on Ubuntu 26.04.1 LTS with GNOME Shell 50.1, Wayland, and
Ubuntu Dock 105 (`ubuntu-dock@ubuntu.com`, packaged by `gnome-shell-ubuntu-extensions`).
The packaged foundation passed two enable and disable cycles in a separate
headless GNOME Shell 50.1 session. Dock integration and visual review are still
pending.

## Integration feasibility

Ubuntu Dock 105 exposes the active dock instances through its internal
`DockManager`. Each dash rebuilds its item list in `_redisplay()` from GNOME
favorites, running apps, and dock settings. An adapter can reach the dock in
process, but any group slot must survive those refreshes. There is no group-slot
hook in the installed implementation. A one-off insertion into the actor tree
would not establish that the slot survives redisplay or that app icons keep their
running and drag-and-drop behavior.

[Pin App Folders to Dash](https://github.com/Lorite/gnome-shell-extension-pin-app-folders-to-dash)
demonstrates companion-extension integration. It uses GNOME app folders and
writes folder IDs into `favorite-apps`. DockFold should keep its groups in its
own settings and preserve the user's GNOME favorites. The reference is
GPL-3.0-or-later and its source is not reused.

[Dash to Dock PR #2579](https://github.com/ubuntu/dash-to-dock/pull/2579) shows a
different approach, implementing grouped icons, popup behavior, drag-and-drop,
and group settings inside the dock. A dock fork would require maintaining those
changes with each dock update. [Dash to Dock](https://github.com/ubuntu/dash-to-dock)
is GPL-2.0-or-later. The foundation uses original code. The project's README
declares GPL-2.0-or-later while the bundled `LICENSE` is GPLv3 text, so those
need to be reconciled before distribution.

## Module boundaries

Grouped dock icons use a low-contrast rounded surface for idle state. Hover and
focus may raise contrast slightly, while the accent outline remains the active
drag cue.

- **Extension lifecycle** owns startup, shutdown, and cleanup for each enable
  cycle. Start with only the GNOME Shell entry point.
- **Dock adapter** owns version-specific access, detects missing or unsupported
  dock internals, and releases inserted actors, signals, and any overrides on
  disable. It should handle dock instances being recreated and leave unsupported
  docks alone.
- **Group model and settings** own ordered groups and app desktop IDs, including
  validation and persistence in a DockFold GSettings schema.
- **Group icon and popup** use GNOME Shell UI components for the preview,
  launching and activating apps, and popup positioning.
- **Interactions** handle group management and drag-and-drop. DockFold can use
  a context menu for the MVP if it cannot distinguish dropping onto an app from
  normal dock reordering on the supported version.

The first integration test should insert one temporary slot, verify it survives
a dock refresh, and remove it on disable. Only after that should the adapter
hide member icons or take over a drag target.
