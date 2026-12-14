# open-vue

Origin 管理后台前端，基于 Vue 3、TypeScript、Element Plus 和 Vite。

## 本地开发

```powershell
npm ci
npm run dev -- --host 127.0.0.1
```

开发服务器默认将 `/api` 请求代理到本机后端 `http://127.0.0.1:18080`。生产构建：

```powershell
npm run build
```
