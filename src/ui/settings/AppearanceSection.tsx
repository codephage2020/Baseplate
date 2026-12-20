import { Check, ImageUp, Library, Monitor, Moon, Sun, Trash2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { THEME_CHOICES } from '../../shared/appearance'
import { PICTURE_SOURCES, pictureLink, type PictureSource } from '../../shared/pictures'
import { BLOB_PALETTES, type BackdropChoice, type OceanLevel, type OceanPrefs } from '../../shared/newtab'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { NewTabApi } from '../../shared/newtab'
import { Input } from '@/components/ui/input'
import type { NewTabStore } from '../newtab/store'
import { useResolvedTheme } from '../newtab/useTheme'
import { Confirm } from '../Confirm'
import { Choice } from './Choice'
import { Field, Section } from './Section'

/** A picture bigger than this is refused: it would slow every new tab. */
const MAX_PICTURE_BYTES = 15 * 2 ** 20

/** The theme a choice draws as: the system shows both. */
const THEME_ICONS: Record<string, LucideIcon> = { system: Monitor, dark: Moon, light: Sun }

const BACKDROPS: [BackdropChoice, string][] = [
  ['wave', '光韵'], ['alpine', '山湖'], ['blobs', '光斑'],
  ['ocean', 'ASCII 动画'], ['plain', '纯色'], ['picture', '图片'],
]

function BackgroundPicker({ store }: { store: NewTabStore }) {
  const { prefs, background, update } = useStore(store)
  const theme = useResolvedTheme(prefs.theme)
  const palette = BLOB_PALETTES[prefs.blobPalette]
  // Static frames of the two canvases keep the picker free of animation loops.
  const preview = (id: BackdropChoice) => {
    switch (id) {
      case 'wave':
      case 'ocean':
        return <img className="size-full object-cover" src={`/previews/${id}-${theme}.webp`} alt="" />
      case 'alpine':
        return <img className="size-full object-cover" src={theme === 'dark' ? '/alpine-night.webp' : '/alpine.webp'} alt="" />
      case 'blobs':
        return (
          <span
            className="absolute inset-0 opacity-65 dark:brightness-60"
            style={{
              backgroundImage: ['15% 10%', '90% 95%', '74% 34%', '30% 95%']
                .map((at, i) => `radial-gradient(circle at ${at}, ${palette[i]}, transparent 63%)`).join(','),
            }}
          />
        )
      case 'picture':
        return background
          ? <img className="size-full object-cover" src={background} alt="" />
          : <ImageUp className="size-5 text-muted-foreground" />
      case 'plain':
        return null
    }
  }
  return (
    <div role="group" aria-label="背景" className="grid w-full grid-cols-3 gap-x-3 gap-y-3.5 py-1">
      {BACKDROPS.map(([id, name]) => {
        const active = id === prefs.backdrop
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            className={cn('group min-w-0 rounded-lg text-xs', active ? 'font-semibold text-(--brand-text)' : 'text-muted-foreground hover:text-foreground')}
            onClick={() => {
              if (active) return
              void update({ backdrop: id }).then(() => {
                const { picture } = prefs
                if (id === 'picture' && (picture.source === 'bing' || (picture.source === 'link' && picture.link))) {
                  void store.getState().refreshPicture()
                }
              })
            }}
          >
            <span
              aria-hidden
              data-theme-mode={theme}
              className={cn('backdrop-preview relative mb-2 grid aspect-5/3 place-items-center overflow-hidden rounded-lg border',
                active ? 'ring-2 ring-(--brand) ring-offset-2 ring-offset-background' : 'group-hover:border-foreground',
                id === 'picture' && !background && 'border-dashed border-muted-foreground',
              )}
            >
              {preview(id)}
              {active && (
                <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-(--brand-text) text-background">
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
              )}
            </span>
            {name}
          </button>
        )
      })}
    </div>
  )
}

/** The ASCII water's settings: each a level, 0 off and 2 as made. */
const OCEAN_FIELDS: { key: keyof OceanPrefs; label: string; hint: string; levels: [string, string, string, string] }[] = [
  { key: 'fish', label: '鱼群', hint: '调整鱼群和鲨鱼的数量。', levels: ['无', '少', '适中', '多'] },
  { key: 'surface', label: '水面', hint: '调整鱼群和鼠标移动时的波纹。', levels: ['平静', '微澜', '适中', '汹涌'] },
  { key: 'splash', label: '点击效果', hint: '调整点击水面时的水花和鱼群反应。', levels: ['关', '轻', '适中', '强'] },
]

/** How the page looks behind everything it does: the theme's colour in it, and the backdrop itself. */
export function AppearanceSection({ store, api }: { store: NewTabStore; api: NewTabApi }) {
  const { prefs } = useStore(store)
  const update = store.getState().update

  return (
    <Section title="外观">
      <Field label="主题">
        <Choice
          label="主题"
          value={prefs.theme}
          options={THEME_CHOICES.map((choice) => ({ id: choice.id, icon: THEME_ICONS[choice.id], label: choice.label }))}
          onValueChange={(theme) => void update({ theme })}
        />
      </Field>

      <Field label="背景">
        <BackgroundPicker store={store} />
      </Field>

      {prefs.backdrop === 'blobs' && (
        <Field label="光斑配色">
          <Choice
            label="光斑配色"
            value={String(prefs.blobPalette)}
            options={BLOB_PALETTES.map((palette, index) => ({ id: String(index), swatch: palette, title: `配色${index + 1}` }))}
            onValueChange={(palette) => void update({ blobPalette: Number(palette) })}
          />
        </Field>
      )}

      {prefs.backdrop === 'ocean' &&
        OCEAN_FIELDS.map((field) => (
          <Field key={field.key} label={field.label} hint={field.hint}>
            <Choice
              label={field.label}
              value={String(prefs.ocean[field.key])}
              options={field.levels.map((name, level) => ({ id: String(level), label: name }))}
              onValueChange={(level) => void update({ ocean: { ...prefs.ocean, [field.key]: Number(level) as OceanLevel } })}
            />
          </Field>
        ))}

      {prefs.backdrop === 'picture' && <PictureSettings api={api} store={store} />}
    </Section>
  )
}

/**
 * Where the picture comes from: Bing's picture of the day, one from a link, an
 * uploaded one, or one kept in the library. The sources are fetched by the
 * page (window.newtab.refreshPicture); this only chooses and keeps.
 */
function PictureSettings({ api, store }: { api: NewTabApi; store: NewTabStore }) {
  const prefs = useStore(store, (s) => s.prefs)
  const background = useStore(store, (s) => s.background)
  const update = store.getState().update
  const [problem, setProblem] = useState('')
  const [link, setLink] = useState(prefs.picture.link ?? '')
  const [library, setLibrary] = useState<Awaited<ReturnType<NewTabApi['pictureLibrary']>>>([])

  const readLibrary = () => void api.pictureLibrary().then(setLibrary, () => setLibrary([]))
  // A link that is not a picture, or no picture from Bing today, is said here; the old one stays.
  const refresh = () =>
    void store.getState().refreshPicture().then((r) => setProblem(r.ok ? '' : `没换成：${r.error ?? '没取到图片'}`))
  useEffect(readLibrary, [api])

  const choose = (source: PictureSource) => {
    setProblem('')
    void update({ picture: { source, link: prefs.picture.link } }).then(() => {
      if (source === 'bing' || (source === 'link' && prefs.picture.link)) refresh()
    })
  }

  return (
    <>
      <Field label="图片来源" hint={PICTURE_SOURCES.find((option) => option.id === prefs.picture.source)?.hint}>
        <Choice
          label="图片来源"
          value={prefs.picture.source}
          options={PICTURE_SOURCES.map((option) => ({ id: option.id, label: option.label }))}
          onValueChange={choose}
        />
      </Field>

      {prefs.picture.source === 'link' && (
        <Field label="图片链接">
          <form
            className="flex w-full items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              const url = pictureLink(link)
              if (!url) return setProblem('请输入以 https:// 开头的图片链接')
              setProblem('')
              void update({ picture: { source: 'link', link: url } }).then(refresh)
            }}
          >
            <Input
              aria-label="图片链接"
              value={link}
              onChange={(e) => {
                setLink(e.target.value)
                setProblem('')
              }}
              placeholder="https://example.com/photo.jpg"
              className="h-8 flex-1 font-mono text-xs"
              autoComplete="off"
              spellCheck={false}
            />
            <Button type="submit" variant="outline" size="sm" disabled={!link.trim()}>
              应用
            </Button>
          </form>
        </Field>
      )}

      {prefs.picture.source === 'upload' && (
        <Field label="本地文件" hint={`最大 ${MAX_PICTURE_BYTES / 2 ** 20} MB。`}>
          <label className="inline-flex rounded-md focus-within:ring-2 focus-within:ring-ring">
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                if (file.size > MAX_PICTURE_BYTES) {
                  return setProblem(`图片太大了：请用 ${MAX_PICTURE_BYTES / 2 ** 20} MB 以内的`)
                }
                setProblem('')
                void store.getState().setBackground(file).catch(() => setProblem('上传失败，请重新选择图片。'))
              }}
            />
            <span className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'cursor-pointer')}>
              <ImageUp />
              {background ? '换一张' : '上传图片'}
            </span>
          </label>
        </Field>
      )}

      {background && (
        <Field label="当前图片">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setProblem('')
              void api.keepPicture(prefs.picture.source === 'bing' ? '必应每日' : '背景图片').then(readLibrary, () => setProblem('保存失败，请检查本机存储空间。'))
            }}
          >
            <Library />
            保存到图库
          </Button>
          <Confirm
            trigger={<Button variant="ghost" size="sm" className="text-destructive" />}
            title="移除现在的图？"
            description="将删除当前图片并恢复光韵背景。图库里的副本会保留。"
            action="移除"
            onConfirm={() => void store.getState().setBackground(null)}
          >
            <Trash2 />
            移除
          </Confirm>
        </Field>
      )}

      {(prefs.picture.source === 'library' || library.length > 0) && (
        <Field label="图库" hint={library.length ? `已保存 ${library.length} 张，超过 12 张时自动移除最早的一张。` : '选择图片后，点击「保存到图库」即可收藏。'}>
          <div className="flex w-full flex-col gap-1.5">
            {library.map((picture) => (
              <div key={picture.id} className="flex items-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-sm">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-(--brand-text)"
                  aria-label={`应用 ${picture.title}`}
                  onClick={async () => {
                    try {
                      await api.usePicture(picture.id)
                      await update({ picture: { ...prefs.picture, source: 'library' } })
                      refresh()
                    } catch {
                      setProblem('无法应用这张图片，请重新选择。')
                    }
                  }}
                >
                  {picture.blob && <LibraryThumbnail blob={picture.blob} />}
                  <span className="min-w-0 flex-1 truncate">{picture.title}</span>
                  <span className="text-xs">应用</span>
                </button>
                <Confirm
                  trigger={<Button variant="ghost" size="sm" className="text-destructive" aria-label={`删掉 ${picture.title}`} />}
                  title={`从图库删掉「${picture.title}」？`}
                  description="这张图会从这台电脑上删掉，无法恢复。"
                  action="删掉"
                  onConfirm={() => void api.removePicture(picture.id).then(readLibrary)}
                >
                  <Trash2 />
                </Confirm>
              </div>
            ))}
          </div>
        </Field>
      )}

      {problem && (
        <p className="text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
    </>
  )
}

function LibraryThumbnail({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const src = URL.createObjectURL(blob)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [blob])
  return <img src={url} alt="" loading="lazy" className="h-10 w-16 rounded-md object-cover" />
}
