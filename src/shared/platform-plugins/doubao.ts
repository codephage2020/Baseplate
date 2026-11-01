import type { Platform } from '../platforms'

// One platform plugin; its selectors are under "doubao" in selectors.json.
const platform: Platform = {
  id: 'doubao',
  name: '豆包',
  url: 'https://www.doubao.com/',
  newChatUrl: 'https://www.doubao.com/chat/',
}

export default platform
