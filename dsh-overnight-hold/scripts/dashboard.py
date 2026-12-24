#!/usr/bin/env python3
"""Refresh the local study dashboard from replay.json. No network or API key required."""
import argparse
from pathlib import Path
import subprocess

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="从现有结果刷新 HTML、Markdown 和 CSV")
    parser.add_argument("--pilot", action="store_true", help="只刷新试跑报告")
    args = parser.parse_args()
    script = Path(__file__).resolve().parent / "research" / "report.mjs"
    subprocess.run(["node", str(script)] + (["--pilot"] if args.pilot else []), check=True)
