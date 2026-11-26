![restAPI](restAPI.png)

## 创建会议

要发起会议，请携带你的 API 密钥向 MiroTalk 服务器发送 HTTP 请求。请把 `.env` 中的默认密钥替换为你自己的密钥。

```bash
API_KEY_SECRET=mirotalkp2p_default_secret
```

可参考以下示例发起 API 调用：

```bash
# Node.js
node meeting.js
node join.js
node token.js

# PHP
php meeting.php
php join.php
php token.php

# Python
python3 meeting.py
python3 join.py
python3 token.py # 请把 token 重命名为其他名称

# Bash
./meeting.sh
./join.sh
./token.sh
```

服务端响应中会包含会议 URL，你可以用 iframe 将其嵌入自己的客户端。

---

## 嵌入会议

要把会议嵌入到你的服务或应用中，请使用 iframe，并将 src 属性设置为 HTTP 响应中获得的会议 URL。

```html
<iframe
    allow="camera; microphone; speaker-selection; display-capture; fullscreen; clipboard-read; clipboard-write; web-share; autoplay; picture-in-picture"
    src="https://p2p.mirotalk.com/join/test"
    style="height: 100vh; width: 100vw; border: 0px;"
></iframe>
```

---

## 快速集成

把下面的 iframe 代码加入你的网站或应用，即可快速集成视频会议：

```html
<iframe
    allow="camera; microphone; speaker-selection; display-capture; fullscreen; clipboard-read; clipboard-write; web-share; autoplay; picture-in-picture"
    src="https://p2p.mirotalk.com/newcall"
    style="height: 100vh; width: 100vw; border: 0px;"
></iframe>
```
