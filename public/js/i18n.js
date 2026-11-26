'use strict';

/**
 * MiroTalk P2P - 房间内界面的人工（原生）翻译。
 *
 * 当配置的界面语言在 `public/lang/<lang>.json` 中存在原生语言文件时，使用该文件翻译
 * 房间内界面，并跳过 Google 翻译小组件（见 translate.js）。若不存在原生文件，
 * 则保持原有的运行时机器翻译（Google）不变。
 *
 * 命名空间（见 public/lang/README.md）：
 *   - tooltips : tippy 悬停提示（setTippy）
 *   - buttons  : 静态 HTML 中 <button> 元素的文字与属性
 *   - labels   : 其他静态 HTML 文本，以及 title/placeholder/aria-label 属性
 *   - dialogs  : SweetAlert（Swal.fire）的标题、按钮、占位符与正文
 *   - toasts   : snackbar/吐司通知（userLog / toastMessage / msgPopup）
 *
 * 各命名空间中的键均为英文原文。缺失的键会回退为英文原文（不会重新启用 Google 小组件）。
 *
 * 本仓库为中文分支：默认语言为 zh、翻译模式为 native。
 *
 * @link    GitHub: https://github.com/miroslavpejic85/mirotalk
 * @license AGPLv3
 */

(function () {
    const LANG_PATH = '../lang/';

    // 原生模式生效时，在房间内「语言」设置中显示的国旗与本地语言名。
    const LANG_DISPLAY = {
        en: { flag: '🇬🇧', name: 'English' },
        hu: { flag: '🇭🇺', name: 'Magyar' },
        es: { flag: '🇪🇸', name: 'Español' },
        fr: { flag: '🇫🇷', name: 'Français' },
        de: { flag: '🇩🇪', name: 'Deutsch' },
        pt: { flag: '🇵🇹', name: 'Português' },
        it: { flag: '🇮🇹', name: 'Italiano' },
        pl: { flag: '🇵🇱', name: 'Polski' },
        ru: { flag: '🇷🇺', name: 'Русский' },
        uk: { flag: '🇺🇦', name: 'Українська' },
        zh: { flag: '🇨🇳', name: '中文' },
        ja: { flag: '🇯🇵', name: '日本語' },
        th: { flag: '🇹🇭', name: 'ไทย' },
        ar: { flag: '🇸🇦', name: 'العربية' },
        hi: { flag: '🇮🇳', name: 'हिन्दी' },
        sr: { flag: '🇷🇸', name: 'Српски' },
        id: { flag: '🇮🇩', name: 'Bahasa Indonesia' },
        ko: { flag: '🇰🇷', name: '한국어' },
        tr: { flag: '🇹🇷', name: 'Türkçe' },
        bn: { flag: '🇧🇩', name: 'বাংলা' },
        ur: { flag: '🇵🇰', name: 'اردو' },
        vi: { flag: '🇻🇳', name: 'Tiếng Việt' },
        te: { flag: '🇮🇳', name: 'తెలుగు' },
        mr: { flag: '🇮🇳', name: 'मराठी' },
        ta: { flag: '🇮🇳', name: 'தமிழ்' },
        sw: { flag: '🇹🇿', name: 'Kiswahili' },
        fa: { flag: '🇮🇷', name: 'فارسی' },
    };

    const RTL_LANGS = new Set(['ar', 'ur', 'fa']);
    const ATTR_KEYS = ['title', 'placeholder', 'aria-label', 'data-tippy-content'];

    // 其文本内容绝不能被翻译的元素。
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);

    const state = {
        native: false,
        dict: null,
        lang: 'en',
        mode: 'google',
        modeSource: 'server',
        googleActive: false,
    };

    const NS_ORDER = ['tooltips', 'buttons', 'labels', 'dialogs', 'toasts'];

    const LANGUAGE_OVERRIDE_KEY = 'uiLanguageOverride';
    const MODE_OVERRIDE_KEY = 'uiTranslationModeOverride';
    const VALID_MODES = new Set(['auto', 'native', 'google']);

    /**
     * Resolve a translation for a given source string within a namespace.
     */
    function lookup(key, namespace) {
        const table = state.dict && state.dict[namespace];
        if (table) {
            const value = table[key] || table[key.replace(/\s+/g, ' ')];
            if (typeof value === 'string' && value.length > 0 && value !== key) return value;
        }
        return null;
    }

    /**
     * Translate a source string. Preserves surrounding whitespace of the original.
     */
    function translate(text, namespace) {
        if (!state.native || typeof text !== 'string' || text.length === 0) return text;
        const key = text.trim();
        if (key.length === 0) return text;
        // 优先使用指定命名空间（保留 "Cancel" 这类依赖上下文的译法），
        // 再依次回退到其他命名空间，这样只要某处存在该文案仍能翻译。
        let value = lookup(key, namespace);
        if (value === null) {
            for (const ns of NS_ORDER) {
                if (ns === namespace) continue;
                value = lookup(key, ns);
                if (value !== null) break;
            }
        }
        return value !== null ? text.replace(key, value) : text;
    }

    // 对外 API，供 translate.js 以及其他脚本（可选）使用。
    window.i18n = {
        /**
         * Resolves once the native decision is made.
         * @returns {Promise<boolean>} true if native mode is active.
         */
        ready: null,
        t: translate,
        isNative: () => state.native,
        getLang: () => state.lang,
        googleAllowed: true,
    };

    // ####################################################
    // 钩子（关键切入点）—— 不使用持续的 DOM 观察器
    // ####################################################

    let hookRetries = 0;

    function wrapTippy() {
        if (typeof window.tippy !== 'function') return false; // not loaded yet, retry
        if (window.tippy.__i18nWrapped) return true;
        const original = window.tippy;
        const wrapped = function (targets, options) {
            let source = null;
            if (options && typeof options.content === 'string') {
                source = options.content;
                options = Object.assign({}, options, { content: translate(options.content, 'tooltips') });
            }
            const inst = original(targets, options);
            // 记录原始内容，便于实时切换语言时重新翻译提示。
            if (source != null && inst) {
                const list = Array.isArray(inst) ? inst : [inst];
                for (const it of list) if (it) it.__i18nSrc = source;
            }
            return inst;
        };
        // 保留 tippy 的静态辅助方法（setDefaultProps、delegate、hideAll 等）。
        Object.assign(wrapped, original);
        wrapped.__i18nWrapped = true;
        window.tippy = wrapped;
        return true;
    }

    function wrapSwal() {
        if (typeof window.Swal === 'undefined' || !window.Swal) return false; // not loaded yet, retry
        if (window.Swal.__i18nWrapped) return true;
        const Swal = window.Swal;
        // 保留未绑定的原函数，使 Swal.mixin(...) 子类中的 `this` 不被改变
        // (toasts use Swal.mixin({toast:true,...}).fire(); binding to Swal would drop their params).
        const originalFire = Swal.fire;
        const SCALAR_FIELDS = [
            'title',
            'titleText',
            'text',
            'confirmButtonText',
            'cancelButtonText',
            'denyButtonText',
            'inputLabel',
            'inputPlaceholder',
            'footer',
        ];
        Swal.fire = function (...args) {
            const options = args[0];
            if (options && typeof options === 'object' && !Array.isArray(options)) {
                for (const field of SCALAR_FIELDS) {
                    if (typeof options[field] === 'string') {
                        options[field] = translate(options[field], 'dialogs');
                    }
                }
                // 翻译已渲染弹窗中的文本节点（可安全覆盖 `html` 正文）。
                const userDidOpen = options.didOpen;
                options.didOpen = function (popup) {
                    try {
                        translateTree(popup, 'dialogs');
                    } catch (err) {
                        console.warn('i18n Swal didOpen error', err.message);
                    }
                    if (typeof userDidOpen === 'function') userDidOpen(popup);
                };
            }
            return originalFire.apply(this, args);
        };
        Swal.__i18nWrapped = true;
        return true;
    }

    // 在共用的 SweetAlert 渲染之前，按 toasts 命名空间翻译反馈提示。
    function wrapToasts() {
        if (typeof window.userLog === 'function' && !window.userLog.__i18nWrapped) {
            const original = window.userLog;
            const wrapped = function (type, message, ...rest) {
                const translated = typeof message === 'string' ? translate(message, 'toasts') : message;
                return original.call(this, type, translated, ...rest);
            };
            wrapped.__i18nWrapped = true;
            window.userLog = wrapped;
        }
        if (typeof window.toastMessage === 'function' && !window.toastMessage.__i18nWrapped) {
            const original = window.toastMessage;
            const wrapped = function (icon, title, html, ...rest) {
                const t2 = typeof title === 'string' ? translate(title, 'toasts') : title;
                const h2 = typeof html === 'string' ? translate(html, 'toasts') : html;
                return original.call(this, icon, t2, h2, ...rest);
            };
            wrapped.__i18nWrapped = true;
            window.toastMessage = wrapped;
        }
        if (typeof window.msgPopup === 'function' && !window.msgPopup.__i18nWrapped) {
            const original = window.msgPopup;
            const wrapped = function (icon, message, ...rest) {
                const m2 = typeof message === 'string' ? translate(message, 'toasts') : message;
                return original.call(this, icon, m2, ...rest);
            };
            wrapped.__i18nWrapped = true;
            window.msgPopup = wrapped;
        }
        // client.js 稍后才声明这些函数；至少存在 userLog 时才报告就绪。
        return typeof window.userLog === 'function';
    }

    function installHooks() {
        // 逐个尝试安装，这样即使其他库仍在加载，先就绪的钩子也能装上。
        const tippyOk = wrapTippy();
        const swalOk = wrapSwal();
        const toastsOk = wrapToasts();
        if (!(tippyOk && swalOk && toastsOk) && hookRetries < 50) {
            hookRetries++;
            setTimeout(installHooks, 100);
        }
    }

    // ####################################################
    // 静态 DOM 处理（仅执行一次，保持结构不变）
    // ####################################################

    function namespaceFor(node) {
        const parent = node.parentElement;
        if (!parent) return 'labels';
        if (parent.closest('[data-tippy-root], .tippy-box')) return 'tooltips';
        if (parent.closest('button, [role="button"]')) return 'buttons';
        return 'labels';
    }

    function shouldSkip(element) {
        if (!element) return false;
        if (SKIP_TAGS.has(element.tagName)) return true;
        if (element.classList && element.classList.contains('notranslate')) return true;
        if (element.getAttribute && element.getAttribute('translate') === 'no') return true;
        if (element.hasAttribute && element.hasAttribute('data-i18n-skip')) return true;
        return false;
    }

    function translateAttributes(element) {
        const ns = element.closest('[data-tippy-root], .tippy-box')
            ? 'tooltips'
            : element.closest('button, [role="button"]')
              ? 'buttons'
              : 'labels';
        for (const attr of ATTR_KEYS) {
            const current = element.getAttribute(attr);
            if (typeof current !== 'string' || current.trim().length === 0) continue;
            // 保留原始值，便于切换语言时从英文重新翻译。
            const prop = '__i18nAttr_' + attr;
            const source = element[prop] != null ? element[prop] : current;
            const next = translate(source, ns);
            if (next !== current) {
                if (element[prop] == null) element[prop] = source;
                element.setAttribute(attr, next);
            }
        }
    }

    function translateTextNode(node) {
        const parent = node.parentElement;
        if (!parent || shouldSkip(parent)) return;
        if (parent.closest('.notranslate, [translate="no"], [data-i18n-skip]')) return;
        const source = node.__i18nSrc != null ? node.__i18nSrc : node.nodeValue;
        const next = translate(source, namespaceFor(node));
        if (next !== node.nodeValue) {
            if (node.__i18nSrc == null) node.__i18nSrc = source;
            node.nodeValue = next;
        }
    }

    function translateTree(root, forcedNamespace) {
        if (!root) return;
        // 根节点及其后代节点上的属性。
        const elements = root.nodeType === Node.ELEMENT_NODE ? [root, ...root.querySelectorAll('*')] : [];
        for (const el of elements) {
            if (shouldSkip(el)) continue;
            translateAttributes(el);
        }
        // 文本节点。
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                if (!node.nodeValue || node.nodeValue.trim().length === 0) return NodeFilter.FILTER_REJECT;
                const parent = node.parentElement;
                if (!parent || shouldSkip(parent)) return NodeFilter.FILTER_REJECT;
                if (parent.closest('.notranslate, [translate="no"], [data-i18n-skip]')) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            },
        });
        const nodes = [];
        let current;
        while ((current = walker.nextNode())) nodes.push(current);
        for (const node of nodes) {
            if (forcedNamespace) {
                const parent = node.parentElement;
                const ns = parent && parent.closest('button, [role="button"]') ? 'buttons' : forcedNamespace;
                const source = node.__i18nSrc != null ? node.__i18nSrc : node.nodeValue;
                const next = translate(source, ns);
                if (next !== node.nodeValue) {
                    if (node.__i18nSrc == null) node.__i18nSrc = source;
                    node.nodeValue = next;
                }
            } else {
                translateTextNode(node);
            }
        }
    }

    function applyStatic() {
        translateTree(document.body);
    }

    // 翻译加载后新增的内容（设备菜单、聊天列表、参会者菜单、提示）。
    // 保持结构不变：只改文本节点值与已知属性，因此不会造成观察器循环
    // (characterData/attributes are not observed) and no broken event handlers.
    let observer = null;

    function installObserver() {
        if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
        observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    try {
                        if (node.nodeType === Node.ELEMENT_NODE) translateTree(node);
                        else if (node.nodeType === Node.TEXT_NODE) translateTextNode(node);
                    } catch (err) {
                        console.warn('i18n observer error', err.message);
                    }
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    // 将已创建的 tippy 提示更新为当前语言（使用记录的原始内容）。
    function refreshTooltips() {
        const elements = document.querySelectorAll('*');
        for (const el of elements) {
            const inst = el._tippy;
            if (inst && inst.__i18nSrc != null && typeof inst.setContent === 'function') {
                try {
                    inst.setContent(translate(inst.__i18nSrc, 'tooltips'));
                } catch (err) {
                    /* ignore */
                }
            }
        }
    }

    // 实时切换语言（无需刷新）：加载词典后，用记录的原始内容重新翻译页面。
    async function applyLanguage(lang) {
        state.lang = lang;
        try {
            if (lang === configLang()) localStorage.removeItem(LANGUAGE_OVERRIDE_KEY);
            else localStorage.setItem(LANGUAGE_OVERRIDE_KEY, lang);
        } catch (e) {
            console.warn('i18n: cannot persist language choice', e.message);
        }

        if (lang === 'en') {
            state.native = false;
            state.dict = null;
        } else {
            try {
                const response = await fetch(`${LANG_PATH}${encodeURIComponent(lang)}.json`, { cache: 'no-cache' });
                const data = response.ok ? await response.json() : null;
                if (data && typeof data === 'object' && Object.keys(data).length > 0) {
                    state.dict = data;
                    state.native = true;
                } else {
                    state.native = false;
                    state.dict = null;
                }
            } catch (error) {
                console.warn(`i18n: cannot load "${lang}"`, error.message);
                state.native = false;
                state.dict = null;
            }
        }

        updateDocumentLanguage();
        translateTree(document.body);
        refreshTooltips();
    }

    function updateDocumentLanguage() {
        const lang = state.native ? state.lang : 'en';
        document.documentElement.lang = lang;
        document.documentElement.dir = RTL_LANGS.has(lang) ? 'rtl' : 'ltr';
    }

    function getOverride() {
        try {
            return localStorage.getItem(LANGUAGE_OVERRIDE_KEY);
        } catch (e) {
            return null;
        }
    }

    function normalizeMode(mode) {
        return VALID_MODES.has(mode) ? mode : null;
    }

    function getModeOverride() {
        try {
            return normalizeMode(localStorage.getItem(MODE_OVERRIDE_KEY));
        } catch (e) {
            return null;
        }
    }

    // brand 在 brand.js 中以 `let` 声明（共享的全局词法绑定，而非 window.brand）。
    function getBrand() {
        try {
            return typeof brand !== 'undefined' && brand ? brand : {};
        } catch (e) {
            return {};
        }
    }

    function configLang() {
        const b = getBrand();
        return (b.app && b.app.language) || 'en';
    }

    // translationMode（对应 config.brand.app.translationMode）：auto | native | google。
    // 向后兼容：未设置时使用 Google 机器翻译（原生翻译之前的行为）。
    function configMode() {
        const b = getBrand();
        return normalizeMode(b.app && b.app.translationMode) || 'google';
    }

    function resolveMode() {
        const override = getModeOverride();
        if (override) return { mode: override, source: 'browser' };
        return { mode: configMode(), source: 'server' };
    }

    // 浏览器级覆盖（通过房间内选择器设置）优先于服务端语言。
    function resolveLang() {
        const override = getOverride();
        if (override && (override === 'en' || LANG_DISPLAY[override])) return override;
        return configLang();
    }

    async function applyMode(chosen, currentMode) {
        const mode = normalizeMode(chosen);
        if (!mode || mode === currentMode) return false;

        const confirmTitle =
            window.i18n?.t('Apply translation mode change?', 'dialogs') || 'Apply translation mode change?';
        const confirmText =
            window.i18n?.t('Changing translation mode requires reloading the page. Continue?', 'dialogs') ||
            'Changing translation mode requires reloading the page. Continue?';
        const confirmButton =
            window.i18n?.t('Apply and reload', 'dialogs') ||
            window.i18n?.t('Apply and reload', 'buttons') ||
            'Apply and reload';
        const cancelButton = window.i18n?.t('Cancel', 'dialogs') || window.i18n?.t('Cancel', 'buttons') || 'Cancel';

        let confirmed = false;
        if (window.Swal && typeof window.Swal.fire === 'function') {
            const result = await window.Swal.fire({
                icon: 'question',
                title: confirmTitle,
                text: confirmText,
                background: 'var(--body-bg, rgba(0, 0, 0, 0.7))',
                color: 'var(--white, #fff)',
                showClass: { popup: 'animate__animated animate__fadeInDown' },
                hideClass: { popup: 'animate__animated animate__fadeOutUp' },
                showCancelButton: true,
                confirmButtonText: confirmButton,
                cancelButtonText: cancelButton,
            });
            confirmed = !!result?.isConfirmed;
        } else {
            confirmed = window.confirm(`${confirmTitle}\n\n${confirmText}`);
        }

        if (!confirmed) return false;

        try {
            const cfgMode = configMode();
            if (mode === cfgMode) localStorage.removeItem(MODE_OVERRIDE_KEY);
            else localStorage.setItem(MODE_OVERRIDE_KEY, mode);
        } catch (e) {
            console.warn('i18n: cannot persist translation mode override', e.message);
        }

        const message =
            window.i18n?.t('Translation mode changed. Reloading the page...', 'toasts') ||
            'Translation mode changed. Reloading the page...';

        if (typeof userLog === 'function') {
            userLog('info', message, 'top-end', 1800);
            setTimeout(() => location.reload(), 700);
            return;
        }

        if (window.Swal && typeof window.Swal.fire === 'function') {
            window.Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'info',
                title: message,
                showConfirmButton: false,
                timer: 1800,
                timerProgressBar: true,
            });
            setTimeout(() => location.reload(), 700);
            return true;
        }

        location.reload();
        return true;
    }

    function renderModeSelect(currentMode, currentSource) {
        const container = document.getElementById('tabLanguages');
        if (!container || document.getElementById('i18nModeSelect')) return;

        // 与上方「语言」字段相同的卡片布局。
        const section = document.createElement('div');
        section.className = 'settings-field notranslate';

        const title = document.createElement('div');
        title.className = 'title';
        const titleIcon = document.createElement('i');
        titleIcon.className = 'fa-solid fa-language';
        const titleText = document.createElement('p');
        const titleLabel = window.i18n?.t('Translation mode:', 'labels') || 'Translation mode:';
        titleText.textContent = titleLabel.replace(/\s*[:：]\s*$/, '');
        title.appendChild(titleIcon);
        title.appendChild(titleText);
        section.appendChild(title);

        const modeSelect = document.createElement('select');
        modeSelect.id = 'i18nModeSelect';
        modeSelect.className = 'form-select text-light bg-dark notranslate';
        modeSelect.style.cssText = 'max-width:280px;margin-top:4px;';

        const autoOption = document.createElement('option');
        autoOption.value = 'auto';
        autoOption.textContent =
            window.i18n?.t('Auto (native when available)', 'labels') || 'Auto (native when available)';
        modeSelect.appendChild(autoOption);

        const nativeOption = document.createElement('option');
        nativeOption.value = 'native';
        nativeOption.textContent = window.i18n?.t('Native only', 'labels') || 'Native only';
        modeSelect.appendChild(nativeOption);

        const googleOption = document.createElement('option');
        googleOption.value = 'google';
        googleOption.textContent = window.i18n?.t('Google Translate', 'labels') || 'Google Translate';
        modeSelect.appendChild(googleOption);

        modeSelect.value = currentMode;
        section.appendChild(modeSelect);

        const source = document.createElement('p');
        source.className = 'settings-field-hint notranslate';
        const sourceLabel =
            currentSource === 'browser'
                ? window.i18n?.t('Current source: saved browser preference', 'labels') ||
                  'Current source: saved browser preference'
                : window.i18n?.t('Current source: default setting', 'labels') || 'Current source: default setting';
        source.textContent = sourceLabel;
        section.appendChild(source);

        let previousMode = currentMode;
        modeSelect.addEventListener('change', async () => {
            const chosen = modeSelect.value;
            const applied = await applyMode(chosen, previousMode);
            if (!applied) {
                modeSelect.value = previousMode;
                return;
            }
            previousMode = chosen;
        });

        container.appendChild(section);
    }

    // 房间内语言选择器（人工翻译的语言 + 英语）。可实时切换，无需刷新。
    function renderLanguageSelect(current) {
        const container = document.getElementById('tabLanguages');
        if (!container || document.getElementById('i18nLanguageSelect')) return;
        const select = document.createElement('select');
        select.id = 'i18nLanguageSelect';
        select.className = 'form-select text-light bg-dark notranslate';
        select.style.cssText = 'max-width:280px;margin-top:4px;';

        let matched = false;
        for (const code of Object.keys(LANG_DISPLAY)) {
            const info = LANG_DISPLAY[code];
            const opt = document.createElement('option');
            opt.value = code;
            opt.textContent = `${info.flag} ${info.name}`;
            if (code === current) {
                opt.selected = true;
                matched = true;
            }
            select.appendChild(opt);
        }
        // 若当前语言是机器翻译（无原生文件），也要正确回显。
        if (!matched) {
            const opt = document.createElement('option');
            opt.value = current;
            opt.textContent = `🌐 ${current}`;
            opt.selected = true;
            select.appendChild(opt);
        }
        // 始终提供服务器默认语言，便于把已保存的覆盖重置回去。
        const cfg = configLang();
        if (cfg !== 'en' && !LANG_DISPLAY[cfg] && cfg !== current) {
            const opt = document.createElement('option');
            opt.value = cfg;
            opt.textContent = `🌐 ${cfg}`;
            select.appendChild(opt);
        }

        select.addEventListener('change', () => {
            const chosen = select.value;
            // 机器翻译（无原生文件）的语言需要刷新页面才能加载 Google；原生/英语可实时切换。
            const needsGoogle = chosen !== 'en' && !LANG_DISPLAY[chosen];
            if (state.googleActive || needsGoogle) {
                try {
                    if (chosen === configLang()) localStorage.removeItem(LANGUAGE_OVERRIDE_KEY);
                    else localStorage.setItem(LANGUAGE_OVERRIDE_KEY, chosen);
                } catch (e) {
                    console.warn('i18n: cannot persist language choice', e.message);
                }
                location.reload();
                return;
            }
            applyLanguage(chosen);
        });

        // 把下拉框放在「语言：」标题正下方（避免其下方出现空 <br> 间隙）。
        const title = container.querySelector('.title');
        if (title) title.insertAdjacentElement('afterend', select);
        else container.appendChild(select);
    }

    // google 模式下由 Google 下拉框充当切换器，因此在「语言」标签页中显示它
    // (translate.css hides #google_translate_element by default).
    function revealGoogleWidget() {
        const el = document.getElementById('google_translate_element');
        if (el) el.style.setProperty('display', 'block', 'important');
    }

    // ####################################################
    // 初始化
    // ####################################################

    function whenBrandReady() {
        return new Promise((resolve) => {
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                resolve();
            };
            if (window.brandReady) return finish();
            document.addEventListener('brand:ready', finish, { once: true });
            // 兜底：brand 已就绪或 brand.js 不存在时也能继续。
            setTimeout(finish, 2000);
        });
    }

    function whenDomReady() {
        return new Promise((resolve) => {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
            } else {
                resolve();
            }
        });
    }

    window.i18n.ready = (async function init() {
        await whenBrandReady();

        const { mode, source } = resolveMode();
        state.mode = mode;
        state.modeSource = source;
        const lang = resolveLang();
        state.lang = lang;

        // 'google' forces machine translation; 'auto'/'native' try the human file first.
        if (mode !== 'google' && lang !== 'en') {
            try {
                const response = await fetch(`${LANG_PATH}${encodeURIComponent(lang)}.json`, { cache: 'no-cache' });
                if (response.ok) {
                    const data = await response.json();
                    if (data && typeof data === 'object' && Object.keys(data).length > 0) {
                        state.dict = data;
                        state.native = true;
                    }
                }
            } catch (error) {
                console.warn(`i18n: no native language file for "${lang}"`, error.message);
            }
        }

        // 是否允许 translate.js 加载 Google 小组件。
        // 英语无需翻译，因此 'auto' 仅对没有原生文件的非英语语言使用 Google。
        const googleAllowed = mode === 'google' ? true : mode === 'native' ? false : lang !== 'en' && !state.native;
        window.i18n.googleAllowed = googleAllowed;
        state.googleActive = googleAllowed && lang !== 'en' && !state.native;

        if (state.native) console.log(`i18n: native translation active for "${lang}" (mode: ${mode})`);

        await whenDomReady();
        renderModeSelect(mode, source);

        if (!googleAllowed) updateDocumentLanguage();

        if (state.native) {
            // 原生人工翻译：安装钩子、静态处理、语言选择器、观察器。
            installHooks();
            applyStatic();
            renderLanguageSelect(lang);
            installObserver();
        } else if (mode === 'google' || state.googleActive) {
            // Google 机器翻译由该小组件充当切换器（默认/向后兼容）→ 显示其下拉框。
            revealGoogleWidget();
        } else {
            // 'native'/'auto' mode with English (or no native file): native picker only.
            installHooks();
            renderLanguageSelect(lang);
            installObserver();
        }

        return state.native;
    })();
})();
