"""Build once, then verify disk, payload and every archive entry. Python 3.13."""
from pathlib import Path
from hashlib import file_digest
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from shutil import copyfileobj
import json
import subprocess
import sys


def sha(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def tree(root):
    files = {}
    for p in sorted(root.rglob("*")):
        assert not p.is_symlink() and not p.is_junction(), p
        if p.is_file():
            files[p.relative_to(root).as_posix()] = p
    return files


assert __debug__, "Run with checks enabled"
assert sys.argv[1:] in (["build"], ["verify"])
manifest = Path("release/current-candidate.json")
prior = json.loads(subprocess.check_output(["git", "show", "29fcc19:" + str(manifest.as_posix())]))
stage = "c-42"
root = Path(".crystal-local/m7/package-c-42")
payload = root.parent / "payload-c-42.json"
archive = Path(prior["archive"].replace("c-41", stage))
notices = tree(Path(".crystal-local/jcode-lab/notices"))
files = tree(root)
inventory = json.loads(payload.read_bytes())
assert files.keys() == inventory.keys()
for name, file in files.items():
    assert sha(file) == inventory[name], name
for component, field in [("job.exe", "job"), ("runtime/bridge.exe", "bridge"), ("runtime/jcode.exe", "jcode")]:
    assert inventory["resources/app/extensions/crystal-foundation/jcode/" + component] == prior[field+"Sha256"]
old = Path(prior["archive"])
assert sha(old) == prior["archiveSha256"]
with ZipFile(old) as z:
    expected = {n for n in z.namelist() if n.startswith("Crystal/ThirdParty/")}
    assert expected == {"Crystal/ThirdParty/"+k for k in notices} and len(notices) == 7
    for k, f in notices.items():
        with z.open("Crystal/ThirdParty/"+k) as stream:
            assert file_digest(stream,"sha256").hexdigest() == sha(f), k
sources = {"Crystal/"+k:v for k,v in files.items()}
sources.update({"Crystal/ThirdParty/"+k:v for k,v in notices.items()})
assert len(sources) == len(files)+7
assert len(set(n.casefold() for n in sources)) == len(sources)
if sys.argv[1] == "build":
    assert not archive.exists()
    # Some vendored files predate the DOS epoch. Use fixed ZIP metadata for all files.
    partial = archive.with_suffix(".zip.partial")
    with ZipFile(partial, "x", ZIP_DEFLATED, compresslevel=5) as z:
        for name, file in sources.items():
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            entry.compress_level = 5
            with file.open("rb") as src, z.open(entry, "w") as dst:
                copyfileobj(src, dst, 1024*1024)
    partial.rename(archive)
with ZipFile(archive) as z:
    assert sorted(z.namelist()) == sorted(sources)
    for name, file in sources.items():
        with z.open(name) as stream:
            assert file_digest(stream,"sha256").hexdigest() == sha(file), name
result = dict(prior, stage=stage, baseline="c-41", rollback="c-40",
              preservedRollbacks=["c-41", "c-40", "c-39"],
              executable=(root/"Crystal.exe").as_posix(), executableSha256=sha(root/"Crystal.exe"),
              inventory=payload.as_posix(), inventorySha256=sha(payload),
              archive=archive.as_posix(), archiveSha256=sha(archive),
              files=len(files), zipEntries=len(sources), report="C42_REMEDIATION.md",
              status="Pending manual live acceptance and independent audit")
if sys.argv[1] == "build":
    manifest.write_bytes((json.dumps(result, indent=2)+"\n").encode())
assert json.loads(manifest.read_bytes()) == result
print(json.dumps(result,indent=2))
