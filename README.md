# 心晴 · 独立测试端

清新风格的情绪日记与自我关怀网页。测试地址：https://wuxin1203.github.io/xinqing-mood-lab/

## 已实现

- 昵称与空间名称、固定主题或随心情变化的插画。
- 日记新建、编辑、补记、重要时刻、关键词与情境筛选。
- 日／周情绪气象，洞察可回到原始记录。
- 我的空间直接展示时间长河，支持缩放、日历、列表和回看补充。
- 呼吸、合成雨声、轻活动；反馈可关联日记。
- TXT、Markdown、记录 JSON、带 messages 数组的对话 JSON 和旧版心晴备份导入；先预览，确认后合并；完整 JSON 导出。
- AI 对话窗口，支持用户选择记录和配置自有 HTTPS 服务端接口。没有预置模型、共享 API Key 或模拟回答。

## 本地运行

```bash
python3 -m http.server 8000
```

打开 http://localhost:8000。页面使用 ES modules，需要 HTTP 服务。

```bash
TZ=Asia/Shanghai node --test tests/core.test.mjs
```

## AI 接口约定

前端发送 POST JSON：`{model, messages:[{role,content}], stream:false}`。

服务端返回 `{choices:[{message:{content:"文字回答"}}]}` 或 `{reply:"文字回答"}`。
服务端需允许本站来源的 CORS 请求，并自行管理模型密钥、身份认证和调用限制。可选网关访问令牌仅保留在当前页面内存，不写入 localStorage 或代码仓库。配置了接口并不等于已验证可连接；实际发送失败会保留输入并显示错误。

AI 是日常整理和回顾助手，不提供诊断或治疗。

## 数据与隔离

测试站使用 `xinqing-lab-state-v2` 存储键，与正式站原有键隔离。同一浏览器首次打开测试站时，可以只读复制旧版记录；旧键保持不变。清除测试数据不会修改正式站存储。
不同域名和设备之间没有自动同步，使用导出／导入迁移。不要把个人日记备份提交到公开仓库。

## 第三方许可

时间导航局部复用 **vis-timeline 8.5.6**，已校验 npm tarball 完整性。其 MIT 许可证随站点保存在 `vendor/LICENSE-vis-timeline.txt`。图形与静态资产随站点提供，不依赖外部 CDN。

测试版本待用户确认后，再更新已有两个正式部署。本仓库不自动推送到正式站点。
