## 在 HTTPS 上提供 MiroTalk

![mirotalk-https](https.png)

生成[自签名证书](https://en.wikipedia.org/wiki/Self-signed_certificate)

```bash
# 在 ubuntu 上安装 openssl
apt install openssl
# 在 mac 上安装 openssl
brew install openssl

# 生成自签名证书
openssl genrsa -out key.pem
openssl req -new -key key.pem -out csr.pem
openssl x509 -req -days 9999 -in csr.pem -signkey key.pem -out cert.pem
rm csr.pem

# 在线校验证书：https://www.sslchecker.com/certdecoder
```
