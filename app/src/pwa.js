'use strict';

const fs = require('fs');
const path = require('path');

const packageJson = require('../../package.json');

// 可安装应用（PWA）：Web 应用清单 + Service Worker，配置来自 config.brand

const SERVICE_WORKER_PATH = path.join(__dirname, '../../public/sw.js');

const DEFAULTS = {
    name: 'MiroTalk',
    description:
        '一键发起下一场视频通话，无需下载、插件或登录，直接开始交谈、发消息和共享屏幕。',
    language: 'zh',
    themeColor: '#0d0e12',
    backgroundColor: '#0d0e12',
    icon192: '/images/pwa/icon-192.png',
    icon512: '/images/pwa/icon-512.png',
    iconMaskable: '/images/pwa/icon-maskable-512.png',
};

const ICON_TYPES = { png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', ico: 'image/x-icon' };

// PWA 关闭时代替 sw.js 返回，使已安装的 Service Worker 自行注销
const UNREGISTER_SERVICE_WORKER = `'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((key) => key.startsWith('mirotalk-p2p-pwa')).map((key) => caches.delete(key))))
            .then(() => self.registration.unregister())
    );
});
`;

function isPwaEnabled(brand) {
    return brand?.pwa?.enabled !== false;
}

function text(value, fallback) {
    if (typeof value !== 'string') return fallback;
    const clean = value
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return clean || fallback;
}

function color(value, fallback) {
    return typeof value === 'string' && /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d\s.,%]+\))$/i.test(value.trim())
        ? value.trim()
        : fallback;
}

function icon(src, sizes, purpose) {
    const ext = String(src).split('?')[0].split('.').pop().toLowerCase();
    const entry = { src, sizes: ext === 'svg' ? 'any' : sizes, purpose };
    if (ICON_TYPES[ext]) entry.type = ICON_TYPES[ext];
    return entry;
}

function buildWebManifest(brand = {}) {
    // 与 HtmlInjector 规则一致：仅在启用 htmlInjection 时才应用品牌定制
    const branded = brand?.htmlInjection !== false;
    const pwa = (branded && brand?.pwa) || {};
    const app = (branded && brand?.app) || {};

    const name = text(app.name, DEFAULTS.name);
    const shortName = text(pwa.shortName, name);
    const icon192 = text(pwa.icon192, DEFAULTS.icon192);
    const icon512 = text(pwa.icon512, DEFAULTS.icon512);
    const iconMaskable = text(pwa.iconMaskable, DEFAULTS.iconMaskable);

    return {
        id: '/',
        name,
        short_name: shortName,
        description: text(app.description, DEFAULTS.description),
        lang: text(app.language, DEFAULTS.language),
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: color(pwa.themeColor, DEFAULTS.themeColor),
        background_color: color(pwa.backgroundColor, DEFAULTS.backgroundColor),
        categories: ['business', 'productivity', 'social'],
        icons: [
            icon(icon192, '192x192', 'any'),
            icon(icon512, '512x512', 'any'),
            icon(iconMaskable, '512x512', 'maskable'),
        ],
        shortcuts: [
            {
                name: '新建通话',
                short_name: '新建通话',
                url: '/newcall',
                icons: [icon(icon192, '192x192', 'any')],
            },
        ],
    };
}

let serviceWorkerSource = null;

// 应用版本会被写入 worker，使每次发布的内容都不同，从而刷新其缓存
function buildServiceWorker(brand = {}) {
    if (!isPwaEnabled(brand)) return UNREGISTER_SERVICE_WORKER;
    if (serviceWorkerSource === null) {
        serviceWorkerSource = fs
            .readFileSync(SERVICE_WORKER_PATH, 'utf-8')
            .replace(/__APP_VERSION__/g, String(packageJson.version).replace(/[^\w.-]/g, ''));
    }
    return serviceWorkerSource;
}

module.exports = { isPwaEnabled, buildWebManifest, buildServiceWorker };
