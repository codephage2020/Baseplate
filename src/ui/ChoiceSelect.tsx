import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Choice } from '../shared/platforms'

/** A small labelled select over named choices (models, thinking strengths). */
export function ChoiceSelect(props: { label: string; value?: string; choices: Choice[]; onChange(id: string): void }) {
  const { label, value, choices, onChange } = props
  return (
    <Select
      value={value ?? null}
      items={choices.map((c) => ({ value: c.id, label: c.name }))}
      onValueChange={(id) => typeof id === 'string' && onChange(id)}
    >
      <SelectTrigger size="sm" aria-label={label} className="min-w-0 text-xs">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {choices.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
