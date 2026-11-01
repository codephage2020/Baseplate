import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronRight, ExternalLink, GripVertical } from 'lucide-react'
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
  const [open, setOpen] = useState<PlatformId | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const readPrefs = () => void prefsApi.platformPrefs().then(setPrefs, () => {})
  useEffect(() => {
    readPrefs()
  }, [])

  if (!prefs) return null
  const save = (change: Partial<PlatformPrefs>) => {
    setPrefs({ ...prefs, ...change })
    void prefsApi.setPlatformPrefs(change).then(
      (saved) => {
        setPrefs(saved)
        onChanged?.(saved)
      },
      readPrefs, // not saved: show what is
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
      hint="排在最前的是默认的。问一家时，问题在它自己的网页上问、在网页上看；同时问几家时，每家一个窗口并排显示。"
    >
      <SwitchRow
        label="网站页面上显示「换一家问」"
        hint="在每个网站的对话下面加一行，把这次问答带到另一家继续。"
        on={prefs.relayOnSite}
        onCheckedChange={(on) => save({ relayOnSite: on })}
      />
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
                  open={open === id}
                  onOpen={(next) => setOpen(next ? id : null)}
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
  open: boolean
  onOpen(open: boolean): void
  onOn(on: boolean): void
}) {
  const { id, name, favicon, on, open, onOpen, onOn } = props
  const platform = platformById(id)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-slot="panel"
      className={cn('rounded-lg border', isDragging && 'relative z-10 border-ring', !on && 'opacity-60')}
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
        <Switch checked={on} onCheckedChange={(v) => onOn(v === true)} aria-label={`使用 ${name}`} />
        <button
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => onOpen(!open)}
          aria-expanded={open}
          aria-label={`${name} 的设置`}
        >
          <PlatformMark platform={platform} favicon={favicon} size={18} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
          <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-250 ease-out', open && 'rotate-90')} />
        </button>
      </div>
      {open && (
        <div className="flex items-center gap-2 border-t px-3 py-2">
          <Button variant="outline" size="sm" onClick={() => window.baseplate.openInWeb(id, '')}>
            打开网页
            <ExternalLink />
          </Button>
        </div>
      )}
    </li>
  )
}
