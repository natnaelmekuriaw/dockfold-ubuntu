#!/usr/bin/env bash
set -euo pipefail

probe_dir=$(cd -- "$(dirname -- "$0")" && pwd)
test_dir=$(mktemp -d /tmp/dockfold-slot.XXXXXXXX)
probe_uuid=dockfold-slot-test@natnaelmekuriaw.github.io
install_dir="$test_dir/data/gnome-shell/extensions/$probe_uuid"

mkdir -m 700 "$test_dir/runtime"
mkdir -p "$install_dir" "$test_dir/config" "$test_dir/cache"
cp "$probe_dir/extension.js" "$probe_dir/metadata.json" "$install_dir/"
ulimit -c 0

if env -u DISPLAY -u WAYLAND_DISPLAY -u WAYLAND_SOCKET -u XDG_SESSION_ID \
    XDG_RUNTIME_DIR="$test_dir/runtime" XDG_CONFIG_HOME="$test_dir/config" \
    XDG_DATA_HOME="$test_dir/data" XDG_CACHE_HOME="$test_dir/cache" \
    GSETTINGS_BACKEND=memory LC_ALL=C \
    timeout 40s dbus-run-session -- bash -euo pipefail -s -- "$test_dir/shell.log" "$probe_uuid" \
    2>"$test_dir/bus.log" <<'SESSION'
shell_log=$1
probe_uuid=$2
dock_uuid=ubuntu-dock@ubuntu.com
gnome-shell --headless --wayland --no-x11 --virtual-monitor 1024x768 >"$shell_log" 2>&1 &
shell_pid=$!

stop_shell() {
    kill "$shell_pid" 2>/dev/null || true
    wait "$shell_pid" || true
}
trap stop_shell EXIT

wait_for_state() {
    local uuid=$1 expected=$2 info
    for _ in {1..50}; do
        info=$(gnome-extensions info "$uuid" 2>&1) || true
        if grep -Eq "^[[:space:]]*State: $expected$" <<<"$info"; then
            return 0
        fi
        sleep 0.1
    done
    printf '%s\n' "$info" >&2
    return 1
}

wait_for_check() {
    local marker=$1 expected_count=$2 count
    for _ in {1..50}; do
        count=$(grep -Fc "$marker" "$shell_log") || true
        if [[ $count == "$expected_count" ]]; then
            printf '%s\n' "$marker"
            return 0
        fi
        sleep 0.1
    done
    printf 'Expected check %s (%s occurrences)\n' "$marker" "$expected_count" >&2
    return 1
}

gdbus wait --session --timeout 10 org.gnome.Shell
wait_for_check 'GNOME Shell started at' 1
wait_for_state "$probe_uuid" INITIALIZED
gnome-extensions enable "$dock_uuid"
wait_for_state "$dock_uuid" ACTIVE

for cycle in 1 2; do
    printf 'Cycle %s\n' "$cycle"
    gnome-extensions enable "$probe_uuid"
    wait_for_state "$probe_uuid" ACTIVE
    wait_for_check 'DockFold slot test: slot survived redisplay and app-icon reset' "$cycle"
    wait_for_check 'DockFold slot test: slot allocated' "$cycle"
    gnome-extensions disable "$probe_uuid"
    wait_for_state "$probe_uuid" INACTIVE
    wait_for_check 'DockFold slot test: slot removed, stock icons and favorites intact' "$cycle"
done
SESSION
then
    printf 'Dock slot test passed. Logs: %s\n' "$test_dir"
else
    printf 'Dock slot test failed. Logs: %s\n' "$test_dir" >&2
    if [[ -f $test_dir/shell.log ]]; then
        grep -nE 'DockFold slot test:|JS ERROR|Extension .*:' "$test_dir/shell.log" >&2 || true
    fi
    tail -n 12 "$test_dir/bus.log" >&2
    exit 1
fi
