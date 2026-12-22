import { useRef, useState } from "react"
import { ImagePlus, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { uploadImage } from "@/lib/cloudinaryUpload"
import { cn } from "@/lib/utils"

type Props = {
  value?: string | null
  onChange?: (url: string) => void
  onFile?: (file: File | null) => void
  folder?: string
  label?: string
  className?: string
  disabled?: boolean
}

export function ImageUpload({
  value,
  onChange,
  onFile,
  folder = "avatars",
  label = "Photo",
  className,
  disabled,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(value || "")

  const current = preview || value || ""

  const onPick = async (file?: File | null) => {
    onFile?.(file ?? null)
    if (!file || disabled) return
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file")
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image must be under 8MB")
      return
    }
    setBusy(true)
    try {
      const uploaded = await uploadImage(file, folder)
      setPreview(uploaded.url)
      onChange?.(uploaded.url)
      toast.success("Image uploaded to Cloudinary")
    } catch (error: unknown) {
      const err = error as { message?: string }
      toast.error(err?.message || "Upload failed")
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      {label ? (
        <p className="text-sm font-medium text-brand-dark">{label}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-blue-100 bg-brand-light/50">
          {current ? (
            <img src={current} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-5 w-5 text-primary/60" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
            )}
            {busy ? "Uploading…" : "Upload image"}
          </Button>
          {current ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || busy}
              onClick={() => {
                setPreview("")
                onChange?.("")
                onFile?.(null)
              }}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Remove
            </Button>
          ) : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          disabled={disabled || busy}
          onChange={(e) => void onPick(e.target.files?.[0])}
        />
      </div>
      <p className="text-[11px] text-muted-foreground">
        Uploads to Cloudinary · max 8MB
      </p>
    </div>
  )
}
