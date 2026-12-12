# WorkBuddy 隔夜持股技能

技能源码位于 `overnight-hold/`，分发包为项目根目录 `dist/workbuddy-overnight-hold-1.0.2.zip`。结构与元数据按 [WorkBuddy 官方技能规范](https://open.workbuddy.cn/docs/skill) 编写。ZIP 以 `overnight-hold/` 为唯一根目录，内含 `SKILL.md`、参考资料、独立 Node 脚本和模板。所有资源仅放在 `scripts/`、`references/`、`templates/` 的直接子文件中，满足平台“根目录/二级目录/文件”的层级限制。

在 WorkBuddy 开放平台创建技能并提交该 ZIP，安装后可通过对话调用。运行环境需要 Bash、Node.js 22.19+（22系列）或24+及 `node:sqlite`。生产执行无需 Python、npm 安装或 DeepSeek Harness。发布者可按实际合作方名称调整 `SKILL.md` 中的 `author`，当前使用项目名 `stockOverNight`。

保留的项目能力：KLineAPI/腾讯行情、尾盘八步评分、离线复盘、含费用的整手计划、推荐历史、SQLite 模拟账户、T+1 与 FIFO 盈亏、真实成交日志。原 Harness 侧边栏和原生聊天卡不是本技能的一部分；模拟确认使用仅监听本机随机端口的短期网页，需用户在运行脚本的同一电脑亲自点击。远程或无浏览器环境可准备、复核、取消订单，不能完成该网页确认。

首次在工作区使用时，运行技能的 `doctor` 和 `strategy`。默认行情源为腾讯财经，无需密钥；用户明确切换 KLineAPI 时，从运行环境 `KLINEAPI_KEY` 或 `KLINEAPI_KEY_FILE` 获取密钥。状态保存在指定工作区 `.overnight-hold/`，分发包不包含工作区记录、账户、密钥或本机路径。模板中的离线行情是虚构历史样例。

本地可验证：

```bash
node workbuddy-skills/overnight-hold/scripts/overnight.mjs doctor --workspace /tmp/workbuddy-overnight-demo
node workbuddy-skills/overnight-hold/scripts/overnight.mjs screen --workspace /tmp/workbuddy-overnight-demo --input "$PWD/workbuddy-skills/overnight-hold/templates/offline-example.json" --no-persist
node --test workbuddy-skills/test/overnight.test.mjs
python3 workbuddy-skills/build.py
python3 workbuddy-skills/test/package-smoke.py
```

`build.py` 将项目的九个核心模块及配置验证函数同步到 `scripts/`，并将 WorkBuddy 包内的默认行情源设为腾讯财经，校验文件白名单和目录深度后打包，生成 ZIP 和 SHA256 文件。新增 WorkBuddy 入口与确认页独立维护，修改原项目后重新构建并运行验证。WorkBuddy 元数据包含其必填的中英文展示字段，不能直接用仅接受 Codex 字段的校验器判断其是否合法。
