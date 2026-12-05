"""Verify the two G4 Home release artifacts without contacting a TV."""
import argparse
import hashlib
import io
import re
import tarfile
from pathlib import Path, PurePosixPath

def digest(data):
    return hashlib.sha256(data).hexdigest()

def checked_names(tar):
    names = set()
    for member in tar.getmembers():
        path = PurePosixPath(member.name)
        if path.is_absolute() or ".." in path.parts or "\\" in member.name:
            raise ValueError("Unsafe archive path")
        if not (member.isfile() or member.isdir()):
            raise ValueError("Unexpected archive entry type")
        name = str(path)
        if name in names:
            raise ValueError("Duplicate archive entry: " + name)
        names.add(name)
    return names

def read_member(tar, target):
    for member in tar.getmembers():
        if str(PurePosixPath(member.name)) == target and member.isfile():
            with tar.extractfile(member) as f:
                return f.read()
    raise ValueError("Missing file: " + target)

def ar_members(data):
    if not data.startswith(b"!<arch>\n"):
        raise ValueError("Invalid IPK ar header")
    i, out = 8, {}
    while i < len(data):
        header = data[i:i + 60]
        if len(header) != 60 or header[58:60] != b"\x60\n":
            raise ValueError("Invalid IPK member")
        name = header[:16].decode("ascii").strip().rstrip("/")
        size = int(header[48:58].decode("ascii").strip())
        i += 60
        if size < 0 or i + size > len(data) or name in out:
            raise ValueError("Invalid IPK member size or name")
        out[name] = data[i:i + size]
        i += size + size % 2
    if i != len(data) or set(out) != {"debian-binary", "control.tar.gz", "data.tar.gz"}:
        raise ValueError("Unexpected IPK contents")
    if out["debian-binary"].strip() != b"2.0":
        raise ValueError("Invalid package format")
    return out

def verify(folder):
    sums = {}
    for line in (folder / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
        fields = line.split()
        if len(fields) != 2 or not re.fullmatch(r"[a-fA-F0-9]{64}", fields[0]):
            raise ValueError("Invalid SHA256SUMS")
        checksum, name = fields
        if not re.fullmatch(r"(?:g4home-\d+\.\d+\.\d+\.tar\.gz|com\.g4dev\.home_\d+\.\d+\.\d+_all\.ipk)", name) or name in sums:
            raise ValueError("Unexpected manifest filename")
        sums[name] = checksum.lower()
    bundles = [name for name in sums if name.endswith(".tar.gz")]
    if len(bundles) != 1 or len(sums) != 2:
        raise ValueError("Expected exactly two artifacts")
    bundle = bundles[0]
    prefix = bundle[:-7]
    version = prefix[len("g4home-"):]
    ipk = "com.g4dev.home_" + version + "_all.ipk"
    if ipk not in sums:
        raise ValueError("Package versions do not match")
    for name, checksum in sums.items():
        if digest((folder / name).read_bytes()) != checksum:
            raise ValueError("SHA-256 mismatch: " + name)
    with tarfile.open(folder / bundle, "r:gz") as tar:
        names = checked_names(tar)
        if any(n != prefix and not n.startswith(prefix + "/") for n in names):
            raise ValueError("Unexpected bundle root")
        required = ["VERSION", "LICENSE", "NOTICE.md", "THIRD-PARTY.md", "install.sh",
                    "uninstall.sh", "restore-stable.sh", "app/appinfo.json",
                    "app/LICENSE", "app/fonts/OFL.txt", "service/service.js", ipk]
        for name in required:
            read_member(tar, prefix + "/" + name)
        if read_member(tar, prefix + "/VERSION").decode("utf-8").strip() != version:
            raise ValueError("Bundle VERSION mismatch")
        if digest(read_member(tar, prefix + "/" + ipk)) != sums[ipk]:
            raise ValueError("Embedded IPK mismatch")
    members = ar_members((folder / ipk).read_bytes())
    with tarfile.open(fileobj=io.BytesIO(members["control.tar.gz"]), mode="r:gz") as tar:
        checked_names(tar)
        control = read_member(tar, "control").decode("utf-8")
        if "Version: " + version + "\n" not in control:
            raise ValueError("IPK version mismatch")
    with tarfile.open(fileobj=io.BytesIO(members["data.tar.gz"]), mode="r:gz") as tar:
        checked_names(tar)
        app = "usr/palm/applications/com.g4dev.home/"
        for name in ["appinfo.json", "LICENSE", "NOTICE.md", "THIRD-PARTY.md", "fonts/OFL.txt"]:
            read_member(tar, app + name)
    print("Verified:", bundle, ipk, "— archive and checksums only")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", nargs="?", type=Path, default=Path("dist"))
    args = parser.parse_args()
    try:
        verify(args.folder)
    except (OSError, ValueError, tarfile.TarError) as exc:
        parser.exit(1, "Verification failed: " + str(exc) + "\n")
