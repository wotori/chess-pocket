from pathlib import Path
import sys
Import("env")
sys.path.insert(0, str(Path(env.subst("$PROJECT_DIR")) / "tools"))
from catalog import generate
folder = Path(env.subst("$BUILD_DIR")) / "generated"
folder.mkdir(parents=True, exist_ok=True)
target = folder / "catalog.inc"
if not target.exists() or any(p.stat().st_mtime > target.stat().st_mtime for p in
    [Path("tools/catalog.py"), Path("../../data/archive.sqlite.gz")]):
    generate(target)
env.Append(CPPPATH=[str(folder.absolute())])
