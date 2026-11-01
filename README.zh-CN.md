# Baseplate

[English](README.md) | [中文](README.zh-CN.md)

一个 AI 时代的新标签页。别的起始页放一个搜索框，Baseplate 放一个能提问的
框：一句话问 Claude、DeepSeek、Kimi、ChatGPT、豆包、千问或元宝——走的是
各网站自己已登录的页面。它也能打开输入的网址、搜索网页，还带着新标签页
该有的东西：时钟和问候语（旁边是中文日期）、常用网址、书签、背景。

没有账号，没有代理，没有自己的服务器。扩展只是把问题打进你的浏览器里
已经登录的那些页面，答案留在那里：Baseplate 不保存任何聊天记录，没有
会话列表，也不管登录状态。

## 它做什么

- **一个框。** 回车把问题发给选中的平台。输入的是网址就直接打开；⌘回车
  （Ctrl+回车）用浏览器自己的搜索引擎搜网页。框的下面：打开的标签页、
  书签、历史、常用网址、搜索建议、拼音匹配——按 Tab 锁定一个前缀
  （`gh `、`bd `）只搜一个来源。
- **同时问几家。** 一次选多个平台，每个平台开一个真实的窗口，平铺在屏幕
  上：新对话已打开，问题已打进并发送。下次提问时，还是同一批窗口。
- **新标签页。** 时钟（12/24 小时、秒、两种表盘、三种大小），问候语旁边
  是农历；常用网址，自己置顶的排前面，可以拖动；书签是一条栏或一片网格；
  一行「今天」；背景可选——ASCII 海面、纯色，或必应每日一图、链接、
  本地图片、收藏的图库。三种布局。
- **设置** 在右缘的侧栏里：外观、新标签页、平台和顺序、快捷键、备份与
  恢复。
- **浏览器里到处能用。** ⌘⇧K 在任何页面唤起同一个框；地址栏输 `bp` 打开
  新标签页，问题已经在框里（输网址则直接打开）；网站自己的回答下面带一
  行「换一家问」，把同一个问题发给另一个平台。

登录在各个网站自己那里，用你自己的 Chrome。Baseplate 只往那个已登录的
页面里打字，从不向你要 API key。

## 隐私

没有任何东西发往你没有指定的地方。代码会访问的每一个域名都写进了
[test/no-tracking.test.ts](test/no-tracking.test.ts)，多一个就测试不
过——分析、崩溃上报、字体 CDN 都一样。设置和图片留在这个浏览器的存储
里；对话留在网站上。设置 → 关于 里的备份文件是唯一会离开浏览器的副本，
而且只有你导出时才会。

## 安装

```bash
npm install
npm run build
```

打开 `chrome://extensions`，开启开发者模式，选「加载已解压的扩展程序」，
指向 `out-extension/chrome-mv3`。打开一个新标签页即可使用。

界面只有中文。要提问的 AI 网站需要先登录——Baseplate 用的是这些登录
会话，自己不持有账号。

## 开发

```bash
npm run dev         # WXT，改了就重新构建
npm run typecheck
npm test
npm run check:deps  # 一件事一个库，一个库一个版本
npm run check:size  # 打包体积预算
```

浏览器检查用真实 Chrome 跑构建出的扩展，对着替身页面——不用登录，
也不会向 AI 网站发送任何东西：

| 命令 | 验证什么 |
| --- | --- |
| `npm run ext:check` | 页面渲染正常，不会自己打开网站，设置里列出七个网站 |
| `npm run ext:send` | 在新标签页输入的问题，被打进替身网站自己的页面并发送 |
| `npm run ext:panels` | 同时问几个平台，每个一个平铺窗口，下次复用 |
| `npm run ext:relay` | 一个网站自己的页面把问题转给另一个 |
| `npm run ext:health` | 网站的选择器失效后，用打包里的备用版本接管 |
| `npm run ext:recover` | 重载扩展后，一个丢了内容脚本的网站标签页被找回来 |

## 目录

| 路径 | 内容 |
| --- | --- |
| `src/ui` | 各页面的 React 界面（`@` 即此目录） |
| `src/page` | 内容脚本在网站页面里做的 DOM 工作 |
| `src/shared` | 界面、内容脚本和 worker 共用的部分：平台、选择器、框的逻辑、类型 |
| `extension/` | service worker、内容脚本、页面入口和扩展自己的库 |
| `scripts/dev` | 上面的浏览器检查 |
| `test/` | 测试套件（`test/ui` 是界面，`test/extension` 是 `extension/lib`） |

改哪一块之前，先读
[docs/architecture.md](docs/architecture.md)——它负责什么、真相在哪、
坏了什么样；再读 [LESSONS.md](LESSONS.md)——以前踩过什么坑、现在靠哪条
规则接住；[docs/verification.md](docs/verification.md) 是每次提交前要
过的检查；动界面前读 [docs/frontend.md](docs/frontend.md)。
[PRODUCT.md](PRODUCT.md) 说的是 Baseplate 到底为谁、为什么。

## 备注

一个开源的个人项目：在作者自己的 Chrome 里开发，以未打包方式加载，
没有上架 Chrome 应用商店。它最早是一个 Electron 桌面应用，扩展覆盖了
它的功能之后退役。

## 许可证

[MIT](LICENSE)
