---
name: clueark-frontend
description: >-
  ClueArk 前端开发约定：React + TypeScript、Tailwind CSS、Zustand，代码位于
  frontend/。在用户实现或修改前端页面、组件、状态、样式时使用；与「观枢」
  监控类产品（极简、高效）目标一致。
---

# ClueArk 前端开发 Skill

本仓库前端代码放在 **`frontend/`** 目录（见根目录说明文档，当前文件名为 `READMD.md`）。实现与评审前端时须遵循下列技术栈与约定。

## 一、必选技术栈（与 README 一致）

1. **框架**：React + **TypeScript**（新代码一律 TS，避免 `any`；必要时用 `unknown` 再收窄）。
2. **样式 / UI 基座**：**Tailwind CSS**（优先工具类与可复用布局；复杂视觉可参考项目内 `frontend-design`、`tailwind-design-system` 等 skill）。
3. **状态管理**：**Zustand**（全局或跨组件共享状态；局部状态仍优先 `useState`）。

不要在本项目中默认引入其它 UI 框架（如 MUI、Ant Design）或另一套全局状态方案，除非用户明确要求变更技术栈。

## 二、目录与模块习惯

- 页面、特性按**功能域**分文件夹（例如 `features/topic-monitor/`），公共组件放 `components/`，API 与类型放 `api/`、`types/` 等清晰边界。
- **HTTP**：使用 **axios** 单例 [`frontend/src/api/http.ts`](frontend/src/api/http.ts)（`baseURL`、鉴权、`{ code, data, message }` 解包、**`ApiError`**）。按域拆分 [`frontend/src/api/`](frontend/src/api/) 下模块（如 `auth.ts`、`feed.ts`、`sources.ts`、`users.ts`、`admin/users.ts` 等），**只导出具名接口方法**。页面与组件 **禁止**手写完整 URL + 裸 `fetch`/`axios`，一律 `import { xxx } from '@/api/...'` 调用。
- 组件文件优先 **`PascalCase.tsx`**；工具与 store 可用 **`camelCase.ts`**。
- 路径别名若已配置（如 `@/`），新代码应一致使用，避免深层 `../../../`。
- 组件如果超过300行需要考虑优雅的拆分为细粒度的组件系统
- 主页面组件里面做数据获取和分发，数据尽可能考虑单项目数据流

### 路由页面目录约定（`frontend/src/pages/`）

与「按功能域分文件夹」一致：**每个路由入口对应一个子目录**，默认 **`index.tsx`** 导出该页主组件（如 `FeedPage`、`SourcesPage`）；在 `App.tsx` 等处使用 `@/pages/<域>/<路由名>` 引用（由打包器解析到 `index.tsx`）。

| 位置 | 用途 |
|------|------|
| **`index.tsx`** | 页面入口：路由级状态、请求、分页、组合子块；避免把全部 JSX 堆在一个文件里而不拆。 |
| **`types.ts`** | 仅本路由使用的列表 DTO、表单形状等；与 `@/types/models` 等全局模型区分。 |
| **`utils.ts` / `utils.tsx`** | 纯函数、常量放 `.ts`；若导出含 JSX 的片段（如时间戳节点）用 `.tsx`。 |
| **`components/`** | 仅本路由使用的 UI 块（如列表行、弹层）；**全站复用**仍放在 `src/components/`（如 `components/ui/`）。 |

**同一父域下的共享**（例如多个 auth 子页共用登录响应类型、错误框样式类）：可在父级放置 `types.ts`、`utils.ts`，子目录用 `../types`、`../utils` 引用，避免重复定义。

**例外**：极短占位页（如简单 legal 文案）可只保留 `index.tsx`，不必为规范强行创建空的 `components/`。

## 三、React + TypeScript

- 优先**函数组件**与 Hooks；需要性能热点时再考虑 `memo` / `useMemo` / `useCallback`，避免无差别包裹。
- 为组件 props 定义 **interface 或 type**；对外导出的类型与组件一并考虑可维护性。
- 异步与副作用：**数据获取与订阅**放在合适层（loader、自定义 hook、或 TanStack Query 等——若项目后续引入，与现有模式对齐），避免在渲染路径上做重计算或隐式副作用。

## 四、Tailwind CSS

- 优先在 **JSX 的 `className`** 中组合工具类；重复模式可抽成小组件或 `@apply`（若项目已约定 design tokens，则跟随 tailwind 配置）。
- 注意**响应式**与可访问性（焦点环、对比度、`aria-*`）；不要为了「少写 class」而牺牲语义化 HTML。
- 支持黑色和白色两种主题，默认黑色主题，主要有自己的主题变量

## 五、Zustand

- **一个逻辑域一个 store**（或 slice 模式），避免单文件巨型 store。
- 在组件中只订阅**需要的切片**，避免 `useStore()` 无选择器导致任意状态变更都重渲染。
- 必要时使用**useShallow** 或者 **immer** 优化渲染性能
- 服务端数据与纯客户端 UI 状态分清：缓存、分页、与服务端同步的数据优先明确数据流，不把 Zustand 当成万能缓存层 unless 项目已有统一约定。

## 六、与产品目标对齐（ClueArk）

- 产品定位：**个人全网话题监控**、**极简高效**、**实时提醒**。界面与交互应偏信息密度与操作路径短，避免为演示而堆功能。
- 与 **NestJS 后端**对接时：统一错误与鉴权处理、类型与 DTO 对齐（可共享类型则按仓库约定放置）。

## 七、质量优先级（与团队规则一致）

1. **性能**：列表虚拟化、防抖节流、合理 key、避免不必要重渲染与大包体。
2. **安全**：不信任用户输入与 URL；避免 `dangerouslySetInnerHTML`；请求参数校验与 CSRF/Cookie 策略随部署约定执行。
3. **可维护性**：**新增依赖、类型、组件均需正确 import**，禁止「写了未引入」的悬空符号。

## 八、何时叠加其它 Skill

- 需要**高完成度视觉与落地页级设计**时：结合 `.agents/skills/frontend-design/SKILL.md`。
- 需要 **Tailwind v4 / design tokens / 组件库规模化** 时：结合 `.agents/skills/tailwind-design-system/SKILL.md`。
