const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = 53124;

// 飞书API配置
const FEISHU_CONFIG = {
    TOKEN_URL: 'https://open.feishu.cn/open-apis/authen/v1/access_token',
    USER_INFO_URL: 'https://open.feishu.cn/open-apis/authen/v1/user_info'
};

// 代理请求到飞书API的函数
function proxyRequest(req, res, targetUrl) {
    // 记录请求头和请求体
    let requestBody = '';
    req.on('data', (chunk) => {
        requestBody += chunk;
    });

    req.on('end', () => {
        console.log(`[${new Date().toLocaleTimeString()}] 代理请求体: ${requestBody}`);
        
        // 构建请求头，保留原始请求的Authorization头
        const headers = {
            'Content-Type': 'application/json'
        };
        
        // 如果原始请求有Authorization头，传递给飞书API
        if (req.headers['authorization']) {
            headers['Authorization'] = req.headers['authorization'];
        }
        
        const options = {
            hostname: targetUrl.hostname,
            path: targetUrl.pathname + (targetUrl.search || ''),
            method: req.method,
            headers: headers
        };

        console.log(`[${new Date().toLocaleTimeString()}] 转发请求到: ${targetUrl.href}`);

        const proxyReq = https.request(options, (proxyRes) => {
            let responseBody = '';
            
            // 先设置CORS头
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Content-Type', 'application/json');
            
            proxyRes.on('data', (chunk) => {
                responseBody += chunk;
                res.write(chunk);
            });
            
            proxyRes.on('end', () => {
                console.log(`[${new Date().toLocaleTimeString()}] 飞书API响应: ${responseBody}`);
                res.end();
            });
        });

        proxyReq.on('error', (e) => {
            console.error(`[${new Date().toLocaleTimeString()}] 请求飞书API失败: ${e.message}`);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ code: 500, message: '代理请求失败' }));
        });

        // 发送请求体
        if (requestBody) {
            proxyReq.write(requestBody);
        }
        proxyReq.end();
    });
};

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);

  // 处理代理路由
  if (req.url.startsWith('/api/proxy/')) {
    if (req.url === '/api/proxy/token') {
      // 代理到飞书token接口
      proxyRequest(req, res, new URL(FEISHU_CONFIG.TOKEN_URL));
      return;
    } else if (req.url === '/api/proxy/userinfo') {
      // 代理到飞书用户信息接口
      const token = req.headers['authorization']?.replace('Bearer ', '');
      if (token) {
        const targetUrl = new URL(FEISHU_CONFIG.USER_INFO_URL);
        proxyRequest(req, res, targetUrl);
      } else {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 400, message: '缺少Authorization头' }));
      }
      return;
    } else {
      // 代理所有其他飞书API请求
      const apiPath = req.url.replace('/api/proxy', '');
      const targetUrl = new URL(`https://open.feishu.cn/open-apis${apiPath}`);
      proxyRequest(req, res, targetUrl);
      return;
    }
  }

  let filePath = '.' + req.url;
  // 移除URL中的查询参数部分
  filePath = filePath.split('?')[0];
  
  if (filePath === './') {
    filePath = './test-oauth.html';
  } else if (filePath === './callback') {
    // 处理OAuth回调，重定向到callback.html
    filePath = './callback.html';
  }

  const extname = String(path.extname(filePath)).toLowerCase();
  const contentType = MIME_TYPES[extname] || 'application/octet-stream';

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code == 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/html' });
        res.end('<h1>404 Not Found</h1>', 'utf-8');
      } else {
        res.writeHead(500);
        res.end('Server Error: ' + error.code, 'utf-8');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/`);
  console.log(`Test page: http://localhost:${PORT}/test-oauth.html`);
  console.log(`Callback page: http://localhost:${PORT}/callback.html`);
});
