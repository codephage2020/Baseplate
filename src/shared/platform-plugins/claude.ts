import type { Platform } from '../platforms'

// One platform plugin; its selectors are under "claude" in selectors.json.
const platform: Platform = {
  id: 'claude',
  name: 'Claude',
  url: 'https://claude.ai/',
  newChatUrl: 'https://claude.ai/new',
}

export default platform
