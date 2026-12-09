import { PropsWithChildren, ReactNode, useEffect, useState } from "react"
import { apiGet, errorMessage } from "../lib/api"
import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Switch,
  Text,
  Textarea,
} from "@medusajs/ui"

export const PageShell = ({
  title,
  description,
  actions,
  children,
}: PropsWithChildren<{
  title: string
  description?: string
  actions?: ReactNode
}>) => (
  <Container className="divide-y p-0">
    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
      <div>
        <Heading level="h1">{title}</Heading>
        {description ? (
          <Text size="small" className="text-ui-fg-subtle mt-1">
            {description}
          </Text>
        ) : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </div>
    <div className="flex flex-col gap-6 px-6 py-6">{children}</div>
  </Container>
)

export const Section = ({
  title,
  description,
  children,
  actions,
}: PropsWithChildren<{
  title: string
  description?: string
  actions?: ReactNode
}>) => (
  <section className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <Heading level="h2">{title}</Heading>
        {description ? (
          <Text size="small" className="text-ui-fg-subtle">
            {description}
          </Text>
        ) : null}
      </div>
      {actions}
    </div>
    {children}
  </section>
)

export const Field = ({
  label,
  hint,
  children,
}: PropsWithChildren<{ label: string; hint?: string }>) => (
  <div className="flex flex-col gap-y-2">
    <Label size="small">{label}</Label>
    {children}
    {hint ? (
      <Text size="xsmall" className="text-ui-fg-subtle">
        {hint}
      </Text>
    ) : null}
  </div>
)

export const TextField = ({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = "text",
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  hint?: string
  type?: string
}) => (
  <Field label={label} hint={hint}>
    <Input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  </Field>
)

export const TextArea = ({
  label,
  value,
  onChange,
  rows = 6,
  hint,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  rows?: number
  hint?: string
  placeholder?: string
}) => (
  <Field label={label} hint={hint}>
    <Textarea
      rows={rows}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  </Field>
)

export const ColorField = ({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) => (
  <Field label={label}>
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000"}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-10 cursor-pointer rounded border border-ui-border-base bg-transparent"
        aria-label={label}
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-32 font-mono"
      />
    </div>
  </Field>
)

export const ToggleField = ({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (value: boolean) => void
}) => (
  <div className="flex items-start justify-between gap-4 rounded-lg border border-ui-border-base px-4 py-3">
    <div>
      <Text size="small" weight="plus">
        {label}
      </Text>
      {description ? (
        <Text size="xsmall" className="text-ui-fg-subtle">
          {description}
        </Text>
      ) : null}
    </div>
    <Switch checked={checked} onCheckedChange={onChange} />
  </div>
)

export const ErrorNote = ({ message }: { message: string | null }) =>
  message ? (
    <Alert variant="error">{message}</Alert>
  ) : null

export const InfoNote = ({ children }: PropsWithChildren) => (
  <Alert variant="info">{children}</Alert>
)

export const Loader = ({ label = "Memuat..." }: { label?: string }) => (
  <div className="flex items-center gap-2 py-6">
    <div className="h-4 w-4 animate-spin rounded-full border-2 border-ui-border-base border-t-ui-fg-base" />
    <Text size="small" className="text-ui-fg-subtle">
      {label}
    </Text>
  </div>
)

export const EmptyNote = ({ children }: PropsWithChildren) => (
  <div className="rounded-lg border border-dashed border-ui-border-base px-4 py-6 text-center">
    <Text size="small" className="text-ui-fg-subtle">
      {children}
    </Text>
  </div>
)

/** Loads data once and exposes a refresh function. */
export function useApiData<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    apiGet<T>(path)
      .then(
        (result) => {
          if (!cancelled) {
            setData(result)
            setError(null)
          }
        },
        (failure) => {
          if (!cancelled) setError(errorMessage(failure))
        }
      )
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [path, reloadKey])

  return {
    data,
    setData,
    error,
    loading,
    refresh: () => setReloadKey((key) => key + 1),
  }
}

export const SaveButton = ({
  onClick,
  loading,
  label = "Simpan",
}: {
  onClick: () => void
  loading?: boolean
  label?: string
}) => (
  <Button size="small" isLoading={loading} onClick={onClick}>
    {label}
  </Button>
)
