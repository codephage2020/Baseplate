import { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Panel } from '../Panel'
import { Field, Section } from './Section'

const today = () => new Date().toLocaleDateString('sv')
const errorOf = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** Version, where the data lives, what this build is, and the backup file. */
export function AboutSection() {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    void window.newtab.version().then(setVersion, () => setVersion(null))
  }, [])

  const picker = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; failed?: boolean } | null>(null)
  // A file chosen, waiting for the user to say it replaces the settings.
  const [pending, setPending] = useState<File | null>(null)

  const exportBackup = async () => {
    setBusy(true)
    try {
      const url = URL.createObjectURL(await window.newtab.exportBackup())
      const link = document.createElement('a')
      link.href = url
      link.download = `baseplate-${today()}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setNote({ text: `没能导出：${errorOf(err)}`, failed: true })
    }
    setBusy(false)
  }

  const runImport = async (file: File) => {
    setPending(null)
    setBusy(true)
    try {
      await window.newtab.importBackup(file)
      // Every part of the page reads the settings anew.
      location.reload()
    } catch (err) {
      setNote({ text: `没能导入：${errorOf(err)}`, failed: true })
      setBusy(false)
    }
  }

  const chosen = (file: File | undefined) => {
    if (!file) return
    setNote(null)
    setPending(file)
  }

  return (
    <Section title="关于">
      <Panel>
        <dl className="flex flex-col gap-1 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">版本</dt>
            <dd>{version ?? '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">对话保存在</dt>
            <dd>各网站自己的页面上</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">网站上的账号</dt>
            <dd>就是你的登录状态，Baseplate 不另外保存</dd>
          </div>
        </dl>
      </Panel>
      <Field label="备份" hint="设置和新标签页存成一个文件。背景图片不在里面。">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void exportBackup()}>
          导出
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => picker.current?.click()}>
          导入…
        </Button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          aria-label="选择备份文件"
          hidden
          onChange={(e) => {
            void chosen(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </Field>
      {note && (
        <p role={note.failed ? 'alert' : 'status'} className={`text-xs ${note.failed ? 'text-destructive' : 'text-muted-foreground'}`}>
          {note.text}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        问题和回答都在各网站自己的页面上；Baseplate 只把问题送过去。
      </p>
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>用备份里的设置替换现在的？</AlertDialogTitle>
            <AlertDialogDescription>
              平台、外观和新标签页都换成备份里的。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => pending && void runImport(pending)}>替换设置</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  )
}
