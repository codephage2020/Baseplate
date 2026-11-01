import type { Platform } from '../platforms'

// One platform plugin; its selectors are under "yuanbao" in selectors.json.
const platform: Platform = {
  id: 'yuanbao',
  name: '元宝',
  url: 'https://yuanbao.tencent.com/',
  newChatUrl: 'https://yuanbao.tencent.com/chat/',
}

export default platform
