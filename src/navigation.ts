import { Grid, User, Lock, Menu, OfficeBuilding, Postcard, Setting, Bell,
  Notebook, Folder, Document, Monitor, Timer, Tickets, Tools, Connection,
  House, Cpu, Key, Calendar, Operation, DataAnalysis, Suitcase, 
  List, Files, ChatDotRound, Coordinate, Service } from '@element-plus/icons-vue'
import type { Component } from 'vue'

export interface Page {
  id: string
  title: string
  icon: Component
  planned?: string
  write?: boolean
  remark?: string
  groupName?: string
}

export type Access = {
  admin: boolean; role: string; department: string; job: string; tenantManager: boolean
  menus: { code: string; name: string; groupName: string; remark: string; write: boolean; menuType?: string }[]
}

export const home: Page = { id: 'dashboard', title: '数据看板', icon: Grid }
export const groups: { title: string; icon: Component; pages: Page[] }[] = [
  { title: '系统管理', icon: Setting, pages: [
    { id: 'users', title: '用户管理', icon: User },
    { id: 'roles', title: '角色管理', icon: Lock },
    { id: 'menus', title: '菜单管理', icon: Menu },
    { id: 'departments', title: '部门管理', icon: OfficeBuilding },
    { id: 'jobs', title: '岗位管理', icon: Suitcase },
    { id: 'dictionary', title: '数据字典', icon: Notebook },
    { id: 'settings', title: '参数配置', icon: Operation },
    { id: 'notices', title: '通知公告', icon: Bell },
  ] },
  { title: '租户管理', icon: House, pages: [
    { id: 'tenant', title: '当前租户', icon: OfficeBuilding },
    { id: 'tenants', title: '租户列表', icon: List },
    { id: 'plans', title: '租户套餐', icon: Postcard, planned: '为套餐分配菜单权限和资源额度' },
  ] },
  { title: '资源管理', icon: Folder, pages: [
    { id: 'files', title: '文件管理', icon: Files, planned: '上传、检索和授权下载租户文件' },
    { id: 'storage', title: '存储配置', icon: Setting, planned: '维护对象存储服务和访问策略' },
    { id: 'messages', title: '消息中心', icon: ChatDotRound },
  ] },
  { title: '系统监控', icon: Monitor, pages: [
    { id: 'online', title: '在线用户', icon: Connection },
    { id: 'tasks', title: '定时任务', icon: Timer },
    { id: 'alerts', title: '告警规则', icon: Bell },
    { id: 'services', title: '服务监控', icon: Cpu },
    { id: 'cache', title: '缓存监控', icon: DataAnalysis },
    { id: 'server', title: '服务器资源', icon: Cpu },
    { id: 'pool', title: '连接池', icon: Connection },
  ] },
  { title: 'AI 客服', icon: Service, pages: [
    { id: 'ai-chat', title: '智能问答', icon: ChatDotRound },
  ] },
  { title: '日志审计', icon: Tickets, pages: [
    { id: 'logins', title: '登录日志', icon: Calendar },
    { id: 'operations', title: '操作日志', icon: Document },
  ] },
  { title: '开放平台', icon: Coordinate, pages: [
    { id: 'apps', title: '应用管理', icon: Grid, planned: '维护应用身份和密钥生命周期' },
    { id: 'grants', title: '接口授权', icon: Key, planned: '分配应用接口权限及调用额度' },
    { id: 'usage', title: '调用统计', icon: DataAnalysis, planned: '查看接口请求量和成功率' },
  ] },
  { title: '开发工具', icon: Tools, pages: [
    { id: 'api', title: '接口文档', icon: Document },
    { id: 'generator', title: '代码生成', icon: Tools, planned: '预览数据表对应的前后端代码' },
  ] },
]
export const pages = [home, ...groups.flatMap(group => group.pages)]
export const shortcuts = ['users', 'roles', 'menus', 'tenant', 'api']
  .map(id => pages.find(page => page.id === id)!)

export const endpoints = [
  ['GET', '/api/system/access', '已登录账号', '角色、组织归属和有效菜单权限'],
  ['GET', '/api/system/organization/{kind}', '角色、菜单、部门或岗位查看权限', '当前租户配置与关联数量'],
  ['POST', '/api/system/organization/{kind}', '对应维护权限', '创建配置项'],
  ['PUT', '/api/system/organization/{kind}/{code}', '配置及版本号', '更新配置项'],
  ['DELETE', '/api/system/organization/{kind}/{code}', '版本号', '删除未使用的配置项'],
  ['GET', '/api/system/users/options', '可管理租户代码', '已启用的角色、部门、岗位'],
  ['GET', '/api/system/tenants/page', '租户列表查看权限，服务端限定管理范围', '租户名称、成员数及启用人数分页'],
  ['POST', '/api/system/tenants', '租户列表维护权限且具有开户标记', '新增租户并初始化菜单与角色'],
  ['GET', '/api/system/tenants/current', 'tenant 菜单查看权限', '当前租户详情与统计'],
  ['GET', '/api/system/tenants/{tenantId}', 'tenants 菜单查看权限，范围限当前租户和自己创建的租户', '租户详情；范围外返回 404'],
  ['PUT', '/api/system/tenants/{tenantId}', 'tenants 菜单维护权限，租户名称非空最大 80', '更新后的租户详情'],
  ['DELETE', '/api/system/tenants/{tenantId}', 'tenants 菜单维护权限、开户标记，且是自己创建的非当前租户', '空响应体；有数据时返回 409'],
  ['PUT', '/api/system/tenants/{tenantId}/status', 'tenants 菜单维护权限', '启停租户'],
  ['PUT', '/api/system/tenants/{tenantId}/plan', 'tenants 菜单维护权限', '调整到期时间和账号上限'],
  ['GET', '/api/system/monitor/services', '服务监控菜单查看权限', '当前 JVM 与 MySQL、Redis 健康探测'],
  ['GET', '/api/system/monitor/cache', '缓存监控菜单查看权限', 'Redis 全局用量、键数、命中率及吞吐汇总'],
  ['GET', '/api/system/monitor/server', '服务监控菜单查看权限', '操作系统、CPU 负载、进程内存与各磁盘使用率'],
  ['GET', '/api/system/monitor/pool', '服务监控菜单查看权限', 'HikariCP 活跃、空闲、等待连接与池上限'],
  ['GET', '/api/system/alerts/rules/page', 'alerts 菜单查看权限', '当前租户告警规则分页'],
  ['POST', '/api/system/alerts/rules', 'alerts 菜单维护权限', '新增告警规则'],
  ['PUT', '/api/system/alerts/rules/{id}', '规则资料与版本号', '更新告警规则'],
  ['DELETE', '/api/system/alerts/rules/{id}', '版本号', '删除告警规则及其事件'],
  ['GET', '/api/system/alerts/events/page', 'alerts 菜单查看权限', '告警事件分页，含触发与恢复状态'],
  ['GET', '/api/system/dict/types', 'dictionary 菜单查看权限', '当前租户数据字典类型列表'],
  ['POST', '/api/system/dict/types', 'dictionary 菜单维护权限', '新增字典类型'],
  ['PUT', '/api/system/dict/types/{code}', '字典类型与版本号', '更新字典类型'],
  ['DELETE', '/api/system/dict/types/{code}', '版本号', '删除字典类型及其字典项'],
  ['GET', '/api/system/dict/items?typeCode=xxx', 'dictionary 菜单查看权限', '指定字典类型下的字典项列表'],
  ['POST', '/api/system/dict/items?typeCode=xxx', 'dictionary 菜单维护权限', '新增字典项'],
  ['PUT', '/api/system/dict/items/{code}?typeCode=xxx', '字典项资料', '更新字典项'],
  ['DELETE', '/api/system/dict/items/{code}?typeCode=xxx', '字典项编码', '删除字典项'],
  ['GET', '/api/system/settings', 'settings 菜单查看权限', '当前租户参数配置列表'],
  ['POST', '/api/system/settings', 'settings 菜单维护权限', '新增参数配置'],
  ['PUT', '/api/system/settings/{code}', '参数配置与版本号', '更新参数配置'],
  ['DELETE', '/api/system/settings/{code}', '版本号', '删除参数配置'],
  ['GET', '/api/system/jobs/page', 'tasks 菜单查看权限', '当前租户定时任务分页'],
  ['POST', '/api/system/jobs', 'tasks 菜单维护权限', '新增定时任务'],
  ['PUT', '/api/system/jobs/{id}', '任务资料与版本号', '更新定时任务'],
  ['PUT', '/api/system/jobs/{id}/status', 'tasks 菜单维护权限', '启停定时任务'],
  ['POST', '/api/system/jobs/{id}/run', 'tasks 菜单维护权限', '立即执行一次'],
  ['DELETE', '/api/system/jobs/{id}', '版本号', '删除任务及其执行日志'],
  ['GET', '/api/system/jobs/{id}/logs', 'tasks 菜单查看权限', '任务执行日志分页'],
  ['GET', '/api/system/audit/{category}', '管理员 · logins 或 operations', '当前租户日志分页与统计'],
  ['GET', '/api/system/audit/{category}/export', '管理员 · 沿用查询条件', 'CSV 文件，最多 5000 条'],
  ['POST', '/api/auth/login', '租户代码、用户名和密码', '令牌及当前账号信息'],
  ['GET', '/api/system/users', '管理员的 origin-token 请求头', '本租户用户 ID、用户名和角色'],
  ['GET', '/api/system/users/scope', '管理员', '允许绑定的租户和开户权限'],
  ['GET', '/api/system/users/page', '租户、关键字、角色、状态、页码', '分页用户列表'],
  ['GET', '/api/system/users/{id}', '管理范围内的用户 ID', '用户详情与版本号'],
  ['POST', '/api/system/users', '用户资料、租户、初始密码', '新增用户'],
  ['PUT', '/api/system/users/{id}', '用户资料、绑定租户、版本号', '更新后的用户'],
  ['PUT', '/api/system/users/{id}/password', '新密码、版本号', '重置密码并注销会话'],
  ['DELETE', '/api/system/users/{id}', '用户 ID、版本号', '逻辑删除并注销会话'],
  ['POST', '/api/auth/logout', 'origin-token 请求头', '退出会话，响应体为空'],
  ['POST', '/api/ai/chat', 'ai-chat 菜单查看权限', 'AI 流式问答并保存问答记录，无可靠知识时转人工'],
  ['GET', '/api/ai/knowledge', 'ai-chat 菜单查看权限', '当前租户的知识库列表'],
  ['POST', '/api/ai/knowledge', 'ai-chat 菜单维护权限', '新增知识条目并索引到向量库'],
  ['PUT', '/api/ai/knowledge/{id}', '知识条目与版本号', '更新知识内容并重新索引'],
  ['DELETE', '/api/ai/knowledge/{id}', '知识条目', '逻辑删除知识条目并移出向量库'],
  ['POST', '/api/ai/knowledge/{id}/reindex', '启用的知识条目', '重新索引到向量库'],
  ['POST', '/api/ai/knowledge/upload', 'ai-chat 菜单维护权限', '上传 TXT/Markdown 知识文件并索引'],
  ['GET', '/api/ai/support/queue', 'ai-chat 菜单维护权限', '查看待接待和进行中的人工会话'],
  ['GET', '/api/ai/support/{id}/messages', '会话客户或本租户客服', '读取持久化问答和人工聊天记录'],
  ['POST', '/api/ai/support/{id}/transfer', '该会话客户', '创建人工客服排队请求'],
  ['POST', '/api/ai/support/{id}/claim', 'ai-chat 菜单维护权限', '领取待接待人工会话'],
]
