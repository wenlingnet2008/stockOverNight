#!/usr/bin/env python3
"""Run the offline one-minute portfolio study and all comparisons."""
import argparse
from pathlib import Path
import subprocess

def backtest():
    parser = argparse.ArgumentParser(description="用本地 KLineAPI 缓存执行 V2 隔夜回测与参数对照")
    parser.add_argument("--pilot", metavar="YYYY-MM-DD", help="试跑起始日，结果写在缓存的 test 子目录")
    args = parser.parse_args()
    base = Path(__file__).resolve().parent / "research"
    subprocess.run(["node", str(base / "run.mjs")] + (["--pilot", args.pilot] if args.pilot else []), check=True)
    subprocess.run(["node", str(base / "report.mjs")] + (["--pilot"] if args.pilot else []), check=True)

if __name__ == "__main__":
    backtest()
