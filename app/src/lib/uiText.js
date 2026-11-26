'use strict';

/**
 * Minimal server-side UI text localization.
 *
 * English source strings stay the keys; when the configured UI language is Chinese
 * (brand.app.language, e.g. "zh"), the matching Chinese value is returned. For any
 * other language the original English text is returned unchanged, so API clients and
 * integrations keep a stable English contract by default.
 */

const config = require('../config');

const ZH = {
    // Generic / HTTP
    Forbidden: '禁止访问',
    'Access denied from this IP address.': '该 IP 地址的访问已被拒绝。',
    'Invalid JSON': '无效的 JSON',
    Unauthorized: '未授权',
    'Unauthorized!': '未授权！',
    'Internal server error': '服务器内部错误',
    'This endpoint has been disabled. Please contact the administrator for further information.':
        '该接口已停用，如需了解更多信息请联系管理员。',
    'Invalid URL encoding': '无效的 URL 编码',

    // Rooms / auth
    'Invalid room': '无效的房间',
    'Room not found': '房间不存在',
    'Direct Room Join: Missing mandatory room parameter!': '直接加入房间：缺少必填的房间参数！',
    'Invalid Room name!\nPath traversal pattern detected!': '无效的房间名称！检测到路径穿越模式！',
    'Direct Room Join Unauthorized': '直接加入房间未获授权',
    'Invalid Token': '无效的令牌',
    'Room not allowed for this user': '该用户无权进入此房间',
    'Missing username or password': '缺少用户名或密码',
    'Invalid password': '密码错误',
    unauthorized: '未授权',

    // AI features
    'ChatGPT seems disabled, try later!': 'ChatGPT 似乎已停用，请稍后再试！',
    'Whisper transcription is disabled. Please try again later!': 'Whisper 转录已停用，请稍后再试！',
    'Chat translation is disabled': '聊天翻译已停用',
    'Unsupported language': '不支持的语言',
    'Nothing to translate': '没有可翻译的内容',
    'Too many translation requests, please slow down': '翻译请求过于频繁，请放慢速度',
    'Translation failed': '翻译失败',

    // Server lifecycle
    'MiroTalk is updating. You may be briefly disconnected while the server restarts. Please reconnect in a moment.':
        'MiroTalk 正在更新，服务器重启期间可能会短暂断开连接，请稍后重新连接。',

    // Polls
    'Invalid request': '无效的请求',
    'The question is required': '请填写问题',
    'At least 2 different options are required': '至少需要 2 个不同选项',
    'Too many options': '选项过多',
    'The maximum number of polls has been reached': '已达到投票数量上限',
    'Poll not found': '投票不存在',
    'The poll is closed': '投票已关闭',

    // Quizzes
    'Every question needs a text': '每道题都需要题目内容',
    'Mark the correct answer of every question': '请为每道题标记正确答案',
    'The quiz title is required': '请填写测验标题',
    'At least one question is required': '至少需要 1 道题',
    'Too many questions': '题目过多',
    'The maximum number of quizzes has been reached': '已达到测验数量上限',
    'Quiz not found': '测验不存在',
    'The quiz has already started': '测验已开始',
    'This is the last question': '这已是最后一题',
    'This question is no longer accepting answers': '该题已不再接受作答',

    // Breakout rooms
    'Breakout rooms cannot be nested': '分组讨论室不能嵌套',
    'Breakout rooms are already open': '分组讨论室已开启',
    'At least 1 room is required': '至少需要 1 个房间',
    'Too many rooms': '房间过多',
    'Invalid duration': '无效的时长',
    'Not allowed': '不允许',

    // Integrations
    'Failed to create meeting': '创建会议失败',

    // Email template
    'New user join': '新用户加入',
    User: '用户',
    Os: '操作系统',
    Browser: '浏览器',
    Room: '房间',
    'Date, Time': '日期与时间',
};

function uiLanguage() {
    try {
        const brand = config && config.brand;
        return (brand && brand.app && brand.app.language) || 'en';
    } catch (error) {
        return 'en';
    }
}

function isChinese() {
    return /^zh\b|^zh-/i.test(String(uiLanguage()));
}

/**
 * Translate a server-side UI string to the configured language.
 * Unknown strings and non-Chinese languages fall back to the original English text.
 * @param {string} text
 * @returns {string}
 */
function t(text) {
    if (typeof text !== 'string') return text;
    if (!isChinese()) return text;
    return ZH[text] || text;
}

module.exports = { t, uiLanguage, isChinese };
