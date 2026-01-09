// Popup 界面逻辑
document.addEventListener('DOMContentLoaded', async () => {
  console.log('[飞书知识捕手] Popup 已加载');
  
  // 检查登录状态
  const isLoggedIn = await checkLoginStatus();
  console.log('[飞书知识捕手] 当前登录状态:', isLoggedIn);

  if (isLoggedIn) {
    showMainView();
    await loadSpaces();
    await loadCurrentDoc();
  } else {
    showLoginView();
  }

  // 绑定事件
  document.getElementById('loginBtn').addEventListener('click', handleLogin);
  document.getElementById('archiveBtn').addEventListener('click', handleArchive);
  document.getElementById('spaceSelect').addEventListener('change', handleSpaceChange);
  
  // 监听消息事件
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'loginSuccess') {
      console.log('[飞书知识捕手] 收到登录成功通知，刷新界面');
      showStatus('登录成功', 'success');
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } else if (message.action === 'logout') {
      console.log('[飞书知识捕手] 收到登出通知，刷新界面');
      showStatus('登录已过期，请重新登录', 'error');
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    }
  });
});

// 检查登录状态
async function checkLoginStatus() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'checkLogin' }, (response) => {
      resolve(response.success);
    });
  });
}

// 显示登录视图
function showLoginView() {
  document.getElementById('loginView').style.display = 'block';
  document.getElementById('mainView').style.display = 'none';
}

// 显示主视图
function showMainView() {
  document.getElementById('loginView').style.display = 'none';
  document.getElementById('mainView').style.display = 'block';
}

// 处理登录
async function handleLogin() {
  console.log('[飞书知识捕手] 用户点击登录按钮');
  chrome.runtime.sendMessage({ action: 'login' }, (response) => {
    if (response.success) {
      console.log('[飞书知识捕手] 登录请求已发送，等待授权完成');
      showStatus('请在弹出的窗口中完成授权', 'success');
    } else {
      console.error('[飞书知识捕手] 登录请求失败:', response.error);
      showStatus('登录失败: ' + response.error, 'error');
    }
  });
}

// 加载知识库列表
async function loadSpaces() {
  chrome.runtime.sendMessage({ action: 'getSpaces' }, (response) => {
    if (response.success) {
      const select = document.getElementById('spaceSelect');
      select.innerHTML = '<option value="">请选择知识库</option>';

      response.data.items.forEach(space => {
        const option = document.createElement('option');
        option.value = space.space_id;
        option.textContent = space.name;
        select.appendChild(option);
      });
    } else {
      showStatus('加载知识库失败: ' + response.error, 'error');
    }
  });
}

// 加载当前文档信息
async function loadCurrentDoc() {
  // 从当前标签页获取 URL
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  // 解析文档信息
  const docInfo = parseDocUrl(tab.url);
  if (docInfo) {
    document.getElementById('docTitle').textContent = tab.title;
    
    // 显示文档类型
    const docTypeText = getDocTypeText(docInfo.objType);
    document.getElementById('docType').textContent = `文档类型：${docTypeText}`;
    
    // 存储文档信息供后续使用
    window.currentDoc = docInfo;
    window.currentDoc.title = tab.title;
    
    // 获取文档预览
    await fetchDocPreview(docInfo);
  } else {
    document.getElementById('docTitle').textContent = '当前页面不是飞书文档';
    document.getElementById('docType').textContent = '';
    document.getElementById('docPreview').textContent = '';
  }
}

// 获取文档类型文本
function getDocTypeText(objType) {
  const typeMap = {
    docx: '文档',
    sheet: '表格',
    mindnote: '思维导图',
    bitable: '多维表格'
  };
  return typeMap[objType] || objType;
}

// 获取文档预览
async function fetchDocPreview(docInfo) {
  try {
    // 发送消息给 background 脚本获取文档预览
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          action: 'getDocPreview',
          objToken: docInfo.objToken,
          objType: docInfo.objType
        },
        resolve
      );
    });
    
    if (response.success && response.data) {
      displayDocPreview(response.data);
    } else {
      document.getElementById('docPreview').textContent = '无法获取文档预览';
    }
  } catch (error) {
    console.error('获取文档预览失败:', error);
    document.getElementById('docPreview').textContent = '无法获取文档预览';
  }
}

// 显示文档预览
function displayDocPreview(docData) {
  const previewElement = document.getElementById('docPreview');
  
  // 简单显示文档元信息
  let previewHTML = '';
  if (docData.owner) {
    previewHTML += `📝 创建者：${docData.owner}\n`;
  }
  if (docData.created_time) {
    const createdDate = new Date(docData.created_time * 1000).toLocaleString();
    previewHTML += `📅 创建时间：${createdDate}\n`;
  }
  if (docData.modified_time) {
    const modifiedDate = new Date(docData.modified_time * 1000).toLocaleString();
    previewHTML += `✏️ 最后修改：${modifiedDate}\n`;
  }
  if (docData.size) {
    previewHTML += `📦 大小：${formatFileSize(docData.size)}\n`;
  }
  
  if (previewHTML) {
    previewElement.textContent = previewHTML;
  } else {
    previewElement.textContent = '文档信息：可归档到知识库';
  }
}

// 格式化文件大小
function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / 1048576).toFixed(2) + ' MB';
}

// 解析文档 URL
function parseDocUrl(url) {
  const patterns = {
    docx: /feishu\.cn\/docx\/([a-zA-Z0-9]+)/,
    sheet: /feishu\.cn\/sheets\/([a-zA-Z0-9]+)/,
    mindnote: /feishu\.cn\/mindnote\/([a-zA-Z0-9]+)/,
    bitable: /feishu\.cn\/base\/([a-zA-Z0-9]+)/
  };

  for (const [type, pattern] of Object.entries(patterns)) {
    const match = url.match(pattern);
    if (match) {
      return {
        objType: type,
        objToken: match[1]
      };
    }
  }
  return null;
}

// 处理知识库选择变更
function handleSpaceChange(event) {
  const spaceId = event.target.value;
  if (spaceId) {
    loadNodes(spaceId);
  }
}

// 加载目录树
async function loadNodes(spaceId, parentNodeToken = null) {
  chrome.runtime.sendMessage(
    {
      action: 'getNodes',
      spaceId: spaceId,
      parentNodeToken: parentNodeToken
    },
    (response) => {
      if (response.success) {
        renderNodeTree(response.data.items);
      } else {
        showStatus('加载目录失败: ' + response.error, 'error');
      }
    }
  );
}

// 渲染目录树
function renderNodeTree(nodes) {
  const container = document.getElementById('nodeTree');
  container.innerHTML = '';

  nodes.forEach(node => {
    const nodeElement = document.createElement('div');
    nodeElement.className = 'node-item';
    nodeElement.textContent = `📁 ${node.title}`;
    nodeElement.dataset.nodeToken = node.node_token;
    nodeElement.addEventListener('click', () => selectNode(node.node_token));
    container.appendChild(nodeElement);
  });
}

// 选择节点
function selectNode(nodeToken) {
  // 高亮选中的节点
  document.querySelectorAll('.node-item').forEach(el => {
    el.classList.remove('selected');
  });
  
  const selectedElement = document.querySelector(`[data-node-token="${nodeToken}"]`);
  if (selectedElement) {
    selectedElement.classList.add('selected');
    window.selectedNodeToken = nodeToken;
  }
}

// 处理归档操作
async function handleArchive() {
  if (!window.currentDoc) {
    showStatus('无法获取当前文档信息', 'error');
    return;
  }

  if (!window.selectedNodeToken) {
    showStatus('请选择归档位置', 'error');
    return;
  }

  const spaceId = document.getElementById('spaceSelect').value;
  if (!spaceId) {
    showStatus('请选择知识库', 'error');
    return;
  }

  try {
    const response = await chrome.runtime.sendMessage({
      action: 'archive',
      spaceId: spaceId,
      parentNodeToken: window.selectedNodeToken,
      objType: window.currentDoc.objType,
      objToken: window.currentDoc.objToken
    });

    if (response.success) {
      showStatus('归档成功！', 'success');
    } else {
      showStatus('归档失败: ' + response.error, 'error');
    }
  } catch (error) {
    showStatus('归档失败: ' + error.message, 'error');
  }
}

// 显示状态消息
function showStatus(message, type) {
  const statusElement = document.getElementById('statusMsg');
  statusElement.textContent = message;
  statusElement.className = `status-msg ${type}`;
  
  // 3秒后自动清除消息
  setTimeout(() => {
    statusElement.textContent = '';
    statusElement.className = 'status-msg';
  }, 3000);
}