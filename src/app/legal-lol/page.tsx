'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'

import { DoorwayArt } from '@/components/brand/doorway-art'
import { YMWordmark } from '@/components/brand/ym-logo'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

export default function LegalLolPage() {
  const [imageReady, setImageReady] = useState(false)
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [entered, setEntered] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Fetch and preload image
  useEffect(() => {
    fetch('/api/legal-lol')
      .then(res => res.json())
      .then(data => setImageSrc(data.image))
      .catch(() => setImageSrc('/legal-lol/aqil_peace.jpg'))
  }, [])

  useEffect(() => {
    if (!imageSrc) return

    const img = new Image()
    img.onload = () => setImageReady(true)
    img.onerror = () => setImageReady(true)
    img.src = imageSrc
  }, [imageSrc])

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
      }
    }
  }, [])

  function handleEnter() {
    const audio = new Audio('/legal-lol/rahman.mp3')
    audio.loop = true
    audioRef.current = audio
    audio.play().catch(() => {})
    setEntered(true)
  }

  // Loading state: fetching and preloading the image
  if (!imageReady) {
    return (
      <Doorway>
        <h1 className="doorway-rise-1 max-w-[14ch] font-display text-2xl uppercase leading-[1.45] lg:text-[40px]">
          Loading legal documents
        </h1>
        <p role="status" className="doorway-rise-2 flex items-center gap-2 opacity-80">
          <Icon icon={Loader2} className="animate-spin motion-reduce:animate-none" />
          Contacting our legal team
        </p>
      </Doorway>
    )
  }

  // Ready state: image preloaded, waiting for the member's tap
  if (!entered) {
    return (
      <Doorway>
        <h1 className="doorway-rise-1 max-w-[14ch] font-display text-2xl uppercase leading-[1.45] lg:text-[40px]">
          Your legal documents are ready
        </h1>
        <p className="doorway-rise-2 opacity-80">Read them with care. They are legally binding.</p>
        <Button
          size="lg"
          variant="secondary"
          onClick={handleEnter}
          className="doorway-rise-3 w-full max-w-[400px] justify-start bg-background text-foreground hover:bg-background/90"
        >
          Accept the terms and conditions
        </Button>
        <Link href="/login" className="doorway-rise-3 self-start text-sm font-semibold underline underline-offset-4 opacity-80">
          Back to sign in
        </Link>
      </Doorway>
    )
  }

  // Revealed state — full-screen image + audio playing
  return (
    <>
      <title>LEGALLY BINDING AGREEMENT</title>
      <div className="min-h-screen bg-black">
        <img
          src={imageSrc!}
          alt="Legal Documentation"
          className="w-full"
        />
        <Link
          href="/login"
          className="fixed bottom-4 right-4 z-10 bg-foreground px-3 py-2 text-sm font-semibold text-background underline underline-offset-4"
        >
          Back to safety
        </Link>
      </div>
    </>
  )
}

/** The dark doorway frame, the same as the phone Login. */
function Doorway({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh flex-col justify-end bg-foreground px-5 pb-10 pt-[calc(env(safe-area-inset-top)+64px)] text-background lg:pt-0 lg:justify-center lg:px-[clamp(48px,12vw,200px)] lg:pb-0">
      <DoorwayArt className="inset-0" />
      <YMWordmark
        label="Young Muslims"
        className="absolute left-5 top-[calc(env(safe-area-inset-top)+26px)] z-10 h-[14px] w-auto lg:left-12 lg:top-10 lg:h-5"
      />
      <div className="relative z-10 flex flex-col gap-4">{children}</div>
    </main>
  )
}
