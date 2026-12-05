"""Install G4 Home on an already-rooted, compatible webOS TV.

Use a release bundle and its SHA256SUMS from the same trusted source.
This utility does not root a television.
"""
import argparse
import hashlib
import re
import shlex
import subprocess
import sys
from pathlib import Path

def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("tv", help="TV IPv4 address or hostname")
    p.add_argument("key", type=Path, help="Existing root SSH private-key path")
    p.add_argument("bundle", type=Path, help="g4home-X.Y.Z.tar.gz")
    p.add_argument("--check", action="store_true", help="Compatibility check only")
    p.add_argument("--set-home", action="store_true", help="Opt in to replacing the Home app")
    p.add_argument("--force", action="store_true", help="Override compatibility warnings (unsupported)")
    a = p.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]{0,252}", a.tv):
        p.error("Use an IPv4 address or hostname")
    if not a.key.is_file() or not a.bundle.is_file():
        p.error("SSH key or release bundle not found")
    name = a.bundle.name
    if not re.fullmatch(r"g4home-\d+\.\d+\.\d+\.tar\.gz", name):
        p.error("Unexpected release bundle filename")
    sums = a.bundle.parent / "SHA256SUMS"
    if not sums.is_file():
        p.error("SHA256SUMS must be next to the release bundle")
    expected = [line.split()[0] for line in sums.read_text(encoding="utf-8").splitlines()
                if len(line.split()) == 2 and line.split()[1] == name]
    if len(expected) != 1 or not re.fullmatch(r"[0-9a-fA-F]{64}", expected[0]) or digest(a.bundle) != expected[0].lower():
        p.error("Release bundle SHA-256 verification failed")
    base = name[:-7]
    target = "root@" + a.tv
    opts = ["-i", str(a.key), "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=10", "-o", "BatchMode=yes"]
    flags = [flag for flag, enabled in [("--check", a.check), ("--set-home", a.set_home), ("--force", a.force)] if enabled]
    subprocess.check_call(["scp"] + opts + [str(a.bundle), target + ":/tmp/" + name])
    cmd = "cd /tmp && rm -rf " + shlex.quote(base) + " && tar xzf " + shlex.quote(name)
    cmd += " && sh " + shlex.quote("/tmp/" + base + "/install.sh")
    if flags:
        cmd += " " + " ".join(flags)
    cmd += " </dev/null"
    return subprocess.call(["ssh"] + opts + [target, cmd])

if __name__ == "__main__":
    sys.exit(main())
