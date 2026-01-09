// 导入模块（注意：Service Worker 需要通过 importScripts）
importScripts('config.js', 'storage.js', 'auth.js', 'api.js');

// 确保 Service Worker 保持活跃
let keepAliveInterval;

function keepAlive() {
  if (keepAliveInterval) return;
  keepAliveInterval = setInterval(() => {
    chrome.runtime.getPlatformInfo(() => {});
  }, 20000);
}

// 定期检查 Token 状态
let tokenCheckInterval;

function startTokenCheck() {
  if (tokenCheckInterval) return;
  // 每5分钟检查一次Token状态
  tokenCheckInterval = setInterval(async () => {
    console.log('[飞书知识捕手] 定期检查 Token 状态');
    const isValid = await Storage.isTokenValid();
    const isLoggedIn = (await chrome.storage.local.get('is_logged_in')).is_logged_in;
    
    if (isLoggedIn && !isValid) {
      console.log('[飞书知识捕手] Token 已过期，自动登出');
      // 清除登录状态
      await Storage.clearToken();
      await chrome.storage.local.remove(['is_logged_in', 'oauth_state', 'auth_window_id']);
      
      // 发送登出通知
      chrome.runtime.sendMessage({ action: 'logout' });
    }
  }, 5 * 60 * 1000); // 5分钟
}

// 停止Token检查
function stopTokenCheck() {
  if (tokenCheckInterval) {
    clearInterval(tokenCheckInterval);
    tokenCheckInterval = null;
  }
}

// 监听 OAuth 回调（非阻塞模式）
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    console.log('[飞书知识捕手] webRequest 拦截到请求:', details.url);
    if (details.url.startsWith(CONFIG.REDIRECT_URI)) {
      console.log('[飞书知识捕手] 匹配到回调 URL，开始处理');
      // 处理回调
      Auth.handleCallback(details.url)
        .then(() => {
          console.log('[飞书知识捕手] OAuth 授权成功');
        })
        .catch(error => {
          console.error('[飞书知识捕手] OAuth 授权失败:', error);
        });
    }
  },
  { urls: ['http://localhost:53124/*'] }
);

console.log('[飞书知识捕手] webRequest 监听器已注册（非阻塞模式）');

// 监听标签页更新事件，用于关闭授权窗口
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' && tab.url && tab.url.startsWith(CONFIG.REDIRECT_URI)) {
    console.log('[飞书知识捕手] 检测到回调页面加载，准备关闭标签页');
    // 关闭授权窗口
    chrome.tabs.remove(tabId);
  }
});

// 监听扩展安装或更新事件
chrome.runtime.onInstalled.addListener(() => {
  console.log('[飞书知识捕手] 扩展已安装/更新');
  keepAlive();
});

// 监听扩展启动事件
chrome.runtime.onStartup.addListener(() => {
  console.log('[飞书知识捕手] 扩展已启动');
  keepAlive();
});

// 监听来自 Content Script 和 Popup 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[飞书知识捕手] 收到消息:', message.action);
  handleMessage(message, sender, sendResponse);
  return true; // 保持消息通道开放（异步响应）
});

// 消息处理分发
async function handleMessage(message, sender, sendResponse) {
  try {
    switch (message.action) {
      case 'login':
        await Auth.startOAuth();
        sendResponse({ success: true });
        break;

      case 'checkLogin':
        // 检查登录状态
        console.log('[飞书知识捕手] 开始检查登录状态');
        const isValid = await Storage.isTokenValid();
        console.log('[飞书知识捕手] 登录状态检查结果:', isValid);
        sendResponse({ success: isValid });
        break;

      case 'getSpaces':
        const spaces = await API.getSpaces();
        sendResponse({ success: true, data: spaces });
        break;

      case 'getNodes':
        // 验证必要参数
        if (!message.spaceId) {
          throw new Error('缺少必要参数：spaceId');
        }
        const nodes = await API.getNodes(message.spaceId, message.parentNodeToken);
        sendResponse({ success: true, data: nodes });
        break;

      case 'archive':
        // 验证必要参数
        if (!message.spaceId || !message.parentNodeToken || !message.objType || !message.objToken) {
          throw new Error('缺少必要参数：spaceId、parentNodeToken、objType 或 objToken');
        }
        const result = await API.createNode(
          message.spaceId,
          message.parentNodeToken,
          message.objType,
          message.objToken
        );
        sendResponse({ success: true, data: result });
        break;

      // 测试用消息
      case 'getConfig':
        // 返回配置信息（仅用于测试）
        sendResponse({ 
          success: true, 
          data: {
            APP_ID: CONFIG.APP_ID,
            REDIRECT_URI: CONFIG.REDIRECT_URI,
            DEBUG: CONFIG.DEBUG
          }
        });
        break;

      case 'getTokenInfo':
        // 获取 Token 信息
        const tokenInfo = await Storage.getToken();
        sendResponse({ success: true, data: tokenInfo });
        break;

      case 'clearToken':
        // 清除 Token
        await Storage.clearToken();
        await chrome.storage.local.remove('is_logged_in');
        sendResponse({ success: true });
        break;
        
      case 'getDocPreview':
        // 获取文档预览信息
        const docMeta = await API.getDocMeta(message.objToken, message.objType);
        if (docMeta && docMeta.items && docMeta.items.length > 0) {
          const item = docMeta.items[0];
          const previewData = {
            owner: item.owner ? item.owner.name : '',
            created_time: item.create_time,
            modified_time: item.modify_time,
            size: item.size
          };
          sendResponse({ success: true, data: previewData });
        } else {
          sendResponse({ success: false, error: '无法获取文档信息' });
        }
        break;
        
      case 'getDocsList':
        // 获取文档列表
        const docsList = await API.getDocsList(message.pageSize, message.pageToken);
        sendResponse({ success: true, data: docsList });
        break;
        
      case 'getFolderDocs':
        // 获取文件夹下的文档列表
        const folderDocs = await API.getFolderDocs(message.folderToken, message.pageSize, message.pageToken);
        sendResponse({ success: true, data: folderDocs });
        break;
      
      case 'archiveDocument':
        // 处理文档存档请求
        console.log('[飞书知识捕手] 收到文档存档请求:', message.documentData);
        
        // 暂时使用第一个知识库的根目录作为默认存档位置
        // 实际应用中应该让用户选择存档位置
        const spacesList = await API.getSpaces();
        if (spacesList && spacesList.spaces && spacesList.spaces.length > 0) {
          const spaceId = spacesList.spaces[0].space_id;
          const parentNodeToken = spacesList.spaces[0].root_node.token;
          
          // 使用API.createNode方法将文档归档到知识库
          const archiveResult = await API.createNode(
            spaceId,
            parentNodeToken,
            message.documentData.docType,
            message.documentData.docToken
          );
          
          sendResponse({ success: true, data: archiveResult });
        } else {
          sendResponse({ success: false, error: '没有找到可用的知识库' });
        }
        break;

      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Error handling message:', error);
    sendResponse({ success: false, error: error.message });
  }
}