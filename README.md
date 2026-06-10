# Sub2API 项目可视化与功能总结

> 调研对象：GitHub 项目 [`Wei-Shaw/sub2api`](https://github.com/Wei-Shaw/sub2api)。截至 2026-06-10，通过 GitHub 页面可见该项目约 26.7k stars、5.3k forks，主仓库说明为“一站式开源中转服务，让 Claude、OpenAI、Gemini、Antigravity 订阅统一接入，支持拼车共享，更高效分摊成本，原生工具无缝使用”。

## 你可以直接看的可视化文件

- [`sub2api-visualization.html`](./sub2api-visualization.html)：一个无需构建、可直接用浏览器打开的中文可视化总览页。
- 本 README 也提供 Mermaid 架构图、请求链路图、功能地图和实现总结。

## 一句话概括

Sub2API 是一个面向 AI 订阅额度分发的统一 API 网关：它把 Claude、OpenAI、Gemini、Antigravity 等上游账号或订阅接入到同一个平台，由平台生成 API Key 给用户使用，并在请求转发过程中完成鉴权、调度、限流、并发控制、用量统计、计费和管理后台展示。

## 高度总结：它实现了什么

| 能力域 | 主要功能 | 实现价值 |
| --- | --- | --- |
| 统一接入 | 将 Claude、OpenAI、Gemini、Antigravity 等上游能力统一到平台入口 | 降低多供应商、多账号、多工具接入成本 |
| API Key 分发 | 平台给用户生成和管理 API Key | 用户无需直接持有上游账号密钥，便于权限治理 |
| 多账号池 | 支持 OAuth、API Key 等多种上游账号类型 | 允许把多个订阅或账号汇聚成共享资源池 |
| 智能调度 | 账号选择、粘性会话、失败重试、模型映射 | 提升可用性，并让 CLI/IDE/Agent 工具保持连续上下文 |
| 并发与速率控制 | 用户级、账号级并发限制；请求/Token 级限流 | 避免单用户占满资源，也降低上游风控和超额风险 |
| 精细计费 | Token 级用量记录、成本计算、倍率配置 | 支持拼车分摊、余额扣费和成本透明化 |
| 内置支付 | EasyPay、支付宝、微信支付、Stripe 等充值能力 | 不需要额外部署独立支付系统即可完成用户自助充值 |
| 管理后台 | 用户、账号、API Key、用量、监控、公告、设置等 Web 管理 | 让运营与管理员可以可视化管理网关资源 |
| 安全部署 | CORS、URL allowlist、响应头过滤、CSP、可信代理等配置 | 降低开放网关被滥用或 SSRF 等风险 |
| 多部署方式 | 一键脚本、Docker Compose、源码构建 | 适合快速自托管、生产部署和二次开发 |

## 总体架构可视化

```mermaid
flowchart LR
    U[用户 / 团队 / Agent 工具] -->|平台 API Key| G[Sub2API 网关]
    A[管理员] -->|Web 控制台| F[Vue 3 前端]
    F -->|REST 管理 API| G

    subgraph Backend[Go 后端]
        G --> Auth[鉴权与 API Key 校验]
        Auth --> Limit[并发控制 / RPM / TPM 限流]
        Limit --> Scheduler[账号池调度与粘性会话]
        Scheduler --> Proxy[请求转换与转发]
        Proxy --> Billing[Token 用量统计与扣费]
        Billing --> Observability[日志 / 监控 / 用量视图]
    end

    Scheduler --> Claude[Claude / Anthropic]
    Scheduler --> OpenAI[OpenAI 兼容端点]
    Scheduler --> Gemini[Gemini]
    Scheduler --> Anti[Antigravity]

    Backend --> PG[(PostgreSQL 15+)]
    Backend --> Redis[(Redis 7+)]
    Backend --> Pay[EasyPay / Alipay / WeChat Pay / Stripe]
```

## 核心请求链路

```mermaid
sequenceDiagram
    participant Client as 客户端/CLI/IDE/Agent
    participant Gateway as Sub2API Gateway
    participant Auth as API Key/Auth
    participant Pool as Account Pool Scheduler
    participant Upstream as Upstream AI Provider
    participant Billing as Usage & Billing
    participant DB as PostgreSQL/Redis

    Client->>Gateway: OpenAI/Claude/Gemini 风格请求 + 平台 Key
    Gateway->>Auth: 校验 Key、用户状态、余额、权限
    Auth->>DB: 读取用户、Key、限流与额度配置
    Gateway->>Pool: 根据模型、账号状态、限流、粘性会话选账号
    Pool->>DB: 读取账号、Token、额度、会话信息
    Pool-->>Gateway: 返回可用账号与上游凭据
    Gateway->>Upstream: 转换/透传请求到上游
    Upstream-->>Gateway: 流式或非流式响应
    Gateway->>Billing: 记录 Token、倍率、成本、请求状态
    Billing->>DB: 写入用量与余额变更
    Gateway-->>Client: 返回兼容格式响应
```

## 功能地图

```mermaid
mindmap
  root((Sub2API))
    网关能力
      多供应商统一入口
      OpenAI兼容端点
      Claude/Gemini/Antigravity适配
      流式响应
      失败重试与回退
    账号与调度
      OAuth账号
      API Key账号
      账号池
      粘性会话
      模型白名单与映射
      账号健康/额度/负载
    治理与风控
      API Key分发
      用户余额
      用户并发限制
      账号并发限制
      RPM/TPM限流
      内容与请求控制
    计费与运营
      Token级统计
      倍率计费
      充值支付
      余额流水
      公告与用户管理
    管理后台
      Vue3控制台
      用户管理
      账号管理
      API Key管理
      用量报表
      监控与设置
    基础设施
      Go/Gin/Ent后端
      PostgreSQL
      Redis
      Docker Compose
      systemd脚本安装
```

## 实现层拆解

### 1. 前端控制台

项目的前端目录使用 Vue 3、Vite、TailwindCSS，源码组织包含 `api`、`components`、`views`、`types`、`i18n`、`stores`、`router` 等目录。它主要承担管理员和用户的可视化操作入口：登录、查看余额与用量、管理 API Key、管理上游账号、配置支付、查看公告与系统设置等。

### 2. Go 后端网关

后端是核心执行层，使用 Go、Gin、Ent。它包括：

- HTTP Handler：处理登录、API Key、支付、用量、网关转发、OpenAI/Gemini/Anthropic 兼容端点等请求。
- Service：承载账号管理、调度、计费、支付、公告、管理员操作、OAuth Token 刷新、额度同步、模型映射等业务逻辑。
- Repository/Ent：封装 PostgreSQL 数据访问和 Schema。
- Middleware：鉴权、限流、请求体限制、安全头、日志等横切逻辑。
- Redis：用于缓存、队列、会话或高频状态，降低数据库压力。

### 3. 账号池与调度

Sub2API 的关键不是简单反向代理，而是“账号池调度”：

1. 根据用户请求模型识别可用上游账号。
2. 结合账号类型、模型映射、白名单、余额/额度、RPM、并发、错误状态、负载等条件筛选。
3. 对需要持续会话的工具使用 sticky session，减少上下文断裂。
4. 对失败请求执行可控重试或回退，避免单个上游账号故障影响整体可用性。

### 4. 计费与余额

项目实现了 Token 级用量统计和成本计算：请求完成后记录输入/输出 Token、请求类型、模型、倍率、账号和用户等信息，再转换为余额扣减或统计报表。该机制支撑“拼车共享”和运营场景：管理员可以控制不同模型、用户组、账号的费率与额度。

### 5. 支付闭环

Sub2API 已把支付能力内置到平台中，支持 EasyPay、支付宝、微信支付、Stripe 等支付方式。用户侧可以自助充值，管理员侧可以配置支付通道、查看订单和余额流水，从而形成“用户注册 → 获取 Key → 使用模型 → 统计扣费 → 充值续费”的闭环。

### 6. 部署与运维

官方 README 提供三类部署方式：

- 一键脚本安装：下载 Release 二进制，安装到 `/opt/sub2api`，创建 systemd 服务。
- Docker Compose：连同 PostgreSQL 与 Redis 一起编排，适合快速部署和迁移。
- 源码构建：前端用 pnpm 构建后嵌入 Go 后端，再编译服务端二进制。

## 关键风险与注意事项

- 合规风险：项目 README 明确提示，使用该项目可能违反 Anthropic 等上游服务条款，用户需要自行审查并承担风险。
- 上游账号风险：多账号共享、代理转发、异常流量可能触发上游风控、封禁或限额。
- 安全风险：公开部署时必须配置强 JWT Secret、TOTP 加密 Key、URL allowlist、CORS、可信代理和支付回调校验。
- 计费准确性：流式响应、失败重试、上游返回缺失 usage 字段等情况都可能影响 Token 统计，需要在生产环境验证。
- 数据敏感性：平台保存用户、API Key、OAuth 凭据、支付订单和用量数据，必须做好加密、备份、最小权限和审计。

## 我的结论

Sub2API 更像“AI 订阅额度运营平台 + 多供应商 API 网关”，而不是普通代理。它的核心价值在于把多个上游订阅账号池化，再用统一 API Key、调度、限流、计费和后台管理能力进行二次分发。适合有多账号、多团队、多工具接入需求的人或组织，但在生产使用前必须重点评估上游 ToS、账号风控、安全配置和计费准确性。
