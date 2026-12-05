"""Build the G4 Home release bundle.

  py tools\\build_release.py 2.0.0
Outputs in dist/:
  g4home-<ver>.tar.gz          installer bundle (app, service, LS2 registration, boot hooks, install/uninstall/restore)
  com.g4dev.home_<ver>_all.ipk the launcher app as a webOS IPK (used by install.sh on a TV without G4 Home)
  SHA256SUMS
"""
import hashlib, io, json, os, re, shutil, sys, tarfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = os.path.join(ROOT, 'g4dev')
VER = sys.argv[1] if len(sys.argv) > 1 else ''
if not re.fullmatch(r'\d+\.\d+\.\d+', VER):
    sys.exit('Usage: python tools/build_release.py <major.minor.patch>')
DIST = os.path.join(ROOT, 'dist')
NAME = 'g4home-' + VER
STAGE = os.path.join(DIST, NAME)
SKIP = ('__pycache__', '.pyc', '.part', '.log', 'register.sh')  # register.sh: legacy manual helper, superseded by install.sh


def copytree(src, dst):
    shutil.copytree(src, dst, ignore=lambda d, names: [n for n in names if n.endswith(SKIP) or n in SKIP])


def ar(members):
    out = bytearray(b'!<arch>\n')
    for name, data in members:
        hdr = (name.ljust(16) + str(int(time.time())).ljust(12) + '0'.ljust(6) + '0'.ljust(6) + '100644'.ljust(8) + str(len(data)).ljust(10) + '`\n').encode()
        out += hdr + data + (b'\n' if len(data) % 2 else b'')
    return bytes(out)


def targz(entries):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w:gz', format=tarfile.GNU_FORMAT) as t:
        for name, data, mode in entries:
            ti = tarfile.TarInfo('./' + name); ti.size = len(data); ti.mode = mode; ti.mtime = int(time.time())
            t.addfile(ti, io.BytesIO(data))
    return buf.getvalue()


def build_ipk(app_src, out):
    appinfo = json.load(open(os.path.join(app_src, 'appinfo.json'), encoding='utf-8'))
    app_id = appinfo['id']
    data = []
    for root, dirs, files in os.walk(app_src):
        dirs[:] = [d for d in dirs if d not in SKIP]
        for f in files:
            p = os.path.join(root, f)
            rel = os.path.relpath(p, app_src).replace(os.sep, '/')
            data.append(('usr/palm/applications/%s/%s' % (app_id, rel), open(p, 'rb').read(), 0o644))
    data.append(('usr/palm/packages/%s/packageinfo.json' % app_id, json.dumps({'id': app_id, 'version': VER, 'app': app_id}, indent=2).encode(), 0o644))
    control = ('Package: %s\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: all\nInstalled-Size: %d\n'
               'Maintainer: G4 Home\nDescription: G4 Home launcher for LG webOS TV\nwebOS-Package-Format-Version: 2\nwebOS-Packager-Version: g4-build\n'
               % (app_id, VER, sum(len(d[1]) for d in data))).encode()
    open(out, 'wb').write(ar([('debian-binary', b'2.0\n'), ('control.tar.gz', targz([('control', control, 0o644)])), ('data.tar.gz', targz(data))]))
    return app_id


def main():
    if os.path.isdir(STAGE):
        shutil.rmtree(STAGE)
    os.makedirs(STAGE)
    # app (version stamped)
    copytree(os.path.join(G, 'launcher', 'src'), os.path.join(STAGE, 'app'))
    for notice in ['LICENSE', 'NOTICE.md', 'THIRD-PARTY.md']:
        shutil.copyfile(os.path.join(ROOT, notice), os.path.join(STAGE, notice))
        shutil.copyfile(os.path.join(ROOT, notice), os.path.join(STAGE, 'app', notice))
    ai = os.path.join(STAGE, 'app', 'appinfo.json')
    a = json.load(open(ai, encoding='utf-8')); a['version'] = VER
    open(ai, 'w', encoding='utf-8', newline='\n').write(json.dumps(a, ensure_ascii=False, indent=2) + '\n')
    # service
    os.makedirs(os.path.join(STAGE, 'service'))
    for x in ['service.js', 'run-direct.sh', 'services.json', 'package.json']:
        shutil.copy(os.path.join(G, 'service', x), os.path.join(STAGE, 'service', x))
    for d in ['lib', 'web']:
        copytree(os.path.join(G, 'service', d), os.path.join(STAGE, 'service', d))
    copytree(os.path.join(G, 'register'), os.path.join(STAGE, 'register'))
    copytree(os.path.join(G, 'scripts', 'init.d'), os.path.join(STAGE, 'init.d'))
    for f in ['install.sh', 'uninstall.sh']:
        shutil.copy(os.path.join(G, 'install', f), STAGE)
    shutil.copy(os.path.join(G, 'scripts', 'restore-stable.sh'), STAGE)
    open(os.path.join(STAGE, 'VERSION'), 'w', newline='\n').write(VER + '\n')
    ipk = os.path.join(STAGE, 'com.g4dev.home_%s_all.ipk' % VER)
    build_ipk(os.path.join(STAGE, 'app'), ipk)
    shutil.copy(ipk, DIST)
    # tarball (exec bits for scripts)
    tgz = os.path.join(DIST, NAME + '.tar.gz')
    with tarfile.open(tgz, 'w:gz', format=tarfile.GNU_FORMAT) as t:
        def filt(ti):
            if ti.isfile() and (ti.name.endswith('.sh') or '/init.d/' in ti.name):
                ti.mode = 0o755
            elif ti.isfile():
                ti.mode = 0o644
            ti.uid = ti.gid = 0; ti.uname = ti.gname = 'root'
            return ti
        t.add(STAGE, arcname=NAME, filter=filt)
    sums = []
    for f in [NAME + '.tar.gz', 'com.g4dev.home_%s_all.ipk' % VER]:
        h = hashlib.sha256(open(os.path.join(DIST, f), 'rb').read()).hexdigest()
        sums.append('%s  %s' % (h, f))
    open(os.path.join(DIST, 'SHA256SUMS'), 'w', newline='\n').write('\n'.join(sums) + '\n')
    for s in sums:
        print(s, os.path.getsize(os.path.join(DIST, s.split('  ')[1])), 'bytes')


if __name__ == '__main__':
    main()
