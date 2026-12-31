"""Runs the notebook in a scratch folder with only the prepared data file next to it, then collects its outputs."""
import os, shutil, sys, asyncio, nbformat
from nbclient import NotebookClient
if sys.platform == "win32": asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
os.environ["LONGWAIT_DATA"] = os.path.abspath("tests/petfinder_fixture" if "--fixture" in sys.argv else "data/kaggle-official")
w = "build/dry" if "--dry" in sys.argv else "build/fx" if "--fixture" in sys.argv else "build/nb"; shutil.rmtree(w, ignore_errors=True); os.makedirs(w + "/data")
if "--api" not in sys.argv: shutil.copy("data/austin_episodes.csv.gz", w + "/data")
nb = nbformat.read("notebook/long-wait-fund.ipynb", 4)
NotebookClient(nb, timeout=900, resources={"metadata": {"path": w}}).execute()
if not {"--fixture", "--dry"} & set(sys.argv):
    nbformat.write(nb, "notebook/long-wait-fund.ipynb")
    for f in ("model.json", "metrics.json"): shutil.copy(f"{w}/{f}", f"site/{f}")
    shutil.copy(f"{w}/fixtures.json", "tests/fixtures.json"); shutil.copy(f"{w}/fig_errors.png", "reports/")
for c in nb.cells:
    for o in c.get("outputs", []):
        print(o.get("text") or o.get("data", {}).get("text/plain", ""))
