const axios = require('axios');

const TMDB_API = 'https://api.themoviedb.org';
const TIMEOUT_MS = 10000;
const EDGE_CACHE_SECONDS = 600;      // Vercel 边缘缓存 10 分钟
const PROXY_TOKEN = process.env.PROXY_TOKEN || '';   // 可选：设置后客户端需带 X-Proxy-Token
const RATE_LIMIT_PER_MIN = 120;      // 每实例每分钟每 IP 上限（best-effort）

// 进程内限流：Serverless 多实例不共享，仅作最低限度的滥用威慑
const hits = new Map();

function isRateLimited(ip) {
    const now = Date.now();
    const rec = hits.get(ip);
    if (!rec || now - rec.start > 60000) {
        hits.set(ip, { start: now, count: 1 });
        return false;
    }
    rec.count += 1;
    // 防止内存无界增长
    if (hits.size > 5000) {
        for (const [k, v] of hits) if (now - v.start > 60000) hits.delete(k);
    }
    return rec.count > RATE_LIMIT_PER_MIN;
}

module.exports = async (req, res) => {
    // ---- CORS ----
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Proxy-Token');

    if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
    }
    if (req.method !== 'GET') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }

    // ---- 可选鉴权：配置 PROXY_TOKEN 后生效，未配置则保持开放（向后兼容）----
    if (PROXY_TOKEN && req.headers['x-proxy-token'] !== PROXY_TOKEN) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    // ---- best-effort 限流 ----
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    if (isRateLimited(ip)) {
        res.setHeader('Retry-After', '60');
        res.status(429).json({ error: 'Too many requests' });
        return;
    }

    try {
        const path = req.url || '';

        // ---- 路径安全：只接受以 / 开头的相对路径，且解析后 host 必须是 TMDB ----
        if (!path.startsWith('/')) {
            res.status(400).json({ error: 'Invalid path' });
            return;
        }
        const target = new URL(path, TMDB_API);
        if (target.origin !== TMDB_API) {
            res.status(400).json({ error: 'Invalid host' });
            return;
        }

        const authHeader = req.headers.authorization;
        const config = { timeout: TIMEOUT_MS };
        if (authHeader) {
            config.headers = { Authorization: authHeader };
        }

        const upstream = await axios.get(target.toString(), config);

        // ---- 缓存：交给 Vercel 边缘 CDN，不再用进程内 Map（Serverless 冷启动即失效、多实例不共享）----
        // 带 Authorization 的响应按用户区分，禁止共享缓存，避免串号
        if (authHeader) {
            res.setHeader('Cache-Control', 'private, no-store');
        } else if (upstream.status === 200) {
            res.setHeader('Cache-Control', `public, s-maxage=${EDGE_CACHE_SECONDS}, stale-while-revalidate=86400`);
        }

        res.status(upstream.status).json(upstream.data);
    } catch (err) {
        const status = err.response?.status;
        // 只透传 TMDB 标准错误中的 message / code，不回显 axios 内部信息与上游原始 body
        const safe = err.response?.data?.status_message
            ? {
                error: err.response.data.status_message,
                status_code: err.response.data.status_code
            }
            : { error: 'Upstream request failed' };
        res.status(status >= 400 && status < 600 ? status : 502).json(safe);
    }
};
