#!/usr/bin/env python3
"""同步项目核心实现并生成 WorkBuddy 分发包；仅使用 Python 标准库。"""
from hashlib import sha256
from pathlib import Path
import json
import re
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "workbuddy-skills/overnight-hold"
SOURCE = ROOT / "dsh-overnight-hold/lib"
RUNTIME = ["strategy.js", "engine.js", "market.js", "market-tencent.js", "market-klineapi.js",
           "journal.js", "store.js", "database.js", "recommendations.js"]
DEFAULT_PROVIDER = "tencent"


def build():
    for name in RUNTIME:
        shutil.copyfile(SOURCE / name, SKILL / "scripts" / name)
    # WorkBuddy 分发包默认使用腾讯行情，独立于原 Harness 插件的默认配置。
    engine = SKILL / "scripts/engine.js"
    engine.write_text(engine.read_text(encoding="utf-8").replace(
        'market: { provider: "klineapi" }', f'market: {{ provider: "{DEFAULT_PROVIDER}" }}'), encoding="utf-8")
    config = (SOURCE / "config.js").read_text(encoding="utf-8")
    config = config[config.index("export function effectiveConfig"):].replace("  config = plainConfig(config);\n", "")
    config, replacements = re.subn(r'config\.market\?\.provider \?\? "[^"]+"',
                                  f'config.market?.provider ?? "{DEFAULT_PROVIDER}"', config)
    if replacements != 1:
        raise ValueError("无法设置 WorkBuddy 默认行情源，请检查项目配置函数")
    (SKILL / "scripts/config.mjs").write_text(
        '/* 由项目 effectiveConfig 生成；WorkBuddy 不依赖 Harness Schema。 */\n'
        'import { DEFAULT_PARAMS } from "./engine.js";\n'
        'import { strategyParams } from "./strategy.js";\n' + config, encoding="utf-8")

    definition = (SKILL / "SKILL.md").read_text(encoding="utf-8")
    match = re.match(r"\A---\n(.*?)\n---\n", definition, re.S)
    if not match:
        raise ValueError("SKILL.md 缺少 YAML frontmatter")
    header = match.group(1)
    for field in ["name", "display_name", "display_name_en", "description", "description_zh", "description_en", "version", "author"]:
        if not re.search(rf"^{field}:\s*\S", header, re.M):
            raise ValueError(f"缺少 WorkBuddy 必填字段：{field}")
    version = re.search(r"^version:\s*(\d+\.\d+\.\d+)\s*$", header, re.M).group(1)
    if re.search(r"^name:\s*(\S+)\s*$", header, re.M).group(1) != SKILL.name:
        raise ValueError("技能标识与目录不一致")
    for reference in re.findall(r"@(references/[a-zA-Z0-9_.-]+\.md)", definition):
        if not (SKILL / reference).is_file():
            raise ValueError(f"缺少引用：{reference}")

    allowed = {"SKILL.md", "scripts/package.json", "scripts/config.mjs", "scripts/overnight.mjs", "scripts/confirm-server.mjs",
               "references/strategy.md", "references/commands.md", "references/offline-data.md",
               "templates/config.json", "templates/offline-example.json"}
    allowed.update(f"scripts/{name}" for name in RUNTIME)
    # 平台仅允许技能根目录下的一层子目录，文件可放根目录或该层子目录。
    for path in SKILL.rglob("*"):
        relative = path.relative_to(SKILL)
        if path.is_dir() and len(relative.parts) > 1 or path.is_file() and len(relative.parts) > 2:
            raise ValueError(f"目录层级超限：{relative}；仅支持根目录/二级目录/文件")
    files = {path.relative_to(SKILL).as_posix(): path for path in SKILL.rglob("*") if path.is_file() and path.name != ".DS_Store"}
    if set(files) != allowed or any(path.is_symlink() for path in files.values()):
        raise ValueError(f"分发文件与白名单不一致：{sorted(set(files) ^ allowed)}")
    for name, path in files.items():
        if path.suffix == ".json":
            json.loads(path.read_text(encoding="utf-8"))
        if path.suffix in {".mjs", ".js"} and re.search(r'from\s+["\']@deepseek', path.read_text(encoding="utf-8")):
            raise ValueError(f"存在未移除的宿主依赖：{name}")

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    archive = output / f"workbuddy-{SKILL.name}-{version}.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
        for name in sorted(files):
            info = zipfile.ZipInfo(f"{SKILL.name}/{name}", date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            package.writestr(info, files[name].read_bytes())
    with zipfile.ZipFile(archive) as package:
        if package.testzip() is not None:
            raise ValueError("ZIP 校验失败")
        if any(len(Path(name).parts) > 3 for name in package.namelist()):
            raise ValueError("ZIP 目录层级超限")
    checksum = sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix(".zip.sha256").write_text(f"{checksum}  {archive.name}\n", encoding="utf-8")
    print(f"{archive}\n{len(files)} 个文件，{archive.stat().st_size} 字节\nSHA256 {checksum}")


if __name__ == "__main__":
    build()
