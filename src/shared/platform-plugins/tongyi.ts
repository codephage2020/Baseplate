import type { Platform } from '../platforms'

// One platform plugin; its selectors are under "tongyi" in selectors.json.
// 通义 is now 千问: tongyi.com redirects to qianwen.com.
const platform: Platform = {
  id: 'tongyi',
  name: '千问',
  url: 'https://www.qianwen.com/',
  newChatUrl: 'https://www.qianwen.com/',
}

export default platform
