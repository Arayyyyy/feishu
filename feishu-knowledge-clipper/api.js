// 飞书 API 调用模块
const API = {
  // 通用请求方法
  async request(endpoint, options = {}) {
    try {
      const token = await Auth.getValidToken();

      // 使用本地代理服务器发送请求，避免CORS问题
      const proxyUrl = `http://localhost:53124/api/proxy${endpoint}`;
      
      const response = await fetch(proxyUrl, {
        ...options,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...options.headers
        }
      });

      // 检查网络响应状态
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('登录已过期，请重新登录');
        } else if (response.status === 403) {
          throw new Error('权限不足，无法执行此操作');
        } else if (response.status === 404) {
          throw new Error('请求的资源不存在');
        } else if (response.status >= 500) {
          throw new Error('服务器错误，请稍后重试');
        } else {
          throw new Error(`网络请求失败: ${response.status} ${response.statusText}`);
        }
      }

      const data = await response.json();
      if (data.code !== 0) {
        throw new Error(`API错误: ${data.msg} (错误码: ${data.code})`);
      }

      return data.data;
    } catch (error) {
      // 处理不同类型的错误
      if (error.message.includes('Failed to fetch')) {
        if (error.message.includes('ERR_CONNECTION_REFUSED')) {
          throw new Error('无法连接到服务器，请检查本地服务器是否运行');
        } else {
          throw new Error('网络连接失败，请检查网络设置或重试');
        }
      } else if (error.message.includes('Token 刷新失败')) {
        // 自动清除无效的登录状态
        await Storage.clearToken();
        await chrome.storage.local.remove('is_logged_in');
        throw new Error('登录已过期，请重新登录');
      }
      // 重新抛出其他错误
      throw error;
    }
  },

  // 获取知识库列表
  async getSpaces() {
    return await this.request('/wiki/v2/spaces', {
      method: 'GET'
    });
  },

  // 获取知识库节点（目录树）
  async getNodes(spaceId, parentNodeToken = null) {
    const params = new URLSearchParams();
    if (parentNodeToken) {
      params.append('parent_node_token', parentNodeToken);
    }

    const url = `/wiki/v2/spaces/${spaceId}/nodes?${params.toString()}`;
    return await this.request(url, {
      method: 'GET'
    });
  },

  // 创建知识库节点（归档文档）
  async createNode(spaceId, parentNodeToken, objType, objToken, nodeType = 'origin') {
    // 确保参数有效
    if (!spaceId || !parentNodeToken || !objType || !objToken) {
      throw new Error('缺少必要参数：spaceId、parentNodeToken、objType 或 objToken');
    }

    // 检查文档类型是否支持
    const supportedTypes = ['docx', 'sheet', 'mindnote', 'bitable', 'wiki'];
    if (!supportedTypes.includes(objType)) {
      throw new Error(`不支持的文档类型：${objType}，支持的类型：${supportedTypes.join(', ')}`);
    }

    return await this.request(`/wiki/v2/spaces/${spaceId}/nodes`, {
      method: 'POST',
      body: JSON.stringify({
        obj_type: objType,
        obj_token: objToken,
        node_type: nodeType,
        parent_node_token: parentNodeToken
      })
    });
  },

  // 获取文档元信息
  async getDocMeta(objToken, objType) {
    return await this.request('/drive/v1/metas/batch_query', {
      method: 'POST',
      body: JSON.stringify({
        request_docs: [
          {
            doc_token: objToken,
            doc_type: objType
          }
        ]
      })
    });
  },

  // 移动文档
  async moveDoc(objToken, objType, targetFolderToken) {
    return await this.request(`/drive/v1/files/${objToken}/move`, {
      method: 'POST',
      body: JSON.stringify({
        type: objType,
        folder_token: targetFolderToken
      })
    });
  },

  // 获取文档列表
  async getDocsList(pageSize = 50, pageToken = '') {
    const params = new URLSearchParams();
    params.append('page_size', pageSize.toString());
    if (pageToken) {
      params.append('page_token', pageToken);
    }

    return await this.request(`/drive/v1/files?${params.toString()}`, {
      method: 'GET'
    });
  },

  // 获取文件夹下的文档列表
  async getFolderDocs(folderToken, pageSize = 50, pageToken = '') {
    const params = new URLSearchParams();
    params.append('folder_token', folderToken);
    params.append('page_size', pageSize.toString());
    if (pageToken) {
      params.append('page_token', pageToken);
    }

    return await this.request(`/drive/v1/files?${params.toString()}`, {
      method: 'GET'
    });
  }
};