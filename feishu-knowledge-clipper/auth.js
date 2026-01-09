// OAuth 认证模块
const Auth = {
  // 启动 OAuth 授权流程
  async startOAuth() {
    const state = this.generateRandomState();
    await chrome.storage.local.set({ 'oauth_state': state });

    const authUrl = new URL(CONFIG.OAUTH_URL);
    authUrl.searchParams.append('app_id', CONFIG.APP_ID);
    authUrl.searchParams.append('redirect_uri', CONFIG.REDIRECT_URI);
    authUrl.searchParams.append('scope', CONFIG.SCOPES.join(' '));
    authUrl.searchParams.append('state', state);
    authUrl.searchParams.append('response_type', 'code');
    
    // 调试日志
    if (CONFIG.DEBUG) {
      console.log('[飞书知识捕手] 构建的授权 URL:', authUrl.toString());
    }
    
    // 打开授权窗口
    chrome.windows.create({
      url: authUrl.toString(),
      type: 'popup',
      width: 800,
      height: 600
    }, (window) => {
      console.log('[飞书知识捕手] 授权窗口已打开，窗口 ID:', window.id);
      // 保存窗口 ID 用于后续处理
      chrome.storage.local.set({ 'auth_window_id': window.id });
    });
  },

  // 生成随机 state（防 CSRF 攻击）
  generateRandomState() {
    return Math.random().toString(36).substring(2, 15);
  },

  // 处理 OAuth 回调
  async handleCallback(url) {
    if (CONFIG.DEBUG) {
      console.log('[飞书知识捕手] 收到 OAuth 回调 URL:', url);
    }
    
    try {
      const urlObj = new URL(url);
      const code = urlObj.searchParams.get('code');
      const state = urlObj.searchParams.get('state');
      
      console.log('[飞书知识捕手] 解析参数 - code:', code ? '存在' : '不存在', 'state:', state);
      
      if (!code) {
        throw new Error('回调 URL 中缺少 code 参数');
      }
      
      // 验证 state
      const storedState = (await chrome.storage.local.get('oauth_state')).oauth_state;
      console.log('[飞书知识捕手] State 验证 - 存储:', storedState, '接收:', state);
      if (state !== storedState) {
        throw new Error('State 不匹配 - 可能存在 CSRF 攻击');
      }
      
      console.log('[飞书知识捕手] State 验证通过，开始交换 Token');
      // 用 code 换 token
      const token = await this.exchangeToken(code);
      
      console.log('[飞书知识捕手] Token 交换成功，保存登录状态');
      // 保存登录状态
      await chrome.storage.local.set({ 'is_logged_in': true });
      
      console.log('[飞书知识捕手] OAuth 回调处理完成，通知所有页面刷新');
      // 通知所有打开的 popup 页面刷新
      chrome.runtime.sendMessage({ action: 'loginSuccess' });
      
      return token;
    } catch (error) {
      console.error('[飞书知识捕手] 处理 OAuth 回调失败:', error);
      throw error;
    }
  },

  // 用授权码换取 Token
  async exchangeToken(code) {
    // 构建请求参数
    const requestBody = {
      grant_type: 'authorization_code',
      code: code
    };
    
    // 企业自建应用需要 app_id 和 app_secret
    if (CONFIG.APP_TYPE === 'internal') {
      requestBody.app_id = CONFIG.APP_ID;
      requestBody.app_secret = CONFIG.APP_SECRET;
    }
    
    // 调试日志
    if (CONFIG.DEBUG) {
      console.log('[飞书知识捕手] Token 交换请求:', CONFIG.TOKEN_URL, requestBody);
    }
    
    try {
      const response = await fetch(CONFIG.TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();
      
      // 调试日志
      if (CONFIG.DEBUG) {
        console.log('[飞书知识捕手] Token 交换响应:', data);
      }
      
      if (data.code !== 0) {
        const errorMsg = `Token 交换失败: ${data.msg} (错误码: ${data.code})`;
        console.error('[飞书知识捕手]', errorMsg);
        throw new Error(errorMsg);
      }

      // 保存 Token
      await Storage.saveToken(
        data.data.access_token,
        data.data.refresh_token,
        data.data.expires_in
      );

      return data.data.access_token;
    } catch (error) {
      console.error('[飞书知识捕手] Token 交换请求异常:', error);
      throw error;
    }
  },

  // 刷新 Token
  async refreshToken() {
    const { refreshToken } = await Storage.getToken();
    if (!refreshToken) {
      const errorMsg = '没有可用的刷新令牌';
      console.error('[飞书知识捕手]', errorMsg);
      throw new Error(errorMsg);
    }

    // 构建请求参数
    const requestBody = {
      grant_type: 'refresh_token',
      refresh_token: refreshToken
    };
    
    // 企业自建应用需要 app_id 和 app_secret
    if (CONFIG.APP_TYPE === 'internal') {
      requestBody.app_id = CONFIG.APP_ID;
      requestBody.app_secret = CONFIG.APP_SECRET;
    }
    
    // 调试日志
    if (CONFIG.DEBUG) {
      console.log('[飞书知识捕手] Token 刷新请求:', CONFIG.REFRESH_URL, requestBody);
    }
    
    try {
      const response = await fetch(CONFIG.REFRESH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();
      
      // 调试日志
      if (CONFIG.DEBUG) {
        console.log('[飞书知识捕手] Token 刷新响应:', data);
      }
      
      if (data.code !== 0) {
        const errorMsg = `Token 刷新失败: ${data.msg} (错误码: ${data.code})`;
        console.error('[飞书知识捕手]', errorMsg);
        throw new Error(errorMsg);
      }

      await Storage.saveToken(
        data.data.access_token,
        data.data.refresh_token,
        data.data.expires_in
      );

      return data.data.access_token;
    } catch (error) {
      console.error('[飞书知识捕手] Token 刷新请求异常:', error);
      throw error;
    }
  },

  // 获取有效的 Token（自动刷新）
  async getValidToken() {
    const isValid = await Storage.isTokenValid();
    if (isValid) {
      const { accessToken } = await Storage.getToken();
      return accessToken;
    } else {
      return await this.refreshToken();
    }
  }
};