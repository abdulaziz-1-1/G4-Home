# Build from source

The project uses HTML, CSS and JavaScript for the launcher, Node.js for the TV service and Python's standard library for packaging. No package download or paid build service is needed for the release build.

## Local release build

From the root of a clean checkout, with Python 3 installed:

```sh
python tools/build_release.py 2.1.1
python tools/verify_release.py dist
```

Outputs in dist/:

- g4home-2.1.1.tar.gz — complete installer bundle.
- com.g4dev.home_2.1.1_all.ipk — launcher package.
- SHA256SUMS — integrity manifest for both packages.

The builder copies the project notices into the full bundle and the app package, including the bundled font license. The verifier checks hashes, archive layout, required files, the embedded IPK and license notices. Passing archive checks is not a television compatibility or runtime test.

## Development

Use the source directories listed in [ARCHITECTURE.md](ARCHITECTURE.md). Preserve compatibility with the target WebAppMgr and Node versions. Keep runtime changes small; do not require a new dependency when the existing platform provides the functionality.

Use LF endings for shell scripts. Update the version consistently in appinfo.json, service.js and CHANGELOG.md when changing the application version. Build and verify locally before attempting an installation.

## Release acceptance

Check the generated archive, then use the compatibility-only installer on a supported test device. Test an update and an explicit stock Home return, and verify that media and settings survive. Capture demonstration screenshots only with nonpersonal sample data. Do not publish a build as hardware-tested when only a local build or browser preview has been performed.
