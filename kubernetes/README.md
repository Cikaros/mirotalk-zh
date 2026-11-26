# k8s 部署

![k8s](../public/images/k8s.png)

## 极简版：不关心细节的用法

```bash
$ make
$ sed -i s/localhost/myshinydomain.tld/g env.txt
$ make prepare
$ make deploy
```

# 理解版：各文件说明

如果你想把 Mirotalk 部署到 kubernetes，这一组文件可以帮你完成。

下面说明本目录中各文件的作用，它们最终会在 `output` 目录中生成一个输出文件。

## ../.env.template 与你需要准备的 env.txt

这是用于配置部署的配置文件。
你应当把 `../.env.template` 复制到当前目录并命名为 `env.txt`，再按需修改其中的值。

```bash
$ cp ../.env.template env.txt
```

修改其中的值（若没有其他要求，**HOST** 变量必须修改，这样你的 ingress 才能识别它并把请求转发到所部署的应用）。
如果没有公网域名，可以使用免费服务 [nip.io](https://nip.io/)，域名形如 `p2p.192-168-1-1.nip.io`（或 [sslip.io](https://sslip.io/)）。

```bash
$ sed -i s/localhost/myshinydomain.tld/g env.txt
```

## p2p-deployment.yaml

主部署文件。若想使用自己的镜像而不是官方镜像（`image` 标签），在这里修改。

## p2p-cert.yaml

该文件定义证书（请求）。当使用 [Cert Manager](https://cert-manager.io/) 为你的域名签发
letsencrypt 或私有证书时，域名会从 `env.txt` 中读取。

## p2p-ingress.yaml

这是 kubernetes 中的通用 ingress 对象，负责把外部流量路由到已部署的 mirotalk 应用。
与 p2p-cert.yaml（默认启用）配合使用时，可为你的 mirotalk 实例提供启用 TLS 的访问方式。

## p2p-service.yaml

ingress 需要该 Service 才能知道如何访问 deployment。

## Makefile

用于按你的需求配置应用的辅助文件。

创建并修改配置文件（`env.txt`）后，执行以下两个任务：`prepare` 会生成部署文件，
`deploy` 会用准备好的 `env.txt` 创建 configMap。

请在通读本文后再执行：

```bash
$ make
# 编辑 env.txt，或像极简版那样使用 sed :)
$ make prepare
$ make deploy
```
