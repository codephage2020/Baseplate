import { useRef } from 'react'
import type { Attachment, ChatChoices, ChatOptions } from '../shared/ipc'
import { Paperclip, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChoiceSelect } from './ChoiceSelect'

/** Files from a picker, a paste or a drop, read into memory to send. */
export async function readFiles(files: Iterable<File>): Promise<Attachment[]> {
  return Promise.all(
    [...files].map(async (f) => ({ name: f.name || 'pasted', type: f.type, data: new Uint8Array(await f.arrayBuffer()) })),
  )
}

const size = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 2 ** 20 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 2 ** 20).toFixed(1)} MB`

interface Props {
  /** The one platform's choices; none when several are asked. */
  choices?: ChatChoices
  /** Being read now: say so rather than leaving the row empty. */
  reading?: boolean
  options: ChatOptions
  onOptions(options: ChatOptions): void
  /**
   * What the select says while its choices are being read; `short` fits a row
   * of several platforms. Absent, the select keeps its own labels.
   */
  labels?: { model?: string; effort?: string; short?: boolean }
  /** Whether every platform asked can take files. */
  filesAllowed: boolean
  attachments: Attachment[]
  onAttachments(attachments: Attachment[]): void
}

/** Under the composer: attach files, pick the model and how hard it thinks. */
export function ChatExtras({ choices, options, onOptions, labels, reading, filesAllowed, attachments, onAttachments }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const model = options.model ?? choices?.model
  const effort = options.effort ?? choices?.effort
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {filesAllowed && (
        <>
          <Button variant="ghost" size="icon-sm" title="添加附件" aria-label="添加附件" onClick={() => input.current?.click()}>
            <Paperclip />
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            data-testid="attach-input"
            onChange={async (e) => {
              const picked = await readFiles(e.target.files ?? [])
              e.target.value = ''
              onAttachments([...attachments, ...picked])
            }}
          />
        </>
      )}
      {reading && !choices && (
        <span className="text-xs text-muted-foreground" aria-live="polite">
          正在读取模型…
        </span>
      )}
      {choices && choices.models.length > 1 ? (
        <ChoiceSelect
          label={labels?.short ? labels?.model ?? '模型' : '模型'}
          value={model}
          choices={choices.models}
          onChange={(id) => onOptions({ ...options, model: id })}
        />
      ) : (
        // One model (or one the site names): said, not picked — the box
        // shows what a question will be asked of.
        model && (
          <span
            className="max-w-52 truncate rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
            title={labels?.short ? `${labels.model ?? '模型'}：${nameOf(choices, model)}` : `模型：${nameOf(choices, model)}`}
          >
            {nameOf(choices, model)}
          </span>
        )
      )}
      {/*
        Several platforms asked: the strength's name says whose it is, so the
        row doesn't read as one control over all of them. Its choices come
        with the platform's, whatever the model (a site's strengths used to
        wait for the model, which looked like nothing happening).
      */}
      {choices && choices.efforts.length > 0 && (
        <ChoiceSelect
          label={labels?.short ? labels?.effort ?? '思考强度' : '思考强度'}
          value={effort}
          choices={choices.efforts}
          onChange={(id) => onOptions({ ...options, effort: id })}
        />
      )}
      {attachments.length > 0 && (
        <ul className="flex basis-full flex-wrap gap-1.5">
          {attachments.map((a, i) => (
            <li
              key={`${a.name}-${i}`}
              title={a.type || a.name}
              className="inline-flex max-w-64 items-center gap-1.5 rounded-full bg-muted py-0.5 pr-0.5 pl-2.5 text-xs"
            >
              <span className="truncate">{a.name}</span>
              <span className="text-muted-foreground">{size(a.data.byteLength)}</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`移除 ${a.name}`}
                onClick={() => onAttachments(attachments.filter((_, j) => j !== i))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A model's name as the site shows it; its id when it is not listed. */
function nameOf(choices: ChatChoices | undefined, id: string): string {
  return choices?.models.find((m) => m.id === id)?.name ?? id
}
