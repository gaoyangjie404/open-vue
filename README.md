# Origin · 管理后台前端（open-vue）

Vue 3 + TypeScript 管理后台，对接单体后端 origin-server（18080）或网关（18090）。npm 包名 `origin-ui`，构建产物 `dist/`。

## 技术栈

| 依赖 | 版本 | 用途 |
| --- | --- | --- |
| vue | ^3.5 | 组合式 API、响应式系统 |
| typescript | ~5.9.3 | 严格模式，`vue-tsc --noEmit` 类型检查 |
| element-plus | ^2.11 | 表格、弹窗、分页等组件 |
| @element-plus/icons-vue | ^2.3 | 图标 |
| vite | ^7.2 | 开发服务器与构建 |
| @vitejs/plugin-vue | ^6.0 | SFC 编译 |

无状态管理库：会话与请求集中在 [App.vue](src/App.vue)，页面状态在各 SFC 内用 `ref`/`reactive` 管理。

## 工程结构

```
src/
├── App.vue          登录、请求层（fetch + SSE 流读取）、会话管理
├── Console.vue      后台外壳：侧边导航、看板、页面路由（哈希）
├── navigation.ts    菜单分组、页面元数据、接口契约文档
├── style.css        全局样式（A 方案：浅灰画布、白色内容区、青绿主色）
├── Users.vue        用户管理：分页、筛选、新增/编辑/删除
├── Tenants.vue      租户列表：搜索、成员统计、编辑、删除
├── CurrentTenant.vue当前租户详情与改名
├── Organization.vue 角色/菜单/部门/岗位配置与授权
├── Notices.vue      通知公告：发布、撤回、严重度徽标
├── Messages.vue     消息中心：收件箱、筛选、已读
├── Audit.vue        登录/操作日志：检索、详情、CSV 导出
├── Monitor.vue      服务监控与缓存监控
├── OnlineUsers.vue  在线用户与强制下线
├── Profile.vue      个人资料、修改昵称、修改密码
├── AiChat.vue       AI 智能问答：SSE 流式、知识库、转人工
├── SupportChat.vue  人工客服：队列、领取、WebSocket 收发
├── ApiDoc.vue       现有接口清单（只读）
└── Directory.vue    看板用户目录摘要
```

## 启动与构建

```powershell
npm.cmd ci          # 首次或锁文件变化
npm.cmd run build   # 类型检查 + 打包到 dist/
npm.cmd run dev -- --host 127.0.0.1
npm.cmd test        # 前端单元测试（tests/*.test.cjs）
```

开发服务器默认把 `/api` 代理到 `http://127.0.0.1:18080`，`/ws` 代理对应 WebSocket；切换网关时启动前设置 `$env:ORIGIN_API='http://127.0.0.1:18090'`。

## 会话与请求约定

- 登录成功后 token、租户、用户名存入 sessionStorage；刷新页面保持登录，关闭标签页失效。
- 所有请求带 `origin-token` 请求头，统一走 `App.vue` 的 `request()`；401 清理会话并回登录页，403 重新拉取权限并给出提示。
- AI 聊天用 `streamRequest()` 读取 SSE：meta → delta（逐字更新）→ done；error 事件保留已收到的部分输出并单独显示失败原因。
- 页面覆盖加载、空数据、失败重试和重复提交；看板、通知、消息中心在窗口聚焦或定时轮询时刷新。

## 页面与功能

| 页面 | 功能 |
| --- | --- |
| 数据看板 | 系统健康条（MySQL/Redis/缓存命中率）、8 张可点击指标卡（角色筛选直达）、最近通知、快捷入口 |
| 用户管理 | 服务端分页与多条件筛选、新增/编辑/删除、改密、启停、租户转移、开户引导 |
| 租户管理 | 搜索分页、成员统计、编辑名称、删除（二次确认）、启停、套餐 |
| 组织授权 | 角色菜单授权、部门层级、岗位维护、人数联动筛选 |
| 通知公告 | 发布（全员/角色/部门/指定用户）、撤回二次确认、严重度徽标、内容折叠 |
| 消息中心 | 收件箱分页、类型/未读筛选、单条与全部已读、未读数轮询 |
| 在线用户 | 会话列表、强制下线 |
| 个人中心 | 我的资料、修改昵称、修改密码 |
| 日志审计 | 检索、详情、分页、CSV 导出 |
| 服务/缓存监控 | JVM 指标、MySQL/Redis 探测、Redis 汇总指标 |
| AI 智能问答 | 流式对话、知识库管理、文件上传、转人工入口 |
| 人工客服 | 排队领取、消息历史、WebSocket 实时收发 |

## 设计约定

- 沿用 A 方案全局样式：浅灰画布、实色白色内容区、青绿主色、细边框；控件 8px、卡片 12px、弹窗 16px 圆角。页面优先使用全局语义变量，与 Element Plus 主题保持一致。
- 导航样式限定在 `.sidebar` 内，避免影响知识库等抽屉；保留减少动态效果与高对比度支持。
- 使用相对路径 `/api`，不在浏览器端硬编码后端端口或注入服务端密钥。
- 新增页面时在 Console.vue 实现视图并验证授权后，删除 navigation.ts 对应的 planned 标记。

## 验证记录

- `npm run build`：类型检查与打包通过。
- `npm test`：AI 聊天流式错误场景 4 项（部分回答后失败、网络中断、首段前失败、成功流式输出）。
- 本地 Chrome 验证：登录、菜单跳转、用户筛选与操作、通知发布与铃铛弹窗、320–1440px 多宽度无横向溢出。未覆盖 Safari/Firefox、真机与真实后端全链路联调（双用户人工客服待回归）。
