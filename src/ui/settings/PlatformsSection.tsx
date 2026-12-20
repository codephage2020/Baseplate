import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ExternalLink, GripVertical } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { NewTabApi, PlatformPrefs } from '../../shared/newtab'
import { platformById, type PlatformId } from '../../shared/platforms'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { PlatformMark } from '../PlatformMark'
import { Section, SwitchRow } from './Section'
import { Switch } from '@/components/ui/switch'

interface Props {
  platforms: readonly { id: PlatformId; name: string }[]
  favicons: Partial<Record<PlatformId, string>>
  /** Where the platform order and which are on are kept. */
  prefsApi: NewTabApi
  /** After a change is saved. */
  onChanged?(prefs: PlatformPrefs): void
}

/**
 * The platforms in one list: the order they are offered in, and which are
 * used. Each opens its own page; nothing is answered here.
 */
export function PlatformsSection({ platforms, favicons, prefsApi, onChanged }: Props) {
  const [prefs, setPrefs] = useState<PlatformPrefs | null>(null)
  const [failed, setFailed] = useState(false)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const readPrefs = () => void prefsApi.platformPrefs().then(setPrefs, () => {})
  useEffect(() => {
    readPrefs()
  }, [])

  if (!prefs) return null
  const enabled = prefs.order.filter((id) => !prefs.disabled.includes(id))
  const save = (change: Partial<PlatformPrefs>) => {
    setFailed(false)
    setPrefs({ ...prefs, ...change })
    void prefsApi.setPlatformPrefs(change).then(
      (saved) => {
        setPrefs(saved)
        onChanged?.(saved)
      },
      () => {
        setFailed(true)
        readPrefs()
      },
    )
  }
  const toggle = (list: PlatformId[], id: PlatformId, on: boolean) =>
    on ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id)
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    save({ order: arrayMove(prefs.order, prefs.order.indexOf(active.id as PlatformId), prefs.order.indexOf(over.id as PlatformId)) })
  }

  return (
    <Section
      title="AI 平台"
      hint="拖动左侧手柄调整顺序，至少保留一个启用的平台。"
    >
      <SwitchRow
        label="在对话页显示「换一家问」"
        hint="将当前问答带到另一个平台继续。"
        on={prefs.relayOnSite}
        onCheckedChange={(on) => save({ relayOnSite: on })}
      />
      {failed && <p role="alert" className="text-xs text-destructive">平台设置保存失败，请重试。</p>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={prefs.order} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-1.5">
            {prefs.order.map((id) => {
              const platform = platforms.find((p) => p.id === id) ?? platformById(id)
              return (
                <Row
                  key={id}
                  id={id}
                  name={platform.name}
                  favicon={favicons[id]}
                  on={!prefs.disabled.includes(id)}
                  last={enabled.length === 1 && enabled[0] === id}
                  onOn={(on) => save({ disabled: toggle(prefs.disabled, id, !on) })}
                />
              )
            })}
          </ul>
        </SortableContext>
      </DndContext>
    </Section>
  )
}

function Row(props: {
  id: PlatformId
  name: string
  favicon?: string
  on: boolean
  last: boolean
  onOn(on: boolean): void
}) {
  const { id, name, favicon, on, last, onOn } = props
  const platform = platformById(id)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('rounded-md hover:bg-muted', isDragging && 'relative z-10 bg-background shadow-glass', !on && 'text-muted-foreground')}
    >
      <div className="flex items-center gap-2 px-2 py-2">
        <button
          className="cursor-grab touch-none rounded-sm p-1 text-muted-foreground hover:text-foreground active:cursor-grabbing"
          aria-label={`拖动调整 ${name} 的顺序`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <PlatformMark platform={platform} favicon={favicon} size={20} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`打开 ${name} 网页`}
          title={`打开 ${name} 网页`}
          onClick={() => window.baseplate.openInWeb(id, '')}
        >
          <ExternalLink />
        </Button>
        <Switch checked={on} disabled={last} onCheckedChange={(v) => onOn(v === true)} aria-label={`使用 ${name}`} />
      </div>
    </li>
  )
}
