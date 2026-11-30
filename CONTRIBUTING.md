# Contributing · 贡献指南

Thanks for considering a contribution. / 感谢你愿意一起改进 ClueArk。

ClueArk is **personal topic monitoring**: users create/retune owned topics via **Heng**, then a gated worker pipeline writes developments. Keep docs aligned with that product shape.

观枢是**个人主题事态监测**：属主专题经**衡**创建与调参，再由门禁流水线写进展。文档请与此定位一致。

## Ways to help · 可以做什么

- Bug reports and reproductions · 缺陷与复现步骤
- Docs / README / i18n fixes · 文档与文案（especially positioning accuracy）
- Features that match the [roadmap](./README.md#roadmap) · 与路线图一致的功能
- Self-host feedback (Compose, small VMs, reverse proxy) · 自托管踩坑反馈

Please open an [Issue](https://github.com/lqomg/ClueArk/issues) before large PRs.

大改动请先开 Issue 对齐范围，避免空做。

## Development · 开发

1. Read [README](./README.md) / [README_ZH](./README_ZH.md) for Quick start and local setup.
2. Prefer Compose for MongoDB / Redis / Qdrant; run `backend`, `frontend`, `admin-web` with `npm run dev`.
3. Keep secrets in local `.env` files — never commit them.

## Pull requests · 提交 PR

- Keep diffs focused; one concern per PR when practical.
- Commit messages: short `fix:` / `feat:` / `docs:` style is enough.
- Note how you tested (Compose, local API, affected UI).
- Architecture / pipeline details: see [`docs/architecture.md`](docs/architecture.md).

## Trademarks · 商标

Code is MIT. Names/logos follow [`TRADEMARKS.md`](TRADEMARKS.md).  
代码为 MIT；名称与 Logo 见 [`TRADEMARKS.md`](TRADEMARKS.md)。

## Code of conduct (lightweight)

Be respectful in Issues and PRs. Harassment or spam will be closed / blocked.

请保持友善；骚扰或灌水会被关闭或限制。
