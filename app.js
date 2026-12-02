const motionPreference = window.matchMedia('(prefers-reduced-motion: no-preference)')
const cycle = { duration: 13400, iterations: Infinity }
const hiddenDash = 1.02

function reveal(target, property, from, to, start, duration, easing = 'ease-in-out') {
    return target.animate([
        { [property]: from, offset: 0 },
        { [property]: from, offset: start / cycle.duration, easing },
        { [property]: to, offset: (start + duration) / cycle.duration },
        { [property]: to, offset: 1 },
    ], cycle)
}

function drawOutline(path, start, duration, easing) {
    path.setAttribute('pathLength', '1')
    return reveal(path, 'strokeDashoffset', `${hiddenDash}px`, '0px', start, duration, easing)
}

function eraseArtwork(svg) {
    const stroke = svg.querySelector('.erase-stroke')
    const eraser = svg.querySelector('.drawing-eraser')
    const start = Number(stroke.dataset.start)
    const duration = Number(stroke.dataset.duration)
    const length = stroke.getTotalLength()
    const samples = Math.ceil(length / 3)
    const fade = 100

    // Follow the same path and dash timing that remove color from the mask.
    const positions = Array.from({ length: samples + 1 }, (_, index) => {
        const progress = index / samples
        const { x, y } = stroke.getPointAtLength(length * progress)
        const strokeTime = (progress + hiddenDash - 1) / hiddenDash
        return {
            transform: `translate(${x}px, ${y}px)`,
            offset: (start + duration * strokeTime) / cycle.duration,
        }
    })

    return [
        drawOutline(stroke, start, duration, 'linear'),
        eraser.animate([
            { ...positions[0], offset: 0 },
            ...positions,
            { ...positions[samples], offset: 1 },
        ], cycle),
        eraser.animate([
            { opacity: 0, offset: 0 },
            { opacity: 0, offset: (start - fade) / cycle.duration },
            { opacity: 1, offset: start / cycle.duration },
            { opacity: 1, offset: (start + duration) / cycle.duration },
            { opacity: 0, offset: (start + duration + fade) / cycle.duration },
            { opacity: 0, offset: 1 },
        ], cycle),
    ]
}

function cachePortrait(portrait) {
    const vector = portrait.querySelector('.portrait-vector')
    const source = document.createElementNS(portrait.namespaceURI, 'svg')
    source.setAttribute('viewBox', portrait.getAttribute('viewBox'))

    // A static SVG image lets the browser reuse the painted artwork as the mask changes.
    for (const path of vector.children) {
        const copy = path.cloneNode(false)
        copy.removeAttribute('class')
        copy.setAttribute('fill', getComputedStyle(path).fill)
        source.append(copy)
    }

    const markup = new XMLSerializer().serializeToString(source)
    const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }))
    const image = document.createElementNS(portrait.namespaceURI, 'image')
    const { x, y, width, height } = portrait.viewBox.baseVal
    image.classList.add('portrait-artwork', 'portrait-image')
    for (const [attribute, value] of Object.entries({ x, y, width, height })) {
        image.setAttribute(attribute, value)
    }

    image.addEventListener('load', () => {
        URL.revokeObjectURL(url)
        portrait.classList.add('has-paint-image')
    }, { once: true })

    image.addEventListener('error', () => {
        URL.revokeObjectURL(url)
        portrait.classList.remove('has-paint-image')
        image.remove()
    }, { once: true })

    image.setAttribute('href', url)
    vector.after(image)
}

function createAnimation() {
    const sketch = document.querySelector('.portrait-sketch')
    const portraitStrokes = document.querySelectorAll('.portrait-sketch path, #portrait-paint path:not(.erase-stroke)')
    const animations = Array.from(portraitStrokes, (path) => {
        const { start, duration } = path.dataset
        return drawOutline(path, Number(start), Number(duration))
    })
    animations.push(reveal(sketch, 'opacity', 1, 0, 3000, 1800))

    document.querySelectorAll('.lettering-artwork .inner-box').forEach((path, index) => {
        animations.push(drawOutline(path, 3100 + index * 120, 590))
    })

    document.querySelectorAll('.lettering-artwork path:not(.inner-box)').forEach((path, index) => {
        animations.push(drawOutline(path, 3550 + index * 155, 1000))
        animations.push(reveal(path, 'fillOpacity', 0, 1, 4780 + index * 100, 560))
    })

    return [
        ...animations,
        ...eraseArtwork(document.querySelector('#fubuki-text')),
        ...eraseArtwork(document.querySelector('#fubuki')),
    ]
}

if (typeof Element.prototype.animate === 'function') {
    const root = document.documentElement
    root.classList.toggle('animation-pending', motionPreference.matches)

    document.addEventListener('DOMContentLoaded', () => {
        const portrait = document.querySelector('#fubuki')
        let animations

        function syncMotion() {
            if (motionPreference.matches) {
                if (!animations) {
                    animations = createAnimation()
                    try {
                        cachePortrait(portrait)
                    } catch (error) {
                        console.warn('The portrait image could not be cached.', error)
                    }
                }
                animations.forEach(animation => animation.play())
            } else {
                animations?.forEach(animation => animation.cancel())
            }
            root.classList.toggle('is-painting', motionPreference.matches)
        }

        try {
            syncMotion()
            motionPreference.addEventListener('change', syncMotion)
        } finally {
            root.classList.remove('animation-pending')
        }
    }, { once: true })
}
