# Webhook 示例

![webhook](./webhooks.png)

本例演示如何搭建一个服务器，用于接收 MiroTalk P2P 的 webhook 事件（join、disconnect）。

### 步骤 1：启用 Webhook

编辑 `app/src/config.js` 以启用 webhook：

```javascript
webhook: {
    enabled: true, // 启用 webhook 功能
    url: 'http://localhost:8888/webhook-endpoint', // webhook 服务器地址
},
```

---

### 步骤 2：运行 Webhook 服务器

1. **安装依赖**：

    ```bash
    npm install
    ```

2. **启动服务器**：

    ```bash
    npm start
    ```

---

### 步骤 3：Webhook 事件

MiroTalk P2P 会向指定 URL 发送 HTTP `POST` 请求，携带事件数据：

**请求体示例**：

```json
{
    "event": "join",
    "data": {}
}
```

- **事件**：`join`、`disconnect`。
- **数据**：包含 `event` 与自定义的 `data`。
