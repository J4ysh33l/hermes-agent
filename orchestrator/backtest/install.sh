#!/usr/bin/env bash
# The backtester's one-time setup on the server (rerun after updating the repo: it refreshes the engine).
#   sudo HERMES_USER=<the user Hermes runs as> orchestrator/backtest/install.sh            # set up
#   sudo orchestrator/backtest/install.sh --selftest                                       # prove the sandbox holds
# Creates: the system user hermes-bt (runs AI code; no login, no home), /opt/hermes-backtest/{venv,lib},
# /var/lib/hermes-backtest/{data,jobs} (owned by Hermes' user), /usr/local/sbin/hermes-backtest-run (the
# sandbox, root-owned) and one sudoers line letting Hermes' user run exactly that. See README.md.
set -euo pipefail

REPO_ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
HERE="$REPO_ROOT/orchestrator/backtest"
OPT=/opt/hermes-backtest
VAR=/var/lib/hermes-backtest
WRAPPER=/usr/local/sbin/hermes-backtest-run

[ "$(id -u)" -eq 0 ] || { echo "run it with sudo"; exit 1; }

selftest() {
  echo "sandbox self-test (each line must say BLOCKED):"
  out="$("$WRAPPER" selftest 60)"
  echo "$out"
  if echo "$out" | grep -q OPEN; then echo "SELFTEST FAILED: the sandbox leaks"; exit 1; fi
  echo "SELFTEST PASSED"
}
if [ "${1:-}" = "--selftest" ]; then selftest; exit 0; fi

HERMES_USER="${HERMES_USER:-${SUDO_USER:-}}"
[ -n "$HERMES_USER" ] && [ "$HERMES_USER" != root ] || { echo "say which user Hermes runs as: sudo HERMES_USER=<user> $0"; exit 1; }
USER_HOME="$(getent passwd "$HERMES_USER" | cut -d: -f6)"
HERMES_HOME="${HERMES_HOME:-$USER_HOME/.hermes}"
command -v systemd-run >/dev/null || { echo "systemd-run is missing: the sandbox needs systemd"; exit 1; }

id -u hermes-bt >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin hermes-bt
echo "user    hermes-bt (runs AI-written strategies)"

install -d -m 0755 -o root -g root "$OPT" "$VAR"
install -d -m 0755 -o "$HERMES_USER" -g "$HERMES_USER" "$VAR/data" "$VAR/jobs"
if [ ! -x "$OPT/venv/bin/python" ]; then python3 -m venv "$OPT/venv"; fi
"$OPT/venv/bin/pip" install -q --upgrade pip
"$OPT/venv/bin/pip" install -q -r "$HERE/requirements.txt"
echo "venv    $OPT/venv ($("$OPT/venv/bin/python" -c 'import pandas, numpy; print("pandas", pandas.__version__, "numpy", numpy.__version__)'))"

(cd "$REPO_ROOT" && python3 -c "import sys; sys.path.insert(0, '.'); from orchestrator.backtest.sandbox import install_lib; install_lib(__import__('pathlib').Path('$OPT/lib'))")
chown -R root:root "$OPT/lib" && chmod -R a+rX,go-w "$OPT/lib"
echo "engine  $OPT/lib (btengine + run_job.py, run_data.py, probe.py)"

(cd "$REPO_ROOT" && python3 -c "import sys; sys.path.insert(0, '.'); from orchestrator.backtest.sandbox import WRAPPER_SCRIPT; print(WRAPPER_SCRIPT, end='')") > "$WRAPPER.tmp"
install -m 0755 -o root -g root "$WRAPPER.tmp" "$WRAPPER" && rm -f "$WRAPPER.tmp"
echo "sandbox $WRAPPER"

echo "$HERMES_USER ALL=(root) NOPASSWD: $WRAPPER" > /etc/sudoers.d/hermes-backtest.tmp
chmod 0440 /etc/sudoers.d/hermes-backtest.tmp
visudo -cf /etc/sudoers.d/hermes-backtest.tmp >/dev/null && mv /etc/sudoers.d/hermes-backtest.tmp /etc/sudoers.d/hermes-backtest
echo "sudoers $HERMES_USER may run $WRAPPER (nothing else)"

install -d -m 0755 -o "$HERMES_USER" -g "$HERMES_USER" "$HERMES_HOME/scripts"
for job in run capture momentum; do
  name=backtest; [ "$job" = capture ] && name=backtest_capture; [ "$job" = momentum ] && name=backtest_momentum
  sed -e "s|@REPO_ROOT@|$REPO_ROOT|" -e "s|@COMMAND@|$job|" "$HERE/launcher.py.template" > "$HERMES_HOME/scripts/$name.py"
  chown "$HERMES_USER:$HERMES_USER" "$HERMES_HOME/scripts/$name.py"
done
echo "wrote   $HERMES_HOME/scripts/backtest.py, backtest_capture.py and backtest_momentum.py"

selftest

cat <<NEXT

Next (as $HERMES_USER, once):
  hermes cron create "*/2 * * * *" --timezone Asia/Kolkata --no-agent --script backtest.py --deliver telegram --name backtest
  hermes cron create "20 16 * * 1-5" --timezone Asia/Kolkata --no-agent --script backtest_capture.py --deliver telegram --name backtest-capture
  hermes cron create "40 8 * * 1-5" --timezone Asia/Kolkata --no-agent --script backtest_momentum.py --deliver telegram --name backtest-momentum
Fyers (free, for data after Aug 2026): FYERS_APP_ID, FYERS_SECRET_ID, FYERS_PIN in $HERMES_HOME/.env, then /backtest fyers login.
NEXT
