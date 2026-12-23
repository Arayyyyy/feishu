# 飞书知识捕手

一个用于把飞书文档归档到知识库的 Chrome 扩展原型。扩展采用 Manifest V3，仓库包含 OAuth 回调和验证页面。

## 本地预览

1. 在 Chrome 打开 `chrome://extensions` 并启用开发者模式。
2. 点击 **加载已解压的扩展程序**，选择 [feishu-knowledge-clipper](./feishu-knowledge-clipper/) 目录。
3. 按 [实现验证指南](./verification-guide.md) 配置飞书应用并验证登录和知识库操作。

## 仓库入口

| 内容 | 文件 |
| --- | --- |
| 扩展配置和入口 | [manifest.json](./feishu-knowledge-clipper/manifest.json) |
| OAuth 回调 | [callback.html](./callback.html) |
| OAuth 测试步骤 | [飞书 OAuth 认证测试指南](./feishu-knowledge-clipper/README_OAUTH_TEST.md) |
