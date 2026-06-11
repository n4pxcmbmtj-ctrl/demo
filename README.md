# TrendWatch 全网热搜实时监控

TrendWatch 是一个零依赖 Node.js Web 应用，用于聚合多平台热搜榜并实时推送到浏览器看板。它适合做内容选题、舆情初筛、品牌关键词提醒或热点运营值班台。

## 功能

- 聚合微博、百度、知乎、B站、抖音、Hacker News 等热榜源。
- 后端定时轮询，前端通过 Server-Sent Events 自动接收最新快照。
- 支持搜索、平台筛选、全网热度排序和顶部焦点热点展示。
- 支持浏览器桌面通知，命中自定义关键词时提醒。
- 公共热榜接口异常时可展示演示兜底数据，避免看板空白。

## 快速开始

```bash
npm install
npm start
```

访问 <http://localhost:3000>。

## 配置

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | HTTP 服务端口。 |
| `POLL_INTERVAL_MS` | `60000` | 热榜轮询间隔，单位毫秒。 |
| `REQUEST_TIMEOUT_MS` | `8000` | 单个数据源请求超时，单位毫秒。 |
| `DEMO_FALLBACK` | `true` | 全部数据源失败时是否显示演示兜底数据。 |

## 目录结构

```text
server.js          # Node.js 服务端、数据源适配、SSE 推送
public/index.html  # 看板页面结构
public/styles.css  # 视觉样式
public/app.js      # 前端状态、筛选、通知、SSE 连接
test/server.test.js # 数据解析单元测试
```

## 扩展新的热榜源

在 `server.js` 的 `sourceDefinitions` 中新增一项：

```js
{
  id: 'example',
  name: '示例热榜',
  category: '资讯',
  url: 'https://example.com/api/hot',
  homepage: 'https://example.com',
  parser: parseGenericHotList
}
```

如果接口字段不是通用结构，可以新增专用 parser，将数据映射成 `normalizeItem` 支持的字段。
