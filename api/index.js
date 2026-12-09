const axios = require('axios');

const TMDB_API = 'https://api.themoviedb.org';
const AUTH_ENABLED = Boolean(process.env.PROXY_TOKEN);

function htmlPage() {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TMDB Proxy · 部署状态</title>
<style>
  :root {
    --bg: #0f1115; --card: #181b22; --line: #282d38;
    --fg: #e8eaed; --sub: #9aa0aa; --ok: #3fb950;
    --warn: #d29922; --bad: #f85149; --accent: #58a6ff;
  }
  @media (prefers-color-scheme: light) {
    :root {
      --bg: #f6f8fa; --card: #ffffff; --line: #d8dee4;
      --fg: #1f2328; --sub: #656d76; --ok: #1a7f37;
      --warn: #9a6700; --bad: #cf222e; --accent: #0969da;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--fg);
    font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
    line-height: 1.6; padding: 40px 20px; }
  .wrap { max-width: 720px; margin: 0 auto; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .lead { color: var(--sub); margin: 0 0 24px; font-size: 14px; }
  .status { display: flex; align-items: center; gap: 12px;
    background: var(--card); border: 1px solid var(--line);
    border-radius: 12px; padding: 20px 24px; margin-bottom: 16px; }
  .dot { width: 12px; height: 12px; border-radius: 50%; background: var(--sub); flex: none; }
  .dot.ok { background: var(--ok); }
  .dot.warn { background: var(--warn); }
  .dot.bad { background: var(--bad); }
  .status strong { font-size: 17px; }
  .status small { color: var(--sub); display: block; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
  .card { background: var(--card); border: 1px solid var(--line);
    border-radius: 10px; padding: 16px 18px; }
  .card .k { color: var(--sub); font-size: 12px; }
  .card .v { font-size: 15px; margin-top: 4px; }
  .v.ok { color: var(--ok); } .v.warn { color: var(--warn); } .v.bad { color: var(--bad); }
  pre { background: var(--card); border: 1px solid var(--line); border-radius: 10px;
    padding: 16px; overflow-x: auto; font-size: 12px; margin: 0 0 16px; }
  .row { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; }
  button { background: var(--accent); color: #fff; border: 0; border-radius: 8px;
    padding: 9px 18px; font-size: 14px; cursor: pointer; }
  button:disabled { opacity: .6; cursor: default; }
  code { color: var(--accent); }
  footer { color: var(--sub); font-size: 12px; margin-top: 28px; }
  @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<div class="wrap">
  <h1>TMDB Proxy</h1>
  <p class="lead">Vercel 代理服务 · 部署状态自检</p>

  <div class="status">
    <span class="dot" id="dot"></span>
    <div>
      <strong id="headline">正在检测…</strong>
      <small id="detail">正在请求健康检查接口</small>
    </div>
  </div>

  <div class="grid" id="grid" style="display:none">
    <div class="card"><div class="k">服务运行</div><div class="v" id="c-runtime">—</div></div>
    <div class="card"><div class="k">TMDB 出站连通</div><div class="v" id="c-upstream">—</div></div>
    <div class="card"><div class="k">访问鉴权</div><div class="v" id="c-auth">—</div></div>
    <div class="card"><div class="k">缓存策略</div><div class="v" id="c-cache">—</div></div>
  </div>

  <div class="row">
    <button id="btn" onclick="load()">重新检测</button>
    <span style="color:var(--sub);font-size:12px" id="ts"></span>
  </div>

  <div class="k" style="color:var(--sub);font-size:12px;margin-bottom:6px">调用示例</div>
  <pre>API      https://你的域名/3/movie/550?api_key=你的KEY
图片     https://你的域名/t/p/w500/xxx.jpg
健康检查 https://你的域名/health</pre>

  <footer>数据源 api.themoviedb.org / image.tmdb.org · 项目基于 imaliang/tmdb-proxy 修改</footer>
</div>
<script>
function cls(v) {
  if (v === 'ok' || v === 'enabled' || v === 'reachable') return 'ok';
  if (v === 'disabled') return 'warn';
  if (v === 'unreachable') return 'bad';
  return '';
}
function label(v) {
  var map = { ok: '正常', reachable: '正常', enabled: '已开启', disabled: '未开启', unreachable: '不通' };
  return map[v] || v;
}
async function load() {
  var btn = document.getElementById('btn');
  btn.disabled = true;
  document.getElementById('headline').textContent = '正在检测…';
  try {
    var r = await fetch('/health', { cache: 'no-store' });
    var d = await r.json();
    var c = d.checks || {};
    var level = d.status === 'ok' ? 'ok' : (d.status === 'degraded' ? 'warn' : 'bad');
    document.getElementById('dot').className = 'dot ' + level;
    document.getElementById('headline').textContent =
      d.status === 'ok' ? '部署成功 · 服务正常' : '服务已启动，但上游异常';
    document.getElementById('detail').textContent = '接口地址：/health';
    ['runtime', 'upstream', 'auth', 'cache'].forEach(function (k) {
      var el = document.getElementById('c-' + k);
      el.textContent = (k === 'cache') ? c[k] : label(c[k]);
      if (k !== 'cache') el.className = 'v ' + cls(c[k]);
    });
    document.getElementById('grid').style.display = 'grid';
    document.getElementById('ts').textContent = '检测时间：' + new Date(d.time).toLocaleString('zh-CN');
  } catch (e) {
    document.getElementById('dot').className = 'dot bad';
    document.getElementById('headline').textContent = '无法连接服务';
    document.getElementById('detail').textContent = '请确认域名绑定与部署状态：' + e.message;
  } finally {
    btn.disabled = false;
  }
}
load();
</script>
</body>
</html>`;
}

module.exports = async (req, res) => {
    const path = (req.url || '/').split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    // 健康检查：探测 TMDB 出站连通性（不带 key 的 /3/configuration 返回 401 即视为可达）
    if (path === '/health') {
        let upstream = 'unreachable';
        try {
            const r = await axios.get(`${TMDB_API}/3/configuration`, {
                timeout: 8000,
                validateStatus: () => true
            });
            upstream = r.status === 401 || r.status === 200 ? 'reachable' : `http_${r.status}`;
        } catch (e) {
            upstream = 'unreachable';
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.status(200).json({
            status: upstream === 'reachable' ? 'ok' : 'degraded',
            service: 'tmdb-proxy',
            time: new Date().toISOString(),
            checks: {
                runtime: 'ok',
                upstream: upstream,
                auth: AUTH_ENABLED ? 'enabled' : 'disabled',
                cache: 'edge s-maxage=600'
            }
        });
        return;
    }

    // 首页
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(htmlPage());
};
