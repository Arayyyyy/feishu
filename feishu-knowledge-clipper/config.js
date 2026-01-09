// 飞书应用配置
// 注意：请务必将 APP_ID 替换为您在飞书开放平台获取的真实应用 ID
// 步骤：
// 1. 访问 https://open.feishu.cn 创建企业自建应用
// 2. 获取应用的 App ID 和 App Secret
// 3. 将下方的 'cli_xxxxxxxxxx' 替换为您的真实 App ID
// 4. 将下方的 'secret_xxxxxxxxxx' 替换为您的真实 App Secret
// 5. 配置重定向 URI：http://localhost:53124/callback
// 6. 申请必要的 API 权限
const CONFIG = {
  // 应用基本配置
  APP_ID: 'cli_a9d938050af81cc9',  // 必须替换为您的真实 App ID！！！
  APP_SECRET: 'hiWhec2nM773mxfAilvyBb0wdtUk78ma',  // 企业自建应用需要此配置

  // OAuth 配置
  OAUTH_URL: 'https://open.feishu.cn/open-apis/authen/v1/authorize',
  TOKEN_URL: 'https://open.feishu.cn/open-apis/authen/v1/access_token',
  REFRESH_URL: 'https://open.feishu.cn/open-apis/authen/v1/refresh_access_token',
  // 标准的重定向 URI，需要在飞书应用后台配置
  REDIRECT_URI: 'http://localhost:53124/callback',

  // API 端点
  API_BASE: 'https://open.feishu.cn/open-apis',

  // 权限范围
  // 注意：根据飞书最新API文档，不需要额外的authen:authen权限
  SCOPES: [
    'wiki:wiki:readonly',
    'wiki:wiki',
    'drive:drive:readonly',
    'drive:drive'
  ],

  // 调试配置
  DEBUG: true,  // 调试模式，开启后会输出详细日志
  
  // 应用类型：'web' 或 'internal'（企业自建应用）
  APP_TYPE: 'internal'
};