const fs = require('fs');
const chokidar = require('chokidar');

const packageJson = require('../../package.json');
const Logger = require('./logs');
const { buildJsonLd, normalizeBaseUrl } = require('./seo');
const { isPwaEnabled } = require('./pwa');
const log = new Logger('HtmlInjector');

class HtmlInjector {
    constructor(filesPath, config) {
        this.filesPath = filesPath; // 需要缓存的文件路径数组
        this.cache = {}; // 存放缓存文件内容的对象
        this.config = config; // 包含元数据（OG、标题等）的配置
        this.injectData = this.getInjectData(); // 初始化动态注入数据
        this.watcher = null; // 文件监听实例

        this.preloadPages(filesPath); // 启动时预加载页面
        this.watchFiles(filesPath); // 监听文件变化
        log.info('filesPath cached', this.filesPath);
    }

    // 获取用于注入的动态数据（如 OG 数据、标题等）
    getInjectData() {
        const ogUrl = this.config?.og?.url || 'https://p2p.mirotalk.com';
        const ogDescription =
            this.config?.og?.description ||
            'MiroTalk P2P 是一个开源的 WebRTC 视频通话与会议平台，支持自托管部署。可直接在浏览器中进行快速的点对点视频通话，并提供屏幕共享、聊天、白板与协作功能。';
        const ogImage = this.config?.og?.image || 'https://p2p.mirotalk.com/images/preview.png';
        return {
            OG_TYPE: this.config?.og?.type || 'website',
            OG_SITE_NAME: this.config?.og?.siteName || 'MiroTalk',
            OG_TITLE: this.config?.og?.title || 'MiroTalk P2P - 开源 WebRTC 视频通话与会议',
            OG_DESCRIPTION: ogDescription,
            OG_IMAGE: ogImage,
            OG_URL: ogUrl,
            CANONICAL_URL: `${normalizeBaseUrl(ogUrl)}/`,
            // 预序列化的 JSON-LD，原样注入（不做 HTML 转义）到 <script type="application/ld+json"> 标签中
            JSON_LD: buildJsonLd({
                name: this.config?.og?.siteName || 'MiroTalk',
                description: ogDescription,
                url: ogUrl,
                image: ogImage,
            }),
            APP_VERSION: this.config?.html?.version === false ? '' : `v${packageJson.version}`,
            // 可按需在此添加更多带兜底值的数据
        };
    }

    // 替换可见占位符，避免原始 {{...}} 文本泄露到页面
    replaceAppVersion(html) {
        return html.replace(/{{APP_VERSION}}/g, this.injectData.APP_VERSION);
    }

    // 替换 SEO 占位符，即使关闭品牌注入也必须完成解析
    replaceSeoPlaceholders(html) {
        return html
            .replace(/{{CANONICAL_URL}}/g, () => this.escapeHtml(this.injectData.CANONICAL_URL))
            .replace(/{{JSON_LD}}/g, () => this.injectData.JSON_LD);
    }

    escapeHtml(value) {
        const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
        return String(value).replace(/[&<>"']/g, (character) => entities[character]);
    }

    // 可安装应用（manifest 链接 + Service Worker 注册），与品牌 htmlInjection 无关
    replacePwaSection(html) {
        return html.replace(/<!-- PWA_START -->([\s\S]*?)<!-- PWA_END -->/g, (_, content) =>
            isPwaEnabled(this.config) ? content : ''
        );
    }

    // 把文件加载进缓存
    loadFileToCache(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            this.cache[filePath] = this.replacePwaSection(content); // 将内容存入缓存
        } catch (err) {
            log.error(`Error reading file: ${filePath}`, err);
        }
    }

    // 预加载页面到缓存
    preloadPages(filePaths) {
        filePaths.forEach((filePath) => this.loadFileToCache(filePath));
    }

    // 使用 chokidar 监听文件变化
    watchFiles(filePaths) {
        if (this.watcher) {
            this.watcher.close(); // 若已有监听器则先关闭
        }

        this.watcher = chokidar.watch(filePaths, {
            persistent: true,
            ignoreInitial: true, // 忽略初始的 'add' 事件
        });

        this.watcher
            .on('change', (filePath) => {
                log.debug(`File changed: ${filePath}`);
                this.loadFileToCache(filePath);
                log.debug(`Reloaded file ${filePath} into cache`);
            })
            .on('error', (error) => {
                log.error(`Watcher error: ${error.message}`);
            });
    }

    // 将动态数据（如 OG、TITLE 等）注入指定文件
    injectHtml(filePath, res) {
        if (!this.cache[filePath]) {
            log.error(`File not cached: ${filePath}`);
            if (!res.headersSent) {
                return res.status(500).send('服务器错误');
            }
            return;
        }

        // 检查配置中是否启用了 HTML 注入
        if (!this.config?.htmlInjection) {
            return res.send(this.replaceSeoPlaceholders(this.replaceAppVersion(this.cache[filePath])));
        }

        try {
            // 用动态数据（OG、TITLE 等）替换占位符
            const modifiedHTML = this.replaceSeoPlaceholders(
                this.replaceAppVersion(
                    this.cache[filePath].replace(/{{(OG_[A-Z_]+)}}/g, (_, key) =>
                        this.escapeHtml(this.injectData[key] || '')
                    )
                )
            );

            if (!res.headersSent) {
                res.send(modifiedHTML);
            }
        } catch (error) {
            log.error('Error injecting HTML data:', error);
            if (!res.headersSent) {
                res.status(500).send('Server Error');
            }
        }
    }

    // 实例不再需要时清理监听器
    cleanup() {
        if (this.watcher) {
            this.watcher.close();
        }
    }
}

module.exports = HtmlInjector;
