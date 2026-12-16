import { ImageUp, Mountain, Library, Monitor, Moon, Sparkles, Sun, Trash2, Waves } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { THEME_CHOICES } from '../../shared/appearance'
import { PICTURE_SOURCES, pictureLink, type PictureSource } from '../../shared/pictures'
import { BLOB_PALETTES, type OceanLevel, type OceanPrefs } from '../../shared/newtab'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { NewTabApi } from '../../shared/newtab'
import { Input } from '@/components/ui/input'
import type { NewTabStore } from '../newtab/store'
import { Confirm } from '../Confirm'
import { Choice } from './Choice'
import { Field, Section } from './Section'

/** A picture bigger than this is refused: it would slow every new tab. */
const MAX_PICTURE_BYTES = 15 * 2 ** 20

/** The theme a choice draws as: the system shows both. */
const THEME_ICONS: Record<string, LucideIcon> = { system: Monitor, dark: Moon, light: Sun }

/** The backdrop a choice draws as. */
const BACKDROP_ICONS: Record<string, LucideIcon> = { alpine: Mountain, blobs: Sparkles, ocean: Waves, plain: Sun, picture: ImageUp }

/** The ASCII water's settings: each a level, 0 off and 2 as made. */
const OCEAN_FIELDS: { key: keyof OceanPrefs; label: string; hint: string; levels: [string, string, string, string] }[] = [
  { key: 'fish', label: '鱼群', hint: '多少个，鲨鱼也算在内。', levels: ['无', '少', '适中', '多'] },
  { key: 'surface', label: '水面', hint: '游过、划过时起的波纹。', levels: ['平静', '微澜', '适中', '汹涌'] },
  { key: 'splash', label: '点击效果', hint: '点一下水面时，水花和鱼逃开的力度。', levels: ['关', '轻', '适中', '强'] },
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
          options={THEME_CHOICES.map((choice) => ({ id: choice.id, icon: THEME_ICONS[choice.id], title: choice.label }))}
          onValueChange={(theme) => void update({ theme })}
        />
      </Field>

      <Field
        label="背景"
        hint={prefs.backdrop === 'picture' ? '图片只存在这台电脑上。' : prefs.backdrop === 'ocean' ? '浅色主题下是浅水。' : prefs.backdrop === 'blobs' ? '页面右上角也能换配色。' : undefined}
      >
        <Choice
          label="背景"
          value={prefs.backdrop}
          options={[
            { id: 'wave' as const, icon: Sparkles, title: '光韵' },
            { id: 'alpine' as const, icon: BACKDROP_ICONS.alpine, title: '山湖' },
            { id: 'blobs' as const, icon: BACKDROP_ICONS.blobs, title: '光斑' },
            { id: 'ocean' as const, icon: BACKDROP_ICONS.ocean, title: 'ASCII 动画' },
            { id: 'plain' as const, icon: BACKDROP_ICONS.plain, title: '纯色' },
            { id: 'picture' as const, icon: BACKDROP_ICONS.picture, title: '图片' },
          ]}
          onValueChange={(backdrop) => void update({ backdrop })}
        />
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
  const [library, setLibrary] = useState<{ id: string; at: number; title: string }[]>([])

  const readLibrary = () => void api.pictureLibrary().then(setLibrary, () => setLibrary([]))
  // A link that is not a picture, or no picture from Bing today, is said here; the old one stays.
  const refresh = () =>
    void store.getState().refreshPicture().then((r) => setProblem(r.ok ? '' : `没换成：${r.error ?? '没取到图片'}`))
  useEffect(readLibrary, [api])

  const choose = (source: PictureSource) => {
    setProblem('')
    if (source === 'link' && !prefs.picture.link) return void update({ picture: { source, link: null } })
    void update({ picture: { source, link: prefs.picture.link } }).then(refresh)
  }

  return (
    <>
      <Field label="图片从哪来" hint={PICTURE_SOURCES.find((option) => option.id === prefs.picture.source)?.hint}>
        <Choice
          label="图片从哪来"
          value={prefs.picture.source}
          options={PICTURE_SOURCES.map((option) => ({ id: option.id, label: option.label }))}
          onValueChange={choose}
        />
      </Field>

      {background && (
        <Field label="现在的图" hint="只存在这台电脑上。">
          <img src={background} alt="当前背景" className="h-10 w-16 rounded-md border object-cover" />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void api.keepPicture(prefs.picture.source === 'bing' ? '必应每日' : '留下的图').then(readLibrary, () => {})
            }}
          >
            <Library />
            留在图库
          </Button>
          <Confirm
            trigger={<Button variant="ghost" size="sm" className="text-destructive" />}
            title="移除现在的图？"
            description="没留在图库的话，这张图就没了，背景换回光斑。"
            action="移除"
            onConfirm={() => void store.getState().setBackground(null)}
          >
            <Trash2 />
            移除
          </Confirm>
        </Field>
      )}

      {prefs.picture.source === 'link' && (
        <Field label="图片链接" hint="每次保存都取一次；不是图片的地址会说不成。">
          <div className="flex w-full flex-wrap items-center justify-end gap-1.5">
            <Input
              aria-label="图片链接"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://example.com/photo.jpg"
              className="h-8 flex-1 font-mono text-xs"
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!link.trim()}
              onClick={() => {
                const url = pictureLink(link)
                if (!url) return setProblem('这不像一个图片地址：要以 https:// 开头')
                setProblem('')
                void update({ picture: { source: 'link', link: url } }).then(refresh)
              }}
            >
              用它
            </Button>
          </div>
        </Field>
      )}

      {prefs.picture.source === 'upload' && (
        <Field label="上传图片" hint={`只存在这台电脑上，${MAX_PICTURE_BYTES / 2 ** 20} MB 以内。`}>
          <label className="inline-flex">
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
                void store.getState().setBackground(file)
              }}
            />
            <span className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'cursor-pointer')}>
              <ImageUp />
              {background ? '换一张' : '上传图片'}
            </span>
          </label>
        </Field>
      )}

      {(prefs.picture.source === 'library' || library.length > 0) && (
        <Field label="图库" hint={`留下 ${library.length} 张，最多 12 张，旧的先走。`}>
          <div className="flex w-full flex-col gap-1.5">
            {library.map((picture) => (
              <div key={picture.id} className="flex items-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{picture.title}</span>
                <Button variant="ghost" size="sm" onClick={() => void api.usePicture(picture.id).then(refresh)}>
                  用它
                </Button>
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
