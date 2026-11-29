---
name: backend
description: >-
  实现后端 NestJS REST API：MongoDB（Mongoose）、JWT（Passport）、nestjs-i18n、
  Winston（nest-winston）、Throttler、class-validator，以及统一成功/错误响应体。在用户
  编写或修改 backend/ 下的 NestJS 代码、全局管道/过滤器/拦截器、鉴权守卫、i18n 键名
  或 REST 约定时使用。
---

# NestJS + MongoDB 后端 API（骨架约定）

适用于采用 **NestJS + Mongoose + JWT + nestjs-i18n + Winston + Throttler** 的典型单体 API 骨架。若仓库另有「模块拆分」「多语言文案」等专项 skill，与之对齐即可。

## 技术栈（以当前服务的 package.json 为准）

- NestJS、Express、`@nestjs/config`、`@nestjs/mongoose` + Mongoose
- 认证：`@nestjs/jwt`、`@nestjs/passport`、`passport-jwt`、`bcrypt`
- 校验：`class-validator` + `class-transformer`（全局 `ValidationPipe`）
- 国际化：`nestjs-i18n`
- 日志：`nest-winston` + Winston（自定义 `LoggerModule` / `LoggerService`）
- 限流：`@nestjs/throttler`（`AppModule` 中全局默认；敏感路由可叠加 `@Throttle`）

未引入队列（如 BullMQ）时不必假设 Redis；若后续加入，在专项文档或 skill 中单独约定。

## 目录与职责

| 区域 | 职责 |
|------|------|
| `src/app.module.ts` | 全局模块：i18n、Config、Logger、Mongo、Throttler、业务 Module 聚合 |
| `src/main.ts` | 启动：静态资源、全局管道/过滤器/拦截器、CORS、API 前缀、数据库就绪后再 listen |
| `src/modules/*` | 按领域拆分：`*.module.ts`、`*.controller.ts`、`*.service.ts`、`dto/`、`schemas/`（若有） |
| `src/common/*` | 跨模块：过滤器、拦截器、中间件、工具函数、无领域归属的 controller |
| `src/i18n/<locale>/*.json` | 翻译键，供注入的 `I18nService`（如 `this.i18n.t()`）使用 |

原则：**Controller 薄、Service 厚、DTO 管入参、Schema 管持久化**；对外输入必须经 DTO 校验。

## 全局 HTTP 行为（不要破坏契约）

1. **前缀**：常见做法为 `setGlobalPrefix('api')`，以实际 `main.ts` 为准。
2. **成功响应**：`TransformInterceptor` 将返回值包成 `{ code: 200, data, message: 'success' }`；若返回值已含 `code` 字段则不再包装。
3. **错误响应**：`AllExceptionsFilter` 统一为 `{ code, data: null, message, timestamp, path }`。
4. **校验**：全局 `ValidationPipe` 常用 `whitelist: true`、`forbidNonWhitelisted: true`、`transform: true`——DTO 未声明的字段会被拒绝；嵌套类型需 `class-transformer`（如 `@Type()`）。
5. **静态文件**：常见映射为本地 `uploads` 目录到固定 URL 前缀（以实现为准）。

新增接口时默认返回**可被拦截器包装的业务数据**；不要手工拼 `{ code, data }` 除非有意绕过统一格式。

## 配置与环境变量

- `ConfigModule` 常为全局加载，例如 `.env.${NODE_ENV}` → `.env`（以 `app.module.ts` 为准）。
- Mongo 连接串多在启动侧集中组装；变量名以 **`backend/.env.example`**（或服务根目录下的 `.env.example`）为准。
- 业务代码优先 `ConfigService.get()`，避免到处直接读 `process.env`（bootstrap 或已有惯例除外）。

## 认证与当前用户

- JWT：`Authorization: Bearer <token>`（`passport-jwt` 常用 `ExtractJwt.fromAuthHeaderAsBearerToken()`）。
- 保护路由：`@UseGuards(JwtAuthGuard)`；从 payload 取字段可用自定义 `@CurrentUser('userId')` 等参数装饰器。
- `AuthModule` 与 `UsersModule` 一类循环依赖常用 `forwardRef`；新增跨模块引用时优先沿用，而非绕开 DI。

## 国际化

- 语言解析常见组合：`x-lang` / `lang` 头、`Accept-Language`、`lang` 查询参数（以 `I18nModule.forRoot` 为准）。
- 服务端文案：`I18nService` 注入后 `this.i18n.t('error.xxx')`；键在各 locale JSON 中保持一致。
- 对用户可见的错误信息优先走 i18n，避免硬编码多语言混排。

## 限流与安全

- 全局限流由 `ThrottlerModule.forRoot` 配置；敏感接口可 `@UseGuards(ThrottlerGuard)` + `@Throttle({ default: { limit, ttl } })`。
- 密码仅存哈希；返回用户对象前剔除 `password`（有工具函数则复用）。
- 优先级：**性能 → 安全（注入、越权、敏感信息泄露）→ 依赖注入与模块注册完整**。

## 日志

- 使用项目封装的 `LoggerService.createLogger('ContextName')`，区分 HTTP、业务、异常等上下文。
- 异常由全局过滤器统一记录；业务路径避免无意义的高频 `error`。

## 新增/修改接口时的最小清单

- [ ] DTO：`class-validator` 完整；嵌套对象按需 `@Type()`。
- [ ] Controller：路由、动词、`@UseGuards`、注入 Service/DTO。
- [ ] Service：业务与持久化；Mongo 查询尽量投影、避免无谓全文档读取。
- [ ] Module：`imports` / `providers` / `controllers` / `exports`；新增 Schema 时 `MongooseModule.forFeature`。
- [ ] i18n：新增用户可见键时同步各语言文件。
- [ ] 本地验证：`npm run start:dev` 或等价脚本 + 手动请求。

## 典型对照文件（在仓库内按路径查找）

- `src/main.ts` — 全局管道、过滤器、拦截器、前缀、静态目录
- `src/app.module.ts` — Mongo、i18n、限流、中间件
- `src/modules/auth/` — i18n、限流、`HttpException` 与登录注册类路由的范例
- `src/modules/users/` — `JwtAuthGuard` + `CurrentUser` 范例
- `src/common/filters/*` — 错误体结构
- `src/common/interceptors/*` — 成功体结构
