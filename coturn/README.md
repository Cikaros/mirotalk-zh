# CoTURN 部署指南

在 WebRTC 应用中使用 Docker 部署 `CoTURN`，以实现 NAT 穿透与媒体中继。

---

## 安装步骤

### 1. 准备 Docker Compose

1. 复制模板：
    ```bash
    cp docker-compose.template.yml docker-compose.yml
    ```
2. 按你的环境修改 `docker-compose.yml`。
3. 使用 Let's Encrypt 与 Certbot 获取 SSL 证书，并把 `docker-compose.yml` 中的 `YOUR.DOMAIN` 替换为你的实际域名。
    - 了解 Let's Encrypt：[点此查看](https://letsencrypt.org/)。
    - 了解 Certbot：[点此查看](https://certbot.eff.org/)。

### 2. 配置 TURN 服务器

1. 复制模板：
    ```bash
    cp turnserver.template.conf turnserver.conf
    ```
2. 编辑 `turnserver.conf`：
    - 把 `YOUR.DOMAIN.NAME` 替换为你的域名。
    - 把 `YOUR.USERNAME` 与 `YOUR.PASSWORD` 替换为你的凭据。

    示例：

    ```text
    server-name=example.com
    realm=example.com
    user=username:password
    ```

### 3. 检查文件

确认 `turnserver.conf` 与 `docker-compose.yml` 位于同一目录。

### 4. 启动服务

执行：

```bash
docker-compose up -d
```

### 5. 查看日志（可选）

查看日志以确认服务状态：

```bash
docker-compose logs -f <service_name>
```

---

## 注意事项

- 在防火墙上开放相应端口（例如 TURN 的 3478、5349）。
- 使用安全的凭据。
- 用 WebRTC 应用进行测试。

更多内容请参阅[官方文档](https://docs.mirotalk.com/coturn/installation/)。
