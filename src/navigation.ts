import { Grid, User, Lock, Menu, OfficeBuilding, Postcard, Setting, Bell,
  Notebook, Folder, Document, Monitor, Timer, Tickets, Tools, Connection,
  House, Cpu, Key, UserFilled, Calendar, Operation, DataAnalysis, Suitcase, 
  List, Files, ChatDotRound, Coordinate } from '@element-plus/icons-vue'
import type { Component } from 'vue'

export interface Page {
  id: string
  title: string
  icon: Component
  planned?: string
}

export const home: Page = { id: 'dashboard', title: '数据看板', icon: Grid }
export const groups: { title: string; icon: Component; pages: Page[] }[] = [
  { title: '系统管理', icon: Setting, pages: [
    { id: 'users', title: '用户管理', icon: User },
    { id: 'roles', title: '角色管理', icon: Lock },
    { id: 'menus', title: '菜单管理', icon: Menu },
    { id: 'departments', title: '部门管理', icon: OfficeBuilding, planned: '维护组织架构、上级部门及部门负责人' },
    { id: 'jobs', title: '岗位管理', icon: Suitcase, planned: '维护岗位编码及人员归属' },
    { id: 'dictionary', title: '数据字典', icon: Notebook, planned: '管理字典类型和可选值' },
    { id: 'settings', title: '参数配置', icon: Operation, planned: '配置租户级系统参数' },
    { id: 'notices', title: '通知公告', icon: Bell, planned: '发布公告并设置可见范围' },
  ] },
  { title: '租户管理', icon: House, pages: [
    { id: 'tenant', title: '当前租户', icon: OfficeBuilding },
    { id: 'tenants', title: '租户列表', icon: List, planned: '由平台管理员维护租户、状态和有效期' },
    { id: 'plans', title: '租户套餐', icon: Postcard, planned: '为套餐分配菜单权限和资源额度' },
  ] },
  { title: '资源管理', icon: Folder, pages: [
    { id: 'files', title: '文件管理', icon: Files, planned: '上传、检索和授权下载租户文件' },
    { id: 'storage', title: '存储配置', icon: Setting, planned: '维护对象存储服务和访问策略' },
    { id: 'messages', title: '消息中心', icon: ChatDotRound, planned: '查看站内消息及已读状态' },
  ] },
  { title: '系统监控', icon: Monitor, pages: [
    { id: 'session', title: '当前会话', icon: UserFilled },
    { id: 'online', title: '在线用户', icon: Connection, planned: '查询活跃会话并管理下线操作' },
    { id: 'tasks', title: '定时任务', icon: Timer, planned: '配置任务调度并查看执行结果' },
    { id: 'services', title: '服务监控', icon: Cpu, planned: '查看服务健康状况和 JVM 指标' },
    { id: 'cache', title: '缓存监控', icon: DataAnalysis, planned: '查看 Redis 内存使用和命中率' },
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
export const shortcuts = ['users', 'roles', 'menus', 'tenant', 'session', 'api']
  .map(id => pages.find(page => page.id === id)!)

export const endpoints = [
  ['GET', '/api/system/audit/{category}', '管理员 · logins 或 operations', '当前租户日志分页与统计'],
  ['GET', '/api/system/audit/{category}/export', '管理员 · 沿用查询条件', 'CSV 文件，最多 5000 条'],
  ['POST', '/api/auth/login', '租户代码、用户名和密码', '令牌及当前账号信息'],
  ['GET', '/api/system/users', '管理员的 origin-token 请求头', '本租户用户 ID、用户名和角色'],
  ['POST', '/api/auth/logout', 'origin-token 请求头', '退出会话，响应体为空'],
]
