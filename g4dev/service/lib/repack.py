#!/usr/bin/env python3
"""Re-ID a webOS app IPK so it installs side by side with a built-in app of the same id.

usage: python3 -I repack.py IN.ipk OUT.ipk NEW_ID [TITLE]

Only app packages (usr/palm/applications + usr/palm/packages) are supported; packages
that ship services are refused. System-integration keys that would hijack the
built-in app (DIAL cast name, voice/search routing, quick start) are removed.
"""
import io, json, sys, tarfile

STRIP_KEYS = ['dialAppName', 'supportQueryRouting', 'inAppVoiceIntent', 'inAppSearchParams',
              'supportQuickStart', 'wolwowlan', 'supportGIP', 'trustLevel', 'privilegedJail']


def ar_read(path):
    data = open(path, 'rb').read()
    if data[:8] != b'!<arch>\n':
        raise SystemExit('not an ar archive')
    off, out = 8, []
    while off + 60 <= len(data):
        hdr = data[off:off + 60]
        size = int(hdr[48:58].decode().strip())
        out.append([hdr, data[off + 60:off + 60 + size]])
        off += 60 + size + (size % 2)
    return out


def ar_write(path, members):
    buf = bytearray(b'!<arch>\n')
    for hdr, body in members:
        h = bytearray(hdr)
        h[48:58] = str(len(body)).ljust(10).encode()
        buf += h + body
        if len(body) % 2:
            buf += b'\n'
    open(path, 'wb').write(bytes(buf))


def name_of(hdr):
    return hdr[:16].decode().strip().rstrip('/')


def rewrite_tar(blob, fn):
    src = tarfile.open(fileobj=io.BytesIO(blob), mode='r:gz')
    out = io.BytesIO()
    dst = tarfile.open(fileobj=out, mode='w:gz', format=tarfile.GNU_FORMAT)
    for m in src.getmembers():
        data = src.extractfile(m).read() if m.isfile() else None
        m2, data2 = fn(m, data)
        if m2 is None:
            continue
        if data2 is not None:
            m2.size = len(data2)
            dst.addfile(m2, io.BytesIO(data2))
        else:
            dst.addfile(m2)
    dst.close()
    return out.getvalue()


def main():
    src, out, new_id = sys.argv[1], sys.argv[2], sys.argv[3]
    title = sys.argv[4] if len(sys.argv) > 4 else None
    members = ar_read(src)
    old_id = None

    def fix_data(m, data):
        nonlocal old_id
        parts = m.name.lstrip('./').split('/')
        if len(parts) >= 3 and parts[0] == 'usr' and parts[1] == 'palm' and parts[2] == 'services':
            raise SystemExit('package ships a service: refusing to re-id')
        if len(parts) >= 4 and parts[:3] in (['usr', 'palm', 'applications'], ['usr', 'palm', 'packages']):
            old_id = old_id or parts[3]
            if parts[3] == old_id:
                parts[3] = new_id
            m.name = ('./' if m.name.startswith('./') else '') + '/'.join(parts)
        if data is not None and parts[-1] in ('appinfo.json', 'packageinfo.json'):
            j = json.loads(data.decode('utf-8'))
            j['id'] = new_id
            if 'app' in j:
                j['app'] = new_id
            if parts[-1] == 'appinfo.json':
                for k in STRIP_KEYS:
                    j.pop(k, None)
                if title:
                    j['title'] = title
            data = (json.dumps(j, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
        return m, data

    def fix_control(m, data):
        if data is not None and m.name.lstrip('./') == 'control':
            lines = [('Package: ' + new_id) if l.startswith('Package:') else l for l in data.decode('utf-8').split('\n')]
            data = '\n'.join(lines).encode('utf-8')
        return m, data

    for mem in members:
        n = name_of(mem[0])
        if n == 'data.tar.gz':
            mem[1] = rewrite_tar(mem[1], fix_data)
    if not old_id:
        raise SystemExit('no application found in package')
    for mem in members:
        if name_of(mem[0]) == 'control.tar.gz':
            mem[1] = rewrite_tar(mem[1], fix_control)
    ar_write(out, members)
    print(json.dumps({'ok': True, 'from': old_id, 'to': new_id}))


if __name__ == '__main__':
    main()
