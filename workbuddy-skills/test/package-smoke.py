#!/usr/bin/env python3
"""从ZIP独立解压运行，防止开发目录依赖和路径别名造成分发失败。"""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import json
import subprocess
import zipfile

root = Path(__file__).resolve().parents[2]
archive = root / "dist/workbuddy-overnight-hold-1.0.2.zip"
with TemporaryDirectory(prefix="workbuddy-package-check-") as temporary:
    folder = Path(temporary)
    with zipfile.ZipFile(archive) as package:
        assert package.testzip() is None
        assert all(name.startswith("overnight-hold/") for name in package.namelist())
        assert all(len(Path(name).parts) <= 3 for name in package.namelist()), "超出根目录/二级目录/文件层级"
        assert not any("/runtime/" in name for name in package.namelist())
        assert not any(part in [".env", "node_modules", ".git", ".DS_Store"]
                       for name in package.namelist() for part in name.split("/"))
        package.extractall(folder)
    skill = folder / "overnight-hold"
    script = skill / "scripts/overnight.mjs"
    workspace = folder / "user-workspace"
    workspace.mkdir()

    def run(*args):
        result = subprocess.run(["node", str(script), *args, "--workspace", str(workspace)],
                                capture_output=True, text=True, check=True)
        assert result.stdout.strip(), f"CLI没有输出：{args}"
        return json.loads(result.stdout)

    doctor = run("doctor")
    assert doctor["supportedNode"] and doctor["sqlite"]
    assert doctor["provider"] == "tencent" and doctor["ready"]
    strategy = run("strategy")
    assert strategy["config"]["market"]["provider"] == "tencent"
    screen = run("screen", "--input", str(skill / "templates/offline-example.json"))
    assert screen["tradeDate"] == "2026-12-10" and screen["top"][0]["score"] == 100
    plan = run("plan", "--trade-date", screen["tradeDate"])
    assert len(plan["allocation"]) == 3
    assert plan["cashLeft"] >= plan["capital"] * 0.2
    history = run("history")
    assert history["records"][0]["id"] == screen["recommendationId"]
    account = run("simulation", "--action", "account")
    assert account["cash"] == 100000 and account["positions"] == []
    print("ZIP独立解压验证通过：doctor、离线筛选、计划、历史、模拟账户")
    print("候选评分：" + str([(pick["code"], pick["score"]) for pick in screen["top"]]))
checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
assert archive.with_suffix(".zip.sha256").read_text().split()[0] == checksum
print("ZIP CRC与SHA256校验通过")
