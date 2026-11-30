#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd -- "$(dirname -- "$0")" && pwd)
package=${1:?Pass the DockFold extension bundle}
side=${2:-left}
case "$side" in
    left|bottom) ;;
    *) printf 'Unsupported test position: %s\n' "$side" >&2; exit 2 ;;
esac
scenario=${3:-create}
case "$scenario" in
    create|append) ;;
    *) printf 'Unsupported test scenario: %s\n' "$scenario" >&2; exit 2 ;;
esac
test_dir=$(mktemp -d /tmp/dockfold-drag.XXXXXXXX)
uuid=dockfold@natnaelmekuriaw.github.io
probe=dockfold-drag-test@local
extensions="$test_dir/data/gnome-shell/extensions"
mkdir -m 700 "$test_dir/runtime"
mkdir -p "$extensions/$uuid" "$extensions/$probe" "$test_dir/config" "$test_dir/cache"
unzip -q "$package" -d "$extensions/$uuid"
glib-compile-schemas --strict "$extensions/$uuid/schemas"
cp "$fixture/metadata.json" "$fixture/extension.js" "$extensions/$probe/"
ulimit -c 0
printf 'Drag test logs: %s\n' "$test_dir"

run_session() {
    local phase=$1 backend=$2
    local shell_log="$test_dir/$phase-shell.log" bus_log="$test_dir/$phase-bus.log"
    if ! env -u DISPLAY -u WAYLAND_DISPLAY -u WAYLAND_SOCKET -u XDG_SESSION_ID \
        XDG_RUNTIME_DIR="$test_dir/runtime" XDG_CONFIG_HOME="$test_dir/config" \
        XDG_DATA_HOME="$test_dir/data" XDG_CACHE_HOME="$test_dir/cache" \
        GSETTINGS_BACKEND="$backend" GIO_USE_VFS=local LC_ALL=C DOCKFOLD_TEST_SIDE="$side" \
        DCONF_PROFILE="$test_dir/dconf-profile" DOCKFOLD_TEST_PHASE="$phase" DOCKFOLD_TEST_DIR="$test_dir" \
        timeout 45s dbus-run-session -- bash -euo pipefail -s -- "$shell_log" "$probe" \
        2>"$bus_log" <<'SESSION'
shell_log=$1
probe=$2
gnome-shell --headless --wayland --no-x11 --virtual-monitor 1024x768 >"$shell_log" 2>&1 &
shell_pid=$!
trap 'kill "$shell_pid" 2>/dev/null || true; wait "$shell_pid" || true' EXIT
gdbus wait --session --timeout 10 org.gnome.Shell
for _ in {1..60}; do
    grep -q 'GNOME Shell started at' "$shell_log" && break
    sleep 0.1
done
gnome-extensions enable "$probe"
for _ in {1..320}; do
    if grep -q 'Drag test: passed' "$shell_log"; then
        grep 'Drag test:' "$shell_log"
        gnome-extensions disable "$probe"
        exit 0
    fi
    if grep -q 'Drag test: failed' "$shell_log"; then
        grep -A 10 'Drag test: failed' "$shell_log" >&2
        exit 1
    fi
    sleep 0.1
done
tail -n 35 "$shell_log" >&2
exit 1
SESSION
    then
        tail -n 12 "$bus_log" >&2
        return 1
    fi
}

if [[ $scenario == append ]]; then
    cp "$fixture/dconf-profile" "$test_dir/"
    run_session append dconf
    test -s "$test_dir/config/dconf/user"
    run_session restart dconf
else
    run_session create memory
fi
