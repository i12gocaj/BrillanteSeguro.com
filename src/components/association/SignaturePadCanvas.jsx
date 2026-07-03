'use client'

import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react'
import SignaturePad from 'signature_pad'

const SignaturePadCanvas = forwardRef(function SignaturePadCanvas({ className = '' }, ref) {
    const canvasRef = useRef(null)
    const signaturePadRef = useRef(null)
    const previousBodyOverflowRef = useRef('')
    const previousHtmlOverflowRef = useRef('')
    const pageScrollLockedRef = useRef(false)

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return undefined
        let lastCanvasWidth = 0
        let lastCanvasHeight = 0

        const lockPageScroll = () => {
            if (pageScrollLockedRef.current) return
            pageScrollLockedRef.current = true
            previousBodyOverflowRef.current = document.body.style.overflow
            previousHtmlOverflowRef.current = document.documentElement.style.overflow
            document.body.style.overflow = 'hidden'
            document.documentElement.style.overflow = 'hidden'
            canvas.style.touchAction = 'none'
        }

        const unlockPageScroll = () => {
            if (!pageScrollLockedRef.current) return
            pageScrollLockedRef.current = false
            document.body.style.overflow = previousBodyOverflowRef.current
            document.documentElement.style.overflow = previousHtmlOverflowRef.current
            canvas.style.touchAction = 'pan-y pinch-zoom'
        }

        const preventTouchMoveWhileDrawing = (event) => {
            if (pageScrollLockedRef.current) {
                event.preventDefault()
            }
        }

        const resizeCanvas = () => {
            const signaturePad = signaturePadRef.current
            const ratio = Math.max(window.devicePixelRatio || 1, 1)
            const nextWidth = Math.floor(canvas.offsetWidth * ratio)
            const nextHeight = Math.floor(canvas.offsetHeight * ratio)

            if (nextWidth <= 0 || nextHeight <= 0) {
                return
            }

            if (nextWidth === lastCanvasWidth && nextHeight === lastCanvasHeight) {
                return
            }

            const previousData = signaturePad && !signaturePad.isEmpty()
                ? signaturePad.toData()
                : []

            canvas.width = nextWidth
            canvas.height = nextHeight
            canvas.getContext('2d').scale(ratio, ratio)
            lastCanvasWidth = nextWidth
            lastCanvasHeight = nextHeight

            if (signaturePad) {
                signaturePad.clear()
                if (previousData.length > 0) {
                    signaturePad.fromData(previousData)
                }
            }
        }

        const signaturePad = new SignaturePad(canvas, {
            backgroundColor: 'rgba(0,0,0,0)',
            penColor: '#111827',
            minWidth: 1.2,
            maxWidth: 2.4
        })
        signaturePadRef.current = signaturePad
        resizeCanvas()
        canvas.style.touchAction = 'pan-y pinch-zoom'

        canvas.addEventListener('pointerdown', lockPageScroll)
        canvas.addEventListener('touchstart', lockPageScroll, { passive: true })
        canvas.addEventListener('mousedown', lockPageScroll)
        document.addEventListener('touchmove', preventTouchMoveWhileDrawing, { passive: false })
        window.addEventListener('pointerup', unlockPageScroll)
        window.addEventListener('touchend', unlockPageScroll)
        window.addEventListener('touchcancel', unlockPageScroll)
        window.addEventListener('mouseup', unlockPageScroll)
        window.addEventListener('pointercancel', unlockPageScroll)
        window.addEventListener('blur', unlockPageScroll)
        document.addEventListener('visibilitychange', unlockPageScroll)
        window.addEventListener('resize', resizeCanvas)

        return () => {
            unlockPageScroll()
            signaturePad.off()
            canvas.removeEventListener('pointerdown', lockPageScroll)
            canvas.removeEventListener('touchstart', lockPageScroll)
            canvas.removeEventListener('mousedown', lockPageScroll)
            document.removeEventListener('touchmove', preventTouchMoveWhileDrawing)
            window.removeEventListener('pointerup', unlockPageScroll)
            window.removeEventListener('touchend', unlockPageScroll)
            window.removeEventListener('touchcancel', unlockPageScroll)
            window.removeEventListener('mouseup', unlockPageScroll)
            window.removeEventListener('pointercancel', unlockPageScroll)
            window.removeEventListener('blur', unlockPageScroll)
            document.removeEventListener('visibilitychange', unlockPageScroll)
            window.removeEventListener('resize', resizeCanvas)
        }
    }, [])

    useImperativeHandle(ref, () => ({
        clear() {
            signaturePadRef.current?.clear()
        },
        isEmpty() {
            return signaturePadRef.current?.isEmpty() ?? true
        },
        toDataURL() {
            return signaturePadRef.current?.toDataURL('image/png') || ''
        }
    }))

    return (
        <div className={`rounded-2xl border border-white/10 bg-dark-950/40 p-3 ${className}`}>
            <canvas
                ref={canvasRef}
                className="h-48 w-full rounded-xl bg-white [touch-action:pan-y]"
            />
        </div>
    )
})

export default SignaturePadCanvas
