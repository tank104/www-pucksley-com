"""Keep the PC awake while a render is writing files: no sleep, and on Linux no lock screen either. The
full-quality render takes all night, and the PC would otherwise sleep or lock long before it is done.

  python keep_awake.py "$HOME/renders/pucksley/film1/out/film*hd*"

It holds the PC awake for as long as something matching the pattern has changed in the last twenty minutes: a
folder that got a new frame, the log. Then it ends by itself and the PC's own idle and sleep timers apply again.
Nothing to switch back.

  Windows  SetThreadExecutionState keeps the PC from sleeping (the screen may still turn off).
  Linux    a systemd inhibitor lock on idle and sleep (systemd-inhibit, shown in `systemd-inhibit --list`), so the
           PC neither suspends nor locks its screen; Omarchy's hypridle honours it. The lock goes when this ends,
           however it ends: by itself, Ctrl-C, an error, or killed. Without systemd-inhibit it says so once and
           just waits.
"""
import glob
import os
import shutil
import signal
import subprocess
import sys
import time


def hold():
    """Keep the PC awake for as long as this process runs. Returns the lock to let go of, if there is one."""
    if os.name == 'nt':
        import ctypes
        ES_CONTINUOUS, ES_SYSTEM_REQUIRED = 0x80000000, 0x00000001
        ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED)       # lasts as long as this process does
        return None
    if not shutil.which('systemd-inhibit'):
        print('keep_awake: no systemd-inhibit here, so nothing stops the PC sleeping or locking', file=sys.stderr)
        return None
    # The lock lasts as long as the command it runs. tail --pid ends when this process does, so the lock goes
    # even if this is killed outright; the finally below lets go of it sooner.
    lock = subprocess.Popen(['systemd-inhibit', '--what=idle:sleep', '--who=' + os.path.basename(__file__),
                             '--why=Rendering film', '--mode=block', 'tail', f'--pid={os.getpid()}', '-f', '/dev/null'])
    time.sleep(1)
    if lock.poll() is not None:                     # refused (no logind, or not allowed): carry on without it
        print(f'keep_awake: systemd-inhibit stopped (exit {lock.returncode}), so nothing stops the PC sleeping or locking', file=sys.stderr)
        return None
    return lock


def stop(*_):
    sys.exit(0)                                     # so the finally runs on a kill or a closed terminal too


if __name__ == '__main__':
    for sig in (signal.SIGTERM, getattr(signal, 'SIGHUP', None)):
        if sig:
            signal.signal(sig, stop)
    lock = hold()
    try:
        last = time.time()
        while time.time() - last < 20 * 60:
            time.sleep(30)
            last = max(last, max((os.path.getmtime(p) for p in glob.glob(sys.argv[1])), default=0))
    except KeyboardInterrupt:
        pass
    finally:
        if lock:
            lock.terminate()
            try:
                lock.wait(5)
            except subprocess.TimeoutExpired:
                lock.kill()
