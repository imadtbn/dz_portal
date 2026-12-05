#!/usr/bin/env python3
"""Compatibility entry point. Sitemap generation is owned only by rebuild_indexing_files.py."""
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[1]
runpy.run_path(str(ROOT / "scripts/rebuild_indexing_files.py"), run_name="__main__")
