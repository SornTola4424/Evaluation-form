#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import sys
from pathlib import Path

# Auto-detect local virtualenv and re-exec if running with global Python
BASE_DIR = Path(__file__).resolve().parent
venv_py_win = BASE_DIR / "venv" / "Scripts" / "python.exe"
venv_py_nix = BASE_DIR / "venv" / "bin" / "python"

if venv_py_win.exists() and Path(sys.executable).resolve() != venv_py_win.resolve():
    import subprocess
    sys.exit(subprocess.call([str(venv_py_win), str(Path(__file__).resolve())] + sys.argv[1:]))
elif venv_py_nix.exists() and Path(sys.executable).resolve() != venv_py_nix.resolve():
    import subprocess
    sys.exit(subprocess.call([str(venv_py_nix), str(Path(__file__).resolve())] + sys.argv[1:]))

def main():
    """Run administrative tasks."""
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
