# Git 同步

- 每次修改代码前，先抓取远端更新并同步当前分支的上游，保留工作区已有改动。
- 每次完成修改后，运行项目检查，提交本次任务的改动并推送到上游。本项目的本地 `dev` 跟踪 `origin/main`，使用 `git push origin HEAD:main`。
- 推送后再次抓取远端，确认当前分支与上游的提交一致，并检查工作区状态。遇到冲突或推送失败时，保留双方改动并说明同步情况。
- 每次更新推送后，在本机主工作区拉取最新代码（`git pull --ff-only`），运行 `npm run build` 并确认 `out-extension/chrome-mv3` 构建成功。保留已有本地改动。

文档更新也按 [项目验证流程](docs/verification.md) 执行。核对中英文 README、相对链接和界面文案，构建后检查 `out-extension/chrome-mv3/manifest.json`。
