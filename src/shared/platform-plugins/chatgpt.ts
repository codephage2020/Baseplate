import type { Platform } from '../platforms'

// One platform plugin; its selectors are under "chatgpt" in selectors.json.
const platform: Platform = {
  id: 'chatgpt',
  name: 'ChatGPT',
  url: 'https://chatgpt.com/',
  newChatUrl: 'https://chatgpt.com/',
}

export default platform
