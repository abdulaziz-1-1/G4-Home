# Build

Requirements: Python 3 for packaging and Node.js 18+ for local tests. Packaging uses Python's standard library and requires no package downloads.

From the repository root:

```sh
node tools/qa/preload_boot_sim.js
node --test tools/qa/launcher.test.cjs
python tools/build_release.py 2.2.0
python tools/verify_release.py dist
```

The build writes:

- `dist/g4home-2.2.0.tar.gz`: full installer bundle.
- `dist/com.g4dev.home_2.2.0_all.ipk`: launcher package.
- `dist/SHA256SUMS`: hashes for both artifacts.

License notices are included in the bundle and IPK. The verifier checks hashes, archive paths, required files and the embedded IPK.

Archive verification does not test the installer or TV runtime. The hardware checks are listed in [TESTING.md](TESTING.md).
