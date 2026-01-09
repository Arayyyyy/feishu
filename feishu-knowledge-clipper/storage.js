// 存储管理模块
const Storage = {
  // 保存 Token
  async saveToken(accessToken, refreshToken, expiresIn) {
    const expiresAt = Date.now() + expiresIn * 1000;
    console.log('[飞书知识捕手] 保存 Token - 过期时间:', new Date(expiresAt).toLocaleString());
    await chrome.storage.local.set({
      'lark_access_token': accessToken,
      'lark_refresh_token': refreshToken,
      'lark_token_expires_at': expiresAt
    });
    console.log('[飞书知识捕手] Token 保存成功');
  },

  // 获取 Token
  async getToken() {
    const result = await chrome.storage.local.get([
      'lark_access_token',
      'lark_refresh_token',
      'lark_token_expires_at'
    ]);
    return {
      accessToken: result.lark_access_token,
      refreshToken: result.lark_refresh_token,
      expiresAt: result.lark_token_expires_at
    };
  },

  // 检查 Token 是否有效
  async isTokenValid() {
    const { accessToken, expiresAt } = await this.getToken();
    if (!accessToken) return false;
    // 提前 10 分钟判定为即将过期
    return Date.now() < (expiresAt - 10 * 60 * 1000);
  },

  // 清除 Token
  async clearToken() {
    await chrome.storage.local.remove([
      'lark_access_token',
      'lark_refresh_token',
      'lark_token_expires_at'
    ]);
  }
};