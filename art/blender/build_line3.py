"""Build the Line 3 shed GLB and manifest. Run with headless Blender (see art/build.ps1).

Task 2.1 implements only argument parsing and --selftest. The full build arrives in task 2.2.
"""

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import geom  # noqa: E402


def script_args() -> list[str]:
    """Arguments after the `--` separator that Blender passes through to the script."""
    argv = sys.argv
    return argv[argv.index("--") + 1 :] if "--" in argv else []


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Build public/models/line3.glb")
    parser.add_argument("--selftest", action="store_true", help="run the geometry checks and exit")
    args = parser.parse_args(argv)
    if args.selftest:
        count = geom.selftest()
        print(f"[geom] selftest ok ({count} checks)")
        return 0
    parser.error("nothing to do; pass --selftest (the full build arrives in task 2.2)")
    return 2


if __name__ == "__main__":
    sys.exit(main(script_args()))
