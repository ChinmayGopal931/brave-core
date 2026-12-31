# Copyright (c) 2026 The Brave Authors. All rights reserved.
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at https://mozilla.org/MPL/2.0/.
"""
Makes the folder that --wallet-shield-library-dir needs: builds the library and
downloads the files for the proofs.
"""

import argparse
import hashlib
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

sys.path.append(str(pathlib.Path(__file__).resolve().parents[2] / 'script'))

import deps

CRATE_DIR = pathlib.Path(__file__).resolve().parent

# What `base::GetNativeLibraryName("shield")` returns.
LIBRARY_NAMES = {
    'darwin': 'libshield.dylib',
    'linux': 'libshield.so',
    'win32': 'shield.dll',
}

# Published by 0xbow for its deployed verifiers.
CIRCUITS_URL = (
    'https://raw.githubusercontent.com/0xbow-io/privacy-pools-core/'
    '6f82c0b7ca0e8cfdbcb693cc15af35a457ab978a/packages/circuits/'
)

# The library only takes files with these hashes, see src/prove/mod.rs.
PROVING_FILES = {
    'trusted-setup/final-keys/withdraw.zkey': (
        '2a893b42174c813566e5c40c715a8b90cd49fc4ecf384e3a6024158c3d6de677'
    ),
    'build/withdraw/withdraw_js/withdraw.wasm': (
        '36cda22791def3d520a55c0fc808369cd5849532a75fab65686e666ed3d55c10'
    ),
    'trusted-setup/final-keys/commitment.zkey': (
        '494ae92d64098fda2a5649690ddc5821fcd7449ca5fe8ef99ee7447544d7e1f3'
    ),
    'build/commitment/commitment_js/commitment.wasm': (
        '254d2130607182fd6fd1aee67971526b13cfe178c88e360da96dce92663828d8'
    ),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output_dir', type=pathlib.Path)
    args = parser.parse_args()

    args.output_dir.mkdir(parents=True, exist_ok=True)
    build_library(args.output_dir)
    for path, sha256 in PROVING_FILES.items():
        destination = args.output_dir / pathlib.PurePosixPath(path).name
        if not has_sha256(destination, sha256):
            download(CIRCUITS_URL + path, sha256, destination)
    return 0


def build_library(output_dir):
    subprocess.check_call(
        ['cargo', 'build', '--release', '--locked'], cwd=CRATE_DIR
    )
    metadata = json.loads(
        subprocess.check_output(
            ['cargo', 'metadata', '--format-version=1', '--no-deps'],
            cwd=CRATE_DIR,
        )
    )
    name = LIBRARY_NAMES[sys.platform]
    destination = output_dir / name
    # macOS stops a program if a library that it uses changes in place.
    destination.unlink(missing_ok=True)
    shutil.copy(
        pathlib.Path(metadata['target_directory'], 'release', name), destination
    )


def has_sha256(path, sha256):
    return (
        path.exists()
        and hashlib.sha256(path.read_bytes()).hexdigest() == sha256
    )


def download(url, sha256, destination):
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_file = pathlib.Path(temp_dir, destination.name)
        with open(temp_file, 'wb') as f:
            deps.DownloadUrl(url, f)
        deps.VerifySHA256(temp_file, sha256, url)
        shutil.move(temp_file, destination)


if __name__ == '__main__':
    sys.exit(main())
