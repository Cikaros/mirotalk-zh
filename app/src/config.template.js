'use strict';

/**
 * ==============================================
 * MiroTalk P2P v.2.3.78 - Configuration File
 * ==============================================
 *
 * This file is the central configuration source.
 * All environment variables are read here so the
 * rest of the codebase imports config values
 * instead of reading process.env directly.
 *
 * Structure (same order as .env.template):
 *   1. Core                         6. API & Webhook
 *   2. Security                     7. Integrations
 *   3. Authentication & Access      8. Monitoring & Notifications
 *   4. WebRTC (STUN/TURN)           9. UI Customization (Branding)
 *   5. Rooms & Features            10. UI Buttons
 *
 * Setup:
 *   cp app/src/config.template.js app/src/config.js
 *   Then edit config.js to match your environment.
 *
 * Docker/container environments inject values via
 * environment variables which are read at startup.
 *
 * Branding and customizations require a license:
 * https://codecanyon.net/item/mirotalk-p2p-webrtc-realtime-video-conferences/38376661
 */

require('dotenv').config();

const packageJson = require('../../package.json');
const { parseHostUsers } = require('./hostUsers');

// Helper: parse env string to boolean
function getEnvBoolean(key, force_true_if_undefined = false) {
    if (key == undefined && force_true_if_undefined) return true;
    return key == 'true' ? true : false;
}

// Helper: safely parse JSON env vars with a fallback
function parseJsonEnv(envValue, fallback) {
    if (!envValue) return fallback;
    try {
        return JSON.parse(envValue);
    } catch (e) {
        return fallback;
    }
}

const port = process.env.PORT || 3000;

module.exports = {
    // ##########################################################
    // 1. CORE
    // ##########################################################

    // ==========================================
    // Server
    // ==========================================
    server: {
        port: port,
        host: process.env.HOST || `http://localhost:${port}`,
        environment: process.env.NODE_ENV || 'development',
        trustProxy: !!getEnvBoolean(process.env.TRUST_PROXY),

        /**
         * Embed (iframe) Restrictions
         * ---------------------------
         * Controls which origins are allowed to embed MiroTalk P2P in an <iframe>
         * via the HTTP `Content-Security-Policy: frame-ancestors` header
         * (also mirrored to `X-Frame-Options` when possible for legacy browsers).
         *
         * Behavior:
         * - Empty / unset  → header NOT set, embedding allowed anywhere (default).
         * - 'none'         → block ALL embedding (frame-ancestors 'none' + X-Frame-Options: DENY).
         * - 'self'         → only same-origin embedding (frame-ancestors 'self' + X-Frame-Options: SAMEORIGIN).
         * - list           → comma-separated origins, 'self' is always implicitly included.
         *                    Wildcards like https://*.example.com are valid in CSP.
         *
         * IMPORTANT: This affects the widget too — the MiroTalk widget embeds
         * the room in an iframe on the host site, so every site that should
         * load the widget must be listed here.
         */
        embed: {
            allowedOrigins: process.env.ALLOWED_EMBED_ORIGINS
                ? process.env.ALLOWED_EMBED_ORIGINS.split(',')
                      .map((o) => o.trim())
                      .filter(Boolean)
                : [],
        },
    },

    // ##########################################################
    // 2. SECURITY
    // ##########################################################

    // ==========================================
    // JWT
    // ==========================================
    jwt: {
        key: process.env.JWT_KEY, // Required: min 32 chars (openssl rand -hex 32), server won't start without it
        exp: process.env.JWT_EXP || '1h',
    },

    // ==========================================
    // CORS
    // ==========================================
    cors: {
        origin: parseJsonEnv(process.env.CORS_ORIGIN, '*'),
        methods: parseJsonEnv(process.env.CORS_METHODS, ['GET', 'POST']),
    },

    // ==========================================
    // IP Whitelist
    // ==========================================
    ipWhitelist: {
        enabled: getEnvBoolean(process.env.IP_WHITELIST_ENABLED),
        allowed: parseJsonEnv(process.env.IP_WHITELIST_ALLOWED, []),
    },

    // ##########################################################
    // 3. AUTHENTICATION & ACCESS
    // ##########################################################

    // ==========================================
    // Host Protection
    // ==========================================
    host: {
        protected: getEnvBoolean(process.env.HOST_PROTECTED),
        userAuth: getEnvBoolean(process.env.HOST_USER_AUTH),
        // HOST_USERS (same format as MiroTalk SFU), passwords must contain between 1 and 36 characters:
        // - Compact: username:password:displayname:room1,room2|username2:password2:displayname2:*
        // - JSON:    [{"username":"alice","password":"pw","displayname":"Alice","allowed_rooms":["*"]}]
        // - displayname   : optional, enforced as the user's name in the room (not editable)
        // - allowed_rooms : optional, rooms the user can open/join with this login ('*' = all, default)
        // Empty by default: a shipped username/password is a public credential, set your own.
        users: parseHostUsers(process.env.HOST_USERS),
        maxLoginAttempts: process.env.HOST_MAX_LOGIN_ATTEMPTS || 5,
        minLoginBlockTime: process.env.HOST_MIN_LOGIN_BLOCK_TIME || 15, // in minutes
        // /createRoomToken rate limit (per IP)
        createRoomTokenMaxRequests: parseInt(process.env.CREATE_ROOM_TOKEN_RATE_LIMIT_MAX) || 10,
        createRoomTokenWindowMinutes: parseInt(process.env.CREATE_ROOM_TOKEN_RATE_LIMIT_WINDOW_MINUTES) || 1,
        maxRoomParticipants: parseInt(process.env.ROOM_MAX_PARTICIPANTS) || 1000,
        showActiveRooms: getEnvBoolean(process.env.SHOW_ACTIVE_ROOMS) || false,
    },

    // ==========================================
    // OIDC - OpenID Connect
    // ==========================================
    oidc: {
        enabled: process.env.OIDC_ENABLED ? getEnvBoolean(process.env.OIDC_ENABLED) : false,
        allowRoomCreationForAuthUsers: process.env.OIDC_ALLOW_ROOMS_CREATION_FOR_AUTH_USERS
            ? getEnvBoolean(process.env.OIDC_ALLOW_ROOMS_CREATION_FOR_AUTH_USERS)
            : false,
        // Authenticated OIDC users join with the name verified by the identity provider and cannot change it
        lockUsername: process.env.OIDC_LOCK_USERNAME ? getEnvBoolean(process.env.OIDC_LOCK_USERNAME) : true,
        baseUrlDynamic: process.env.OIDC_BASE_URL_DYNAMIC ? getEnvBoolean(process.env.OIDC_BASE_URL_DYNAMIC) : false,
        /*
         * When `baseUrlDynamic` is true, the OIDC baseURL (and therefore the redirect_uri
         * sent to the IdP) is derived from the incoming `Host` header. To prevent
         * Host-header injection from redirecting authorization codes to an attacker,
         * list every origin the server is allowed to serve here (full origin, no path).
         * The static `config.baseURL` is always trusted and does not need to be repeated.
         * Example: ['https://p2p.mirotalk.com', 'https://meet.example.com']
         */
        allowedDynamicBaseURLs: process.env.OIDC_ALLOWED_DYNAMIC_BASE_URLS
            ? process.env.OIDC_ALLOWED_DYNAMIC_BASE_URLS.split(',')
                  .map((u) => u.trim())
                  .filter(Boolean)
            : [],
        config: {
            issuerBaseURL: process.env.OIDC_ISSUER_BASE_URL,
            clientID: process.env.OIDC_CLIENT_ID,
            clientSecret: process.env.OIDC_CLIENT_SECRET,
            baseURL: process.env.OIDC_BASE_URL,
            secret: process.env.SESSION_SECRET,
            authorizationParams: {
                response_type: 'code',
                scope: 'openid profile email',
            },
            authRequired: process.env.OIDC_AUTH_REQUIRED ? getEnvBoolean(process.env.OIDC_AUTH_REQUIRED) : false,
            auth0Logout: process.env.OIDC_AUTH_LOGOUT ? getEnvBoolean(process.env.OIDC_AUTH_LOGOUT) : true,
            routes: {
                callback: '/auth/callback',
                login: false,
                logout: '/logout',
            },
        },
    },

    // ==========================================
    // Presenters
    // ==========================================
    // Array of authenticated identities who are always presenters:
    // - LOGIN usernames for host protection / user auth or a valid JWT token
    // - verified email or `sub` of the OIDC user when OIDC is enabled
    // - '*' : any authenticated OIDC user (OIDC only, never matches host logins or JWT usernames)
    // The join-form display name is never matched, so with no auth enabled this list has no
    // effect (the first participant to join is the presenter). Empty by default.
    presenters: parseJsonEnv(process.env.PRESENTERS, []),

    // ##########################################################
    // 4. WEBRTC (STUN/TURN)
    // ##########################################################

    // ==========================================
    // WebRTC ICE Servers
    // ==========================================
    webrtc: {
        stun: {
            enabled: getEnvBoolean(process.env.STUN_SERVER_ENABLED),
            url: process.env.STUN_SERVER_URL,
        },
        turn: {
            enabled: getEnvBoolean(process.env.TURN_SERVER_ENABLED),
            url: process.env.TURN_SERVER_URL,
            username: process.env.TURN_SERVER_USERNAME,
            credential: process.env.TURN_SERVER_CREDENTIAL,
        },
    },

    // ##########################################################
    // 5. ROOMS & FEATURES
    // ##########################################################

    // ==========================================
    // Breakout Rooms
    // ==========================================
    // Presenters split the participants into smaller rooms (disabled by default).
    // When disabled the server ignores every breakout request, so no breakout ticket is ever issued.
    breakoutRooms: {
        enabled: getEnvBoolean(process.env.BREAKOUT_ROOMS_ENABLED),
    },

    // ==========================================
    // Lobby
    // ==========================================
    // Default lobby state of new rooms: guests wait until a presenter admits them.
    // Presenters can turn it on/off per room. Presenters and authenticated users never wait.
    lobby: {
        enabled: getEnvBoolean(process.env.LOBBY_ENABLED),
    },

    // ==========================================
    // Ban
    // ==========================================
    // Let presenters eject a participant and keep them out of the room until it is closed.
    // Matches the authenticated identity or the browser peer_uuid (guests can evade it by clearing the browser storage).
    ban: {
        enabled: getEnvBoolean(process.env.ROOM_BAN_ENABLED, true),
    },

    // ==========================================
    // Survey
    // ==========================================
    survey: {
        enabled: getEnvBoolean(process.env.SURVEY_ENABLED),
        url: process.env.SURVEY_URL || 'https://www.questionpro.com/t/AUs7VZq00L',
    },

    // ==========================================
    // Redirect
    // ==========================================
    redirect: {
        enabled: getEnvBoolean(process.env.REDIRECT_ENABLED),
        url: process.env.REDIRECT_URL || '/newcall',
    },

    // ##########################################################
    // 6. API & WEBHOOK
    // ##########################################################

    // ==========================================
    // API
    // ==========================================
    api: {
        keySecret: process.env.API_KEY_SECRET,
        disabled: parseJsonEnv(process.env.API_DISABLED, ['token', 'meetings']),
    },

    // ==========================================
    // Webhook
    // ==========================================
    webhook: {
        enabled: getEnvBoolean(process.env.WEBHOOK_ENABLED), // Enable webhook functionality
        url: process.env.WEBHOOK_URL || 'http://localhost:8888/webhook-endpoint', // Webhook server URL
    },

    // ##########################################################
    // 7. INTEGRATIONS
    // ##########################################################

    // ==========================================
    // Ngrok
    // ==========================================
    ngrok: {
        enabled: getEnvBoolean(process.env.NGROK_ENABLED),
        authToken: process.env.NGROK_AUTH_TOKEN,
    },

    // ==========================================
    // Slack
    // ==========================================
    slack: {
        enabled: getEnvBoolean(process.env.SLACK_ENABLED),
        signingSecret: process.env.SLACK_SIGNING_SECRET,
    },

    // ==========================================
    // Mattermost
    // ==========================================
    mattermost: {
        enabled: getEnvBoolean(process.env.MATTERMOST_ENABLED),
        serverUrl: process.env.MATTERMOST_SERVER_URL,
        username: process.env.MATTERMOST_USERNAME,
        password: process.env.MATTERMOST_PASSWORD,
        token: process.env.MATTERMOST_TOKEN,
        roomTokenExpire: process.env.MATTERMOST_ROOM_TOKEN_EXPIRE,
    },

    // ==========================================
    // ChatGPT / OpenAI
    // ==========================================
    chatGPT: {
        enabled: getEnvBoolean(process.env.CHATGPT_ENABLED),
        basePath: process.env.CHATGPT_BASE_PATH,
        apiKey: process.env.CHATGPT_APIKEY,
        model: process.env.CHATGPT_MODEL || 'gpt-6-luna',
        max_tokens: parseInt(process.env.CHATGPT_MAX_TOKENS),
        temperature: parseFloat(process.env.CHATGPT_TEMPERATURE),
        // Reasoning models only (none|low|medium|high|xhigh|max), empty for non-reasoning models.
        // temperature is only sent when reasoning_effort is 'none' or empty.
        reasoning_effort: process.env.CHATGPT_REASONING_EFFORT ?? 'none',
    },

    // ==========================================
    // Chat Translation
    // ==========================================
    // Optional: each participant can pick a language in the chat and their outgoing
    // messages are translated before being sent, so others read them in that language.
    // Uses any OpenAI-compatible chat completions endpoint (OpenAI, self-hosted, etc.).
    // The text is sent to that endpoint; the API key stays on the server.
    //
    // - enabled         : Enable/disable chat translation [true/false] (default: false)
    // - basePath/apiKey/model/reasoningEffort : default to the CHATGPT_* values when not set
    // - maxChars        : Max characters per message to translate (default: 1000)
    // - maxTokens       : Max tokens of the translated answer (default: 1000)
    // - rateLimit       : Max translations per peer per minute (default: 20)
    chatTranslation: {
        enabled: getEnvBoolean(process.env.CHAT_TRANSLATION_ENABLED),
        basePath: process.env.CHAT_TRANSLATION_BASE_PATH || process.env.CHATGPT_BASE_PATH,
        apiKey: process.env.CHAT_TRANSLATION_APIKEY || process.env.CHATGPT_APIKEY,
        model: process.env.CHAT_TRANSLATION_MODEL || process.env.CHATGPT_MODEL || 'gpt-6-luna',
        reasoningEffort:
            process.env.CHAT_TRANSLATION_REASONING_EFFORT ?? process.env.CHATGPT_REASONING_EFFORT ?? 'none',
        maxChars: parseInt(process.env.CHAT_TRANSLATION_MAX_CHARS) || 1000,
        maxTokens: parseInt(process.env.CHAT_TRANSLATION_MAX_TOKENS) || 1000,
        rateLimit: parseInt(process.env.CHAT_TRANSLATION_RATE_LIMIT) || 20,
    },

    // ==========================================
    // GIF Search in chat (KLIPY)
    // ==========================================
    // Optional GIF picker in the chat, powered by KLIPY
    // (a free, drop-in replacement for the discontinued Tenor API).
    //
    // Setup:
    // 1. Create a free API key at https://partner.klipy.com/ (API Keys)
    // 2. Set KLIPY_API_ENABLED=true and KLIPY_API_KEY in your .env file
    // 3. Restart the server
    //
    // - enabled       : Enable/disable GIF search [true/false] (default: false)
    // - apiKey        : KLIPY app key. Per KLIPY's integration requirements, searches are
    //                   sent directly from the browser, so this key is shared with joined peers.
    // - contentFilter : Content safety level [off/low/medium/high] (default: 'high')
    //
    // Notes:
    // - Testing-mode keys are limited to 100 requests/hour; request Production access
    //   in the KLIPY Partner Panel to remove the limit.
    // - Attribution: the picker uses the required "Search KLIPY" placeholder and shows "Powered by KLIPY".
    //   See https://docs.klipy.com/attribution and https://docs.klipy.com/integration-requirements
    gifSearch: {
        enabled: getEnvBoolean(process.env.KLIPY_API_ENABLED),
        apiKey: process.env.KLIPY_API_KEY || '',
        contentFilter: process.env.KLIPY_CONTENT_FILTER || 'high',
    },

    // ==========================================
    // Whisper Speech-to-Text (server-side transcription)
    // ==========================================
    // Server-side audio transcription using an OpenAI-compatible Whisper
    // endpoint. Works with the official OpenAI API or any self-hosted,
    // OpenAI-compatible server (whisper.cpp server, faster-whisper, etc.).
    //
    // IMPORTANT: Whisper is a side-channel only. The browser records short
    // audio segments from a SECONDARY copy of the local microphone stream and
    // sends them here for transcription. It NEVER sits in the WebRTC media
    // path: the RTCPeerConnection audio track is untouched and keeps the
    // lowest possible latency. The resulting text is distributed to peers over
    // the existing WebRTC DataChannel, not through this server.
    //
    // - enabled        : Enable/disable Whisper transcription [true/false] (default: false)
    // - basePath       : OpenAI-compatible API endpoint (default: 'https://api.openai.com/v1/')
    //                    For a self-hosted server use e.g. 'http://localhost:8000/v1/'
    // - apiKey         : API secret key (ALWAYS store in .env, never sent to the browser).
    //                    May be empty for self-hosted servers that don't require auth.
    // - model          : Whisper model name (default: 'whisper-1')
    // - language       : Optional ISO-639-1 language hint (e.g. 'en'). Empty = auto-detect.
    // - segmentSeconds : Length of each recorded audio segment sent for transcription (default: 3)
    // - maxAudioBytes  : Reject audio segments larger than this (default: 25MB)
    whisper: {
        enabled: getEnvBoolean(process.env.WHISPER_ENABLED),
        basePath: process.env.WHISPER_BASE_PATH || 'https://api.openai.com/v1/',
        apiKey: process.env.WHISPER_API_KEY || '',
        model: process.env.WHISPER_MODEL || 'whisper-1',
        language: process.env.WHISPER_LANGUAGE || '',
        segmentSeconds: parseInt(process.env.WHISPER_SEGMENT_SECONDS) || 3,
        maxAudioBytes: parseInt(process.env.WHISPER_MAX_AUDIO_BYTES) || 25 * 1024 * 1024,
    },

    // ==========================================
    // IP Lookup
    // ==========================================
    ipLookup: {
        enabled: getEnvBoolean(process.env.IP_LOOKUP_ENABLED),
    },

    // ##########################################################
    // 8. MONITORING & NOTIFICATIONS
    // ##########################################################

    // ==========================================
    // Sentry
    // ==========================================
    sentry: {
        enabled: getEnvBoolean(process.env.SENTRY_ENABLED),
        dsn: process.env.SENTRY_DSN,
        tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.0'),
        logLevels: process.env.SENTRY_LOG_LEVELS
            ? process.env.SENTRY_LOG_LEVELS.split(',').map((level) => level.trim())
            : ['error'],
    },

    // ==========================================
    // Email
    // ==========================================
    email: {
        alert: process.env.EMAIL_ALERT === 'true' || false,
        host: process.env.EMAIL_HOST,
        port: Number(process.env.EMAIL_PORT),
        username: process.env.EMAIL_USERNAME,
        password: process.env.EMAIL_PASSWORD,
        from: process.env.EMAIL_FROM || process.env.EMAIL_USERNAME,
        sendTo: process.env.EMAIL_SEND_TO,
        https: process.env.HTTPS === 'true' || false,
        serverPort: process.env.PORT || 3000,
    },

    // ==========================================
    // Stats / Analytics
    // ==========================================
    stats: {
        enabled: process.env.STATS_ENABLED ? getEnvBoolean(process.env.STATS_ENABLED) : true,
        src: process.env.STATS_SCR || 'https://stats.mirotalk.com/script.js',
        id: process.env.STATS_ID || 'c7615aa7-ceec-464a-baba-54cb605d7261',
    },

    // ##########################################################
    // 9. UI CUSTOMIZATION (BRANDING)
    // ##########################################################

    // ==========================================
    // Branding (UI customizations)
    // ==========================================
    // Every value can be overridden via environment variables (see .env.template),
    // unset variables keep the defaults below. Set BRAND_HTML_INJECTION=false to
    // disable HTML injection and use static branding in the public/views folder.
    brand: {
        htmlInjection: getEnvBoolean(process.env.BRAND_HTML_INJECTION, true),
        app: {
            language: process.env.UI_LANGUAGE || 'zh', // https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes
            translationMode: process.env.UI_TRANSLATION_MODE || 'native', // UI: auto (native file else Google) | native (human files only, no Google, default) | google (always Google)
            name: process.env.APP_NAME || 'MiroTalk',
            title:
                process.env.APP_TITLE ||
                '<h1>MiroTalk</h1>免费的浏览器实时视频通话。<br />简单、安全、快速。',
            description:
                process.env.APP_DESCRIPTION ||
                '一键发起下一场视频通话，无需下载、插件或登录，直接开始交谈、发消息和共享屏幕。',
            joinDescription: process.env.JOIN_DESCRIPTION || '取个房间名。<br />这个怎么样？',
            joinButtonLabel: process.env.JOIN_BUTTON_LABEL || '加入房间',
            customizeRoomButtonLabel: process.env.CUSTOMIZE_BUTTON_LABEL || '自定义房间',
            joinLastLabel: process.env.JOIN_LAST_LABEL || '最近使用的房间：',
        },
        og: {
            type: process.env.OG_TYPE || 'website',
            siteName: process.env.OG_SITE_NAME || 'MiroTalk',
            title: process.env.OG_TITLE || 'MiroTalk P2P - 开源 WebRTC 视频通话与会议',
            description:
                process.env.OG_DESCRIPTION ||
                'MiroTalk P2P 是一个开源的 WebRTC 视频通话与会议平台，支持自托管部署。可直接在浏览器中进行快速的点对点视频通话，并提供屏幕共享、聊天、白板与协作功能。',
            image: process.env.OG_IMAGE_URL || 'https://p2p.mirotalk.com/images/preview.png',
            url: process.env.OG_URL || 'https://p2p.mirotalk.com',
        },
        site: {
            shortcutIcon: process.env.SITE_ICON_PATH || '../images/logo.svg',
            appleTouchIcon: process.env.APPLE_TOUCH_ICON_PATH || '../images/pwa/apple-touch-icon.png',
            landingTitle: process.env.SITE_TITLE || 'MiroTalk P2P - 开源 WebRTC 视频通话与会议',
            newCallTitle: process.env.NEW_CALL_TITLE || 'MiroTalk：免费安全的视频通话、聊天与屏幕共享',
            newCallRoomTitle: process.env.NEW_ROOM_TITLE || '取个房间名。<br />分享链接。<br />开始会议。',
            newCallRoomDescription:
                process.env.NEW_ROOM_DESC ||
                '每个房间都有专属的一次性链接。只需取个房间名并分享自定义链接，就这么简单。',
            loginTitle: process.env.LOGIN_TITLE || 'MiroTalk - 主持人保护，需要登录',
            loginHeading: process.env.LOGIN_HEADING || '欢迎回来',
            loginDescription: process.env.LOGIN_DESCRIPTION || '请输入您的登录凭据以继续。',
            loginButtonLabel: process.env.LOGIN_BUTTON_LABEL || '登录',
            joinRoomTitle: process.env.JOIN_ROOM_TITLE || '取个房间名。<br />分享链接。<br />开始会议。',
            joinRoomButtonLabel: process.env.JOIN_ROOM_BUTTON_LABEL || '加入房间',
            clientTitle: process.env.CLIENT_TITLE || 'MiroTalk WebRTC 视频通话、聊天室与屏幕共享',
            privacyPolicyTitle: process.env.PRIVACY_POLICY_TITLE || 'MiroTalk - 隐私政策',
            stunTurnTitle: process.env.STUN_TURN_TITLE || '测试 STUN/TURN 服务器。',
            notFoundTitle: process.env.NOT_FOUND_TITLE || 'MiroTalk - 404 页面未找到',
            waitingRoomTitle: process.env.WHO_ARE_YOU_TITLE || 'MiroTalk - 等待主持人开始会议',
            waitingRoomHeading: process.env.WHO_ARE_YOU_WAITING_ROOM_HEADING || '正在等待主持人…',
            waitingRoomDescription:
                process.env.WHO_ARE_YOU_WAITING_ROOM_DESCRIPTION ||
                '会议尚未开始。<br />主持人开启房间后，您将自动加入。',
            waitingRoomStatus: process.env.WHO_ARE_YOU_WAITING_ROOM_STATUS || '正在检查房间状态…',
            waitingRoomReady: process.env.WHO_ARE_YOU_WAITING_ROOM_READY || '房间已就绪！正在加入…',
            waitingRoomWaiting:
                process.env.WHO_ARE_YOU_WAITING_ROOM_WAITING || '正在等待主持人开始会议…',
            waitingRoomHostLink: process.env.WHO_ARE_YOU_WAITING_ROOM_HOST_LINK || '您是主持人吗？',
            waitingRoomLoginLink: process.env.WHO_ARE_YOU_WAITING_ROOM_LOGIN_LINK || '在此登录',
            waitingRoomElapsedJust: process.env.WHO_ARE_YOU_WAITING_ROOM_ELAPSED_JUST || '刚刚开始等待',
            waitingRoomElapsedMinutes: process.env.WHO_ARE_YOU_WAITING_ROOM_ELAPSED_MINUTES || '已等待 {minutes}',
            waitingRoomSongUrl: process.env.WHO_ARE_YOU_WAITING_ROOM_SONG_URL || '../sounds/waiting-music.mp3',
        },
        // Installable app (PWA): web app manifest (/manifest.webmanifest) + small service worker (/sw.js),
        // so the app can be installed on desktop and phones (own window, dock / home screen icon), without app stores.
        // Name and description come from app.name / app.description. Maskable icon = full-bleed, logo inside the center 80%.
        pwa: {
            enabled: getEnvBoolean(process.env.PWA_ENABLED, true),
            shortName: process.env.PWA_SHORT_NAME || '', // Home screen label (empty = app.name)
            themeColor: process.env.PWA_THEME_COLOR || '#0d0e12', // App window title bar color
            backgroundColor: process.env.PWA_BACKGROUND_COLOR || '#0d0e12', // Splash screen color
            icon192: process.env.PWA_ICON_192_PATH || '/images/pwa/icon-192.png',
            icon512: process.env.PWA_ICON_512_PATH || '/images/pwa/icon-512.png',
            iconMaskable: process.env.PWA_ICON_MASKABLE_PATH || '/images/pwa/icon-maskable-512.png',
        },
        html: {
            topSponsors: getEnvBoolean(process.env.SHOW_TOP_SPONSORS, true),
            about: getEnvBoolean(process.env.SHOW_LANDING_ABOUT, true),
            features: getEnvBoolean(process.env.SHOW_FEATURES, true),
            faq: getEnvBoolean(process.env.SHOW_FAQ, true),
            teams: getEnvBoolean(process.env.SHOW_TEAMS, true), // please keep me always true ;)
            tryEasier: getEnvBoolean(process.env.SHOW_TRY_EASIER, true),
            poweredBy: getEnvBoolean(process.env.SHOW_POWERED_BY, true),
            sponsors: getEnvBoolean(process.env.SHOW_SPONSORS, true),
            pastSponsors: getEnvBoolean(process.env.SHOW_PAST_SPONSORS, true),
            advertisers: getEnvBoolean(process.env.SHOW_ADVERTISERS, true),
            supportUs: getEnvBoolean(process.env.SHOW_SUPPORT_US, true),
            footer: getEnvBoolean(process.env.SHOW_FOOTER, true),
            version: getEnvBoolean(process.env.SHOW_VERSION, true), // show app version in landing footer
            appSwitcher: getEnvBoolean(process.env.SHOW_APP_SWITCHER), // MiroTalk apps switcher in landing nav (default hidden)
        },
        about: {
            imageUrl: process.env.ABOUT_IMAGE_URL || '../images/mirotalk-logo.gif',
            title: `WebRTC P2P v${packageJson.version}`,
            html: `
                <div class="about-content">
                    <p class="about-description">
                        直接在浏览器中安全地进行点对点视频会议。
                    </p>
                    <a
                        class="about-primary-action"
                        data-umami-event="About button"
                        href="${process.env.SUPPORT_URL || 'https://docs.mirotalk.com/sites/p2p'}"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <i class="fas fa-info-circle" aria-hidden="true"></i>
                        <span>${process.env.SUPPORT_TEXT || '关于'}</span>
                    </a>
                    <dl class="about-details">
                        <div>
                            <dt>${process.env.AUTHOR_LABEL || '作者'}</dt>
                            <dd>
                                <a
                                    id="linkedin-button"
                                    data-umami-event="Linkedin button"
                                    href="${process.env.LINKEDIN_URL || 'https://www.linkedin.com/in/miroslav-pejic-976a07101/'}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >${process.env.AUTHOR_NAME || 'Miroslav Pejic'}</a>
                            </dd>
                        </div>
                        <div>
                            <dt>${process.env.EMAIL_LABEL || '邮箱'}</dt>
                            <dd>
                                <a
                                    id="email-button"
                                    data-umami-event="Email button"
                                    href="mailto:${process.env.CONTACT_EMAIL || 'miroslav.pejic.85@gmail.com'}?subject=${process.env.EMAIL_SUBJECT || 'MiroTalk P2P 咨询'}"
                                >${process.env.CONTACT_EMAIL || 'miroslav.pejic.85@gmail.com'}</a>
                            </dd>
                        </div>
                    </dl>
                    <footer class="about-footer">
                        &copy; ${new Date().getFullYear()} ${process.env.COPYRIGHT_TEXT || 'MiroTalk P2P。保留所有权利。'}
                    </footer>
                </div>
            `,
        },
        // MiroTalk apps switcher links (visibility: html.appSwitcher / SHOW_APP_SWITCHER)
        appSwitcher: {
            domain: process.env.APP_SWITCHER_DOMAIN || 'mirotalk.com', // links default to https://{app}.{domain}/
            apps: process.env.APP_SWITCHER_APPS || 'sfu,p2p,c2c,bro,cme,cloud', // shown apps, in order (rnd and admin are opt-in)
            // Optional full URL per app, overrides the domain-based link (admin defaults to its docs page)
            urls: {
                sfu: process.env.APP_SWITCHER_SFU_URL || '',
                p2p: process.env.APP_SWITCHER_P2P_URL || '',
                c2c: process.env.APP_SWITCHER_C2C_URL || '',
                bro: process.env.APP_SWITCHER_BRO_URL || '',
                cme: process.env.APP_SWITCHER_CME_URL || '',
                rnd: process.env.APP_SWITCHER_RND_URL || '',
                cloud: process.env.APP_SWITCHER_CLOUD_URL || '',
                admin: process.env.APP_SWITCHER_ADMIN_URL || '',
            },
            docsUrl: process.env.APP_SWITCHER_DOCS_URL ?? 'https://docs.mirotalk.com/', // footer link, empty hides it
        },
        // https://docs.mirotalk.com/mirotalk-p2p/integration/#widgets-integration
        widget: {
            enabled: getEnvBoolean(process.env.WIDGET_ENABLED),
            roomId: process.env.WIDGET_ROOM_ID || 'support-room',
            theme: process.env.WIDGET_THEME || 'dark',
            widgetState: process.env.WIDGET_STATE || 'closed',
            widgetType: process.env.WIDGET_TYPE || 'support',
            supportWidget: {
                position: process.env.WIDGET_SUPPORT_POSITION || 'bottom-right',
                expertImages: process.env.WIDGET_SUPPORT_EXPERT_IMAGES
                    ? process.env.WIDGET_SUPPORT_EXPERT_IMAGES.split(',')
                          .map((url) => url.trim())
                          .filter(Boolean)
                    : [
                          'https://photo.cloudron.pocketsolution.net/uploads/original/95/7d/a5f7f7a2c89a5fee7affda5f013c.jpeg',
                      ],
                buttons: {
                    audio: getEnvBoolean(process.env.WIDGET_SUPPORT_BUTTON_AUDIO, true),
                    video: getEnvBoolean(process.env.WIDGET_SUPPORT_BUTTON_VIDEO, true),
                    screen: getEnvBoolean(process.env.WIDGET_SUPPORT_BUTTON_SCREEN, true),
                    chat: getEnvBoolean(process.env.WIDGET_SUPPORT_BUTTON_CHAT, true),
                    join: getEnvBoolean(process.env.WIDGET_SUPPORT_BUTTON_JOIN, true),
                },
                checkOnlineStatus: getEnvBoolean(process.env.WIDGET_SUPPORT_CHECK_ONLINE_STATUS),
                isOnline: getEnvBoolean(process.env.WIDGET_SUPPORT_IS_ONLINE, true),
                customMessages: {
                    heading: process.env.WIDGET_SUPPORT_HEADING || '需要帮助？',
                    subheading: process.env.WIDGET_SUPPORT_SUBHEADING || '立即获得我们专家团队的支持！',
                    connectText: process.env.WIDGET_SUPPORT_CONNECT_TEXT || '5 秒内接通',
                    onlineText: process.env.WIDGET_SUPPORT_ONLINE_TEXT || '我们在线',
                    offlineText: process.env.WIDGET_SUPPORT_OFFLINE_TEXT || '我们不在线',
                    poweredBy: process.env.WIDGET_SUPPORT_POWERED_BY || '由 MiroTalk 提供支持',
                },
            },
        },
        //...
    },

    // ==========================================
    // Themes
    // ==========================================
    /**
     * Theme definitions — CSS custom properties for each theme.
     * Admins can override individual themes or add new ones.
     * The client merges these with built-in defaults, so you
     * only need to specify the properties you want to change.
     * Dialog actions use --room-switch-accent / --dd-color and --select-bg.
     * Override --swal-confirm-bg and --swal-neutral-bg to customize them.
     * Button text contrast is selected automatically; destructive actions stay red.
     * Join meeting uses a darker accent with white text. --swal-join-bg and
     * --swal-join-hover-bg overrides are darkened if needed for text contrast.
     */
    themes: {
        /* Example: override dark theme background
        dark: {
            '--body-bg': 'radial-gradient(#1a1a2e, #0a0a14)',
            '--msger-bg': 'radial-gradient(#1a1a2e, #0a0a14)',
        },
        */
        /* Example: add a custom theme
        ocean: {
            '--body-bg': 'radial-gradient(#0d2137, #061220)',
            '--msger-bg': 'radial-gradient(#0d2137, #061220)',
            '--msger-private-bg': 'radial-gradient(#0d2137, #061220)',
            '--wb-bg': 'radial-gradient(#0d2137, #061220)',
            '--elem-border-color': '1px solid rgba(56, 189, 248, 0.15)',
            '--navbar-bg': 'rgba(6, 18, 32, 0.88)',
            '--select-bg': '#0f2a45',
            '--tab-btn-active': '#163d5e',
            '--box-shadow': '0px 4px 12px 0px rgba(0, 0, 0, 0.5)',
            '--left-msg-bg': '#112d4a',
            '--right-msg-bg': '#0a1f35',
            '--private-msg-bg': '#0e2540',
            '--btn-bar-bg-color': '#E0F2FE',
            '--btn-bar-color': '#061220',
            '--btns-bg-color': 'rgba(6, 18, 32, 0.75)',
            '--dd-color': '#38BDF8',
        },
        */
    },

    // ##########################################################
    // 10. UI BUTTONS
    // ##########################################################

    // ==========================================
    // UI Buttons
    // ==========================================
    /**
     * Configuration for controlling the visibility of buttons in the MiroTalk P2P client.
     * Set properties to true to show the corresponding buttons, or false to hide them.
     * Every button can also be hidden via environment variables (e.g. SHOW_AUDIO_BUTTON=false), see .env.template.
     * Unset variables keep the defaults below.
     * captionBtn, showSwapCameraBtn, showScreenShareBtn, showFullScreenBtn, showVideoPipBtn, showDocumentPipBtn -> (auto-detected).
     */
    buttons: {
        main: {
            showAudioBtn: getEnvBoolean(process.env.SHOW_AUDIO_BUTTON, true),
            showVideoBtn: getEnvBoolean(process.env.SHOW_VIDEO_BUTTON, true),
            showScreenBtn: getEnvBoolean(process.env.SHOW_SCREEN_BUTTON, true), // autodetected
            showMyHandBtn: getEnvBoolean(process.env.SHOW_RAISE_HAND, true),
            showChatRoomBtn: getEnvBoolean(process.env.SHOW_CHAT_BUTTON, true),
            showParticipantsBtn: getEnvBoolean(process.env.SHOW_PARTICIPANTS_BUTTON, true),
            showMySettingsBtn: getEnvBoolean(process.env.SHOW_SETTINGS, true),
            showExtraBtn: getEnvBoolean(process.env.SHOW_EXTRA_BUTTON, true),
            showShareQr: getEnvBoolean(process.env.SHOW_SHARE_ROOM_QR_ON_HOVER, true),
            showShareRoomBtn: getEnvBoolean(process.env.SHOW_SHARE_BUTTON, true), // For guests
            showHideMeBtn: getEnvBoolean(process.env.SHOW_HIDE_ME, true),
            showRecordStreamBtn: getEnvBoolean(process.env.SHOW_RECORD_BUTTON, true),
            showFullScreenBtn: getEnvBoolean(process.env.SHOW_FULLSCREEN_BUTTON, true),
            showRoomEmojiPickerBtn: getEnvBoolean(process.env.SHOW_EMOJI, true),
            showCaptionRoomBtn: getEnvBoolean(process.env.SHOW_CAPTION_BUTTON, true),
            showVoiceCommandsBtn: getEnvBoolean(process.env.SHOW_VOICE_COMMANDS_BUTTON, true), // Shown only if the browser supports the Web Speech API
            showWhiteboardBtn: getEnvBoolean(process.env.SHOW_WHITEBOARD, true),
            showEditorBtn: getEnvBoolean(process.env.SHOW_EDITOR_BUTTON, true),
            showPollBtn: getEnvBoolean(process.env.SHOW_POLL_BUTTON, true),
            showBreakoutBtn: getEnvBoolean(process.env.SHOW_BREAKOUT_ROOM_BUTTON, true), // Presenters only, shown when breakoutRooms.enabled (BREAKOUT_ROOMS_ENABLED)
            showSnapshotRoomBtn: getEnvBoolean(process.env.SHOW_SNAPSHOT, true),
            showFileShareBtn: getEnvBoolean(process.env.SHOW_FILE_SHARE_BUTTON, true),
            showShareMediaBtn: getEnvBoolean(process.env.SHOW_SHARE_MEDIA_BUTTON, true),
            showDocumentPipBtn: getEnvBoolean(process.env.SHOW_DOCUMENT_PIP, true),
            showAboutBtn: getEnvBoolean(process.env.SHOW_ABOUT, true), // Please keep me always true, Thank you!
        },
        chat: {
            showTogglePinBtn: getEnvBoolean(process.env.SHOW_CHAT_PIN, true),
            showMaxBtn: getEnvBoolean(process.env.SHOW_CHAT_MAXIMIZE, true),
            showSaveMessageBtn: getEnvBoolean(process.env.SHOW_CHAT_SAVE, true),
            showMarkDownBtn: getEnvBoolean(process.env.SHOW_CHAT_MARKDOWN, true),
            showGifBtn: getEnvBoolean(process.env.SHOW_CHAT_GIF, true), // Shown only when gifSearch (KLIPY) is enabled with an API key
            showTranslateBtn: getEnvBoolean(process.env.SHOW_CHAT_TRANSLATE, true), // Shown only when chatTranslation is enabled
            showChatGPTBtn: getEnvBoolean(process.env.CHATGPT_ENABLED, true),
            showFileShareBtn: getEnvBoolean(process.env.SHOW_CHAT_FILE_SHARE, true),
            showShareVideoAudioBtn: getEnvBoolean(process.env.SHOW_CHAT_SHARE_VIDEO_AUDIO, true),
            showParticipantsBtn: getEnvBoolean(process.env.SHOW_CHAT_PARTICIPANTS, true),
            chatTimeFormat: process.env.CHAT_TIME_FORMAT === '12h' ? '12h' : '24h', // Default, users can override it
        },
        caption: {
            showTogglePinBtn: getEnvBoolean(process.env.SHOW_CAPTION_PIN, true),
            showMaxBtn: getEnvBoolean(process.env.SHOW_CAPTION_MAXIMIZE, true),
        },
        settings: {
            showActiveRoomsBtn: getEnvBoolean(process.env.SHOW_ROOMS, true),
            showMicOptionsBtn: getEnvBoolean(process.env.SHOW_MIC_OPTIONS, true),
            showTabRoomPeerName: getEnvBoolean(process.env.SHOW_TAB_ROOM_PEER_NAME, true),
            showTabRoomParticipants: getEnvBoolean(process.env.SHOW_TAB_ROOM_PARTICIPANTS, true),
            showTabRoomSecurity: getEnvBoolean(process.env.SHOW_TAB_ROOM_SECURITY, true),
            showTabEmailInvitation: getEnvBoolean(process.env.SHOW_EMAIL_INVITE, true),
            showCaptionEveryoneBtn: getEnvBoolean(process.env.SHOW_CAPTION_EVERYONE, true),
            showMuteEveryoneBtn: getEnvBoolean(process.env.SHOW_MUTE_EVERYONE, true),
            showHideEveryoneBtn: getEnvBoolean(process.env.SHOW_HIDE_EVERYONE, true),
            showStopScreenEveryoneBtn: getEnvBoolean(process.env.SHOW_STOP_SCREEN_EVERYONE, true),
            showEjectEveryoneBtn: getEnvBoolean(process.env.SHOW_EJECT_EVERYONE, true),
            showLockRoomBtn: getEnvBoolean(process.env.SHOW_LOCK_ROOM, true),
            showUnlockRoomBtn: getEnvBoolean(process.env.SHOW_UNLOCK_ROOM, true),
            showJoinLockBtn: getEnvBoolean(process.env.SHOW_JOIN_LOCK, true),
            showLobbyBtn: getEnvBoolean(process.env.SHOW_LOBBY, true), // Presenters only
            showShortcutsBtn: getEnvBoolean(process.env.SHOW_KEYBOARD_SHORTCUTS, true),
            showRoomBackground: getEnvBoolean(process.env.SHOW_ROOM_BACKGROUND, true), // per-user image behind the video grid, stored only in the browser
            customNoiseSuppression: getEnvBoolean(process.env.CUSTOM_NOISE_SUPPRESSION_ENABLED, true),
            customNoiseSuppressionDefault: getEnvBoolean(process.env.CUSTOM_NOISE_SUPPRESSION_DEFAULT, true), // initial state, users can still toggle it
        },
        remote: {
            showAudioVolume: getEnvBoolean(process.env.SHOW_VOLUME_CONTROL, true),
            audioBtnClickAllowed: getEnvBoolean(process.env.REMOTE_AUDIO_BUTTON_CLICK_ALLOWED, true),
            videoBtnClickAllowed: getEnvBoolean(process.env.REMOTE_VIDEO_BUTTON_CLICK_ALLOWED, true),
            showVideoPipBtn: getEnvBoolean(process.env.ENABLE_PIP, true),
            showKickOutBtn: getEnvBoolean(process.env.SHOW_EJECT_BUTTON, true),
            showSnapShotBtn: getEnvBoolean(process.env.SHOW_SNAPSHOT_BUTTON, true),
            showFileShareBtn: getEnvBoolean(process.env.SHOW_SEND_FILE, true),
            showShareVideoAudioBtn: getEnvBoolean(process.env.SHOW_SEND_VIDEO, true),
            showGeoLocationBtn: getEnvBoolean(process.env.SHOW_GEO_LOCATION, true),
            showPrivateMessageBtn: getEnvBoolean(process.env.SHOW_SEND_MESSAGE, true),
            showZoomInOutBtn: getEnvBoolean(process.env.SHOW_ZOOM_BUTTON),
            showVideoFocusBtn: getEnvBoolean(process.env.SHOW_FOCUS_BUTTON, true),
        },
        local: {
            showVideoPipBtn: getEnvBoolean(process.env.ENABLE_PIP, true),
            showSnapShotBtn: getEnvBoolean(process.env.SHOW_SNAPSHOT_BUTTON, true),
            showVideoCircleBtn: getEnvBoolean(process.env.SHOW_VIDEO_CIRCLE_BUTTON, true),
            showZoomInOutBtn: getEnvBoolean(process.env.SHOW_ZOOM_BUTTON),
            showVideoFocusBtn: getEnvBoolean(process.env.SHOW_FOCUS_BUTTON, true),
        },
        whiteboard: {
            whiteboardLockBtn: getEnvBoolean(process.env.SHOW_WB_LOCK),
        },
    },
};
