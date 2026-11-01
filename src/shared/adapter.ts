/** A page a reply cites. */
export interface Source {
  url: string
  title: string
}

/** One message of a conversation, as a site's own page shows it. */
export interface Message {
  role: 'user' | 'assistant'
  text: string
  /** The model's reasoning before the reply, when the page showed it. Never sent back. */
  reasoning?: string
  /** The model that answered; most sites don't say. */
  model?: string
  /** When it was sent or answered (ms). */
  at?: number
  /** Pages the reply cites, in order, each once. */
  sources?: Source[]
  /** Files sent with a user's message. */
  attachments?: AttachmentInfo[]
}

/** A file sent with a message: its name and type, not its bytes. */
export interface AttachmentInfo {
  name: string
  type: string
}

/** What a platform's page shows right now, to tell broken selectors from a site that is just not ready. */
export interface Diagnosis {
  /** A bot check (Cloudflare) is on screen. */
  challenge: boolean
  /** The page's own sign-in state, as loginStatus reads it. */
  loggedIn: boolean | null
  composer: boolean
  send: boolean
}

/** What a site's own controls offer a new chat; ids are the names the site shows. */
export interface PageChoices {
  models: { id: string; name: string }[]
  model?: string
  efforts: { id: string; name: string }[]
  effort?: string
  /** Whether the page has a file input. */
  files: boolean
}

/** A file handed to a page's upload input. */
export interface PageFile {
  name: string
  type: string
  data: Uint8Array
}

export interface AdapterOps {
  diagnose(): Diagnosis
  /** Waits for the message composer, focuses it and puts the caret at the end. */
  focusComposer(): boolean
  /** Clicks the composer's send button once it is enabled. */
  submit(): boolean
  /**
   * The site's models and thinking strengths, as its menus show them now;
   * with `model`, after picking that model (strengths can depend on it).
   */
  choices(model?: string): PageChoices
  /** Picks a model and thinking strength in the site's own controls. */
  choose(options: { model?: string; effort?: string }): boolean
  /** Hands files to the page's upload input and waits for them to upload. */
  attach(files: PageFile[]): boolean
  /** Removes files left in the composer's draft. */
  clearAttachments(): boolean
}

export type AdapterOp = keyof AdapterOps

export interface AdapterRequest {
  id: number
  op: AdapterOp
  args: unknown[]
}

export type AdapterResponse =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string }
