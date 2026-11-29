# Lingo Bridge 项目跟踪清单（Open Agentic Web Challenge）

> **本地工作区路径：** `/Users/ken/workspace/lingo-bridge`  
> **建议：** 将此目录设为当前 IDE 活跃工作区，后续改动均在此目录下进行。

---

## 一、核心链接汇总

| 项目资产 | 地址 |
|---|---|
| **线上服务（Cloud Run）** | https://lingo-bridge-271272218381.us-central1.run.app/ |
| **Agent Network URL** | https://lingo-bridge-271272218381.us-central1.run.app/lingo_bridge |
| **Network JSON** | https://lingo-bridge-271272218381.us-central1.run.app/lingo_bridge.network.json |
| **GitHub 开源仓库** | https://github.com/jiaqianjing/lingo-bridge |
| **官方列表收录 PR** | https://github.com/cognizant-ai-labs/agentic-web/pull/121 |
| **Devpost 参赛作品页** | https://devpost.com/software/lingo-bridge |
| **YouTube 演示视频（真人配音 + 精准英文字幕）** | https://youtu.be/kjKyGDBq1cs |
| **本地视频与字幕备份（gitignored）** | `demo/out/lingo-bridge-demo.mp4`、`demo/out/lingo-bridge-en.srt` |

---

## 二、关键时间节点

- **`2026-12-11 00:00 (GMT+8)`**：Cloud Run 代理（`VERTEX_UNTIL`）**自动切流**，从 Vertex AI（`google/gemini-3.8-flash`）切换至无结算项目的免费层 Gemini API（`gemini-3.5-flash-lite`），保障后续零费用运行。
- **`2026-12-12`**：GCP 赠送的 `$180.55` 试用升级额度到期。
- **`2027-01-11 16:00 UTC`（北京时间 `2027-01-12 00:00`）**：Devpost 提交与修改最终截止时间。
- **`2027-01-18`**：评审期结束（需保持线上站点在评审期间免费可访问）。

---

## 三、后续跟踪 Checkpoints

### 1. 官方收录 PR 跟踪（`2026-11-29` – `2026-12-15`）
- [ ] 查看 PR #121 审查意见：https://github.com/cognizant-ai-labs/agentic-web/pull/121
- [ ] 若官方在截止前发布新的合规校验脚本（README 预告会在截止前提供），在 `/Users/ken/workspace/lingo-bridge` 拉取最新 `agentic-web` 脚本复测一次。
- [ ] PR 合并后，可视情况清理 GitHub 个人账号下的 `jiaqianjing/agentic-web` fork。

### 2. `12-11` 切流与 `12-12` 防扣费检查
- [ ] **`2026-12-11` 上午验证免费层自动切流生效**：
  ```bash
  curl -i -s -X POST "https://lingo-bridge-271272218381.us-central1.run.app/llm/v1/chat/completions" \
    -H "Origin: https://lingo-bridge-271272218381.us-central1.run.app" \
    -H "Content-Type: application/json" \
    -d '{"model":"ignored","stream":true,"messages":[{"role":"user","content":"Say ok"}],"max_tokens":16}' | head -n 15
  ```
  确认响应头包含 `x-lingo-upstream: free` 且返回 HTTP `200`。
- [ ] **`2026-12-13` 检查 GCP 账单（Billing → Reports）**：
  - 确认 `project-852d1fbb-a698-4169-9ae` 净费用为 `$0`（结算账号 `012675-51CF5F-6F4D96` 已设 `$5` 告警预算 `real-charge-alert-5USD`）。
  - 免费层 Key（`lingo-bridge-free-v2`）绑定在未开结算的项目 `gen-lang-client-0383065204`（SwipeSay）下，不会产生卡扣费。

### 3. 评审结束后的清理 / 保留决策（`2027-01-19` 之后）
- [ ] 如需继续作为长期开源作品或接入 Gumroad/Apify 变现，保持 `--min-instances=0` 与免费层运行即可（在 Cloud Run Always Free 额度内为 `$0/月`）。
- [ ] 如不再需要，可执行下线：
  ```bash
  gcloud run services delete lingo-bridge --region us-central1 --project project-852d1fbb-a698-4169-9ae
  ```

### 4. 可选：剩余 ~$175 GCP 赠金使用（`2026-12-12` 到期前）
- [ ] 若想在到期前进一步用完剩余额度，可考虑开启新子项目：**Kaggle「Name That LLM」**（规则截止 `2027-01-06`，终交 `2027-01-13`，Top 10 平分 `$50,000` 现金每队 `$5,000`），用 Vertex AI Batch 批量生成合成语料并训练分类器。
