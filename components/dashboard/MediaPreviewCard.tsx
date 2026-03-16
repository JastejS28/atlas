"use client"

import { ExternalLink, FileAudio, FileText, FileVideo, Image as ImageIcon, PlayCircle } from "lucide-react"

function getYouTubeId(url: string): string | null {
  try {
    const u = new URL(url)
    const host = u.hostname.toLowerCase()

    if (host.includes("youtu.be")) {
      const id = u.pathname.split("/").filter(Boolean)[0]
      return id || null
    }

    if (host.includes("youtube.com")) {
      const fromQuery = u.searchParams.get("v")
      if (fromQuery) return fromQuery

      const parts = u.pathname.split("/").filter(Boolean)
      const markerIndex = parts.findIndex((p) => p === "shorts" || p === "embed" || p === "live")
      if (markerIndex >= 0 && parts[markerIndex + 1]) {
        return parts[markerIndex + 1]
      }
    }

    return null
  } catch {
    return null
  }
}

function fileExt(url: string): string {
  const clean = url.split("?")[0].toLowerCase()
  const last = clean.split(".").pop() ?? ""
  return last
}

export function classifyMedia(url: string): "youtube" | "image" | "video" | "audio" | "pdf" | "file" {
  const yt = getYouTubeId(url)
  if (yt) return "youtube"

  const ext = fileExt(url)
  if (["jpg", "jpeg", "png", "webp", "gif", "bmp", "svg"].includes(ext)) return "image"
  if (["mp4", "mov", "m4v", "webm", "mkv"].includes(ext)) return "video"
  if (["mp3", "wav", "m4a", "aac", "ogg", "flac"].includes(ext)) return "audio"
  if (ext === "pdf") return "pdf"
  return "file"
}

export function extractUrls(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s]+/g) ?? []
  return Array.from(new Set(found))
}

export function MediaPreviewCard({ url }: { url: string }) {
  const type = classifyMedia(url)
  const yt = type === "youtube" ? getYouTubeId(url) : null

  if (type === "youtube" && yt) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="group block rounded-xl overflow-hidden border border-[#D4C5B0] bg-white hover:shadow-md transition-shadow"
      >
        <div className="relative">
          <img
            src={`https://img.youtube.com/vi/${yt}/hqdefault.jpg`}
            alt="YouTube preview"
            className="h-28 w-full object-cover"
          />
          <span className="absolute inset-0 flex items-center justify-center">
            <PlayCircle size={34} className="text-white/95 drop-shadow" />
          </span>
        </div>
        <div className="px-3 py-2 flex items-center justify-between text-xs text-[#5C4033]">
          <span className="font-medium">YouTube Link</span>
          <ExternalLink size={12} />
        </div>
      </a>
    )
  }

  if (type === "image") {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block rounded-xl overflow-hidden border border-[#D4C5B0]">
        <img src={url} alt="Image attachment" className="h-28 w-full object-cover" />
      </a>
    )
  }

  if (type === "video") {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-center gap-3 rounded-xl border border-[#D4C5B0] bg-gradient-to-r from-[#1A3A5C] to-[#2B5C8A] px-3 py-2 text-white"
      >
        <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center">
          <FileVideo size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold">Video Attachment</p>
          <p className="text-[10px] text-white/80 truncate">Tap to open</p>
        </div>
        <ExternalLink size={12} className="text-white/80" />
      </a>
    )
  }

  if (type === "audio") {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-center gap-3 rounded-xl border border-[#D4C5B0] bg-gradient-to-r from-[#4B2C5E] to-[#6E3E8A] px-3 py-2 text-white"
      >
        <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center">
          <FileAudio size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold">Audio Attachment</p>
          <p className="text-[10px] text-white/80 truncate">Tap to open</p>
        </div>
        <ExternalLink size={12} className="text-white/80" />
      </a>
    )
  }

  if (type === "pdf") {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-center gap-3 rounded-xl border border-[#D4C5B0] bg-gradient-to-r from-[#7A231A] to-[#A43427] px-3 py-2 text-white"
      >
        <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center">
          <FileText size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold">PDF Document</p>
          <p className="text-[10px] text-white/80 truncate">Tap to open</p>
        </div>
        <ExternalLink size={12} className="text-white/80" />
      </a>
    )
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 rounded-xl border border-[#D4C5B0] bg-[#F5EFE6] px-3 py-2 text-[#3D2814]"
    >
      <div className="w-9 h-9 rounded-lg bg-white border border-[#D4C5B0] flex items-center justify-center">
        <ImageIcon size={16} className="text-[#8B6347]" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold">Attachment Link</p>
        <p className="text-[10px] text-[#8B6347] truncate">Tap to open</p>
      </div>
      <ExternalLink size={12} className="text-[#8B6347]" />
    </a>
  )
}
