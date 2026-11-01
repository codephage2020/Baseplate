import type { Platform } from '../platforms'

// One platform plugin; its selectors are under "deepseek" in selectors.json.
const platform: Platform = {
  id: 'deepseek',
  name: 'DeepSeek',
  url: 'https://chat.deepseek.com/',
  newChatUrl: 'https://chat.deepseek.com/',
}

export default platform
