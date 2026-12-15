import { Chess } from './vendor/chess.js'

const pieceAssetPaths = {}
for (const set of ['default-set', 'eclipse-set', 'frutta-verdura-set', 'medieval-set']) {
    for (const color of ['white', 'black']) {
        for (const name of ['pawn', 'queen', 'king', 'knight', 'rook', 'bishop']) {
            const path = `imgs/${set}/${color}/${name}.svg`
            pieceAssetPaths[path] = path
        }
    }
}
const PIECE_ASSETS = import.meta.env?.BASE_URL
    ? Object.fromEntries(Object.entries(import.meta.glob('../imgs/*/{white,black}/*.svg', {
        eager: true,
        query: '?url',
        import: 'default',
    })).map(([path, url]) => [path.replace(/^\.\.\//, ''), url]))
    : pieceAssetPaths
const STORAGE_KEY = 'casa-scacchi-game-v1'
const ROTATION_STORAGE_KEY = 'casa-scacchi-auto-rotate-v1'
const ROTATION_ANIMATION_STORAGE_KEY = 'casa-scacchi-rotate-animation-v1'
const THEME_STORAGE_KEY = 'casa-scacchi-theme-v1'
const PIECE_SET_STORAGE_KEY = 'casa-scacchi-piece-set-v1'
const PIECES = {
    w: { k: '\u2654', q: '\u2655', r: '\u2656', b: '\u2657', n: '\u2658', p: '\u2659' },
    b: { k: '\u265a', q: '\u265b', r: '\u265c', b: '\u265d', n: '\u265e', p: '\u265f' },
}
const PIECE_VALUES = { q: 9, r: 5, b: 3, n: 3, p: 1 }
const PIECE_NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const PIECE_LABELS = { k: 're', q: 'donna', r: 'torre', b: 'alfiere', n: 'cavallo', p: 'pedone' }
const MOVE_PIECE_LABELS = { k: 'Re', q: 'Donna', r: 'Torre', b: 'Alfiere', n: 'Cavallo', p: 'Pedone' }
const HISTORY_PREVIEW_PIECE_DURATION_MS = 230
const FILES = 'abcdefgh'
const chess = new Chess()
let selectedSquare = null
let focusedSquare = 'e2'
let legalTargets = []
let pendingPromotion = null
let isAnimating = false
let activeDrag = null
let suppressNextClick = false
let autoRotateEnabled = true
let rotationAnimationEnabled = true
let deferBoardOrientation = false
let pendingHistory = null
let historyPreviewAnimating = false
let themePreference = 'system'
let pieceSet = 'default-set'
const faviconLink = document.querySelector('#animated-favicon')
const faviconPieceNames = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
let previousFaviconPath = null

function animateFavicon() {
    const faviconPaths = faviconPieceNames.map((pieceName) => `imgs/${pieceSet}/white/${pieceName}.svg`)
    const availablePaths = faviconPaths.filter((path) => path !== previousFaviconPath)
    previousFaviconPath = availablePaths[Math.floor(Math.random() * availablePaths.length)]
    faviconLink.href = PIECE_ASSETS[previousFaviconPath]
}

animateFavicon()
window.setInterval(animateFavicon, 300)

try {
    autoRotateEnabled = localStorage.getItem(ROTATION_STORAGE_KEY) !== 'false'
} catch {
    autoRotateEnabled = true
}
try {
    rotationAnimationEnabled = localStorage.getItem(ROTATION_ANIMATION_STORAGE_KEY) !== 'false'
} catch {
    rotationAnimationEnabled = true
}
try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY)
    if (['system', 'light', 'dark'].includes(savedTheme)) themePreference = savedTheme
} catch {
    themePreference = 'system'
}
try {
    const savedPieceSet = localStorage.getItem(PIECE_SET_STORAGE_KEY)
    if (['default-set', 'eclipse-set', 'frutta-verdura-set', 'medieval-set'].includes(savedPieceSet)) pieceSet = savedPieceSet
    if (savedPieceSet === 'set-frutta-verdura') pieceSet = 'frutta-verdura-set'
} catch {
    pieceSet = 'default-set'
}

const boardElement = document.querySelector('#board')
const boardColumnElement = document.querySelector('.board-column')
const moveList = document.querySelector('#move-list')
const promotionDialog = document.querySelector('#promotion-dialog')
const settingsDialog = document.querySelector('#settings-dialog')
const gameOverDialog = document.querySelector('#game-over-dialog')
const themeSelect = document.querySelector('#theme-select')
const pieceSetSelect = document.querySelector('#piece-set-select')
const orientationSelect = document.querySelector('#orientation-select')

function applyTheme() {
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const resolvedTheme = themePreference === 'system'
        ? (systemPrefersDark ? 'dark' : 'light')
        : themePreference
    document.documentElement.dataset.theme = resolvedTheme
    document.querySelector('meta[name="theme-color"]').content = resolvedTheme === 'dark' ? '#101513' : '#f1f3ed'
    themeSelect.value = themePreference
}

function restoreGame() {
    try {
        const savedPgn = localStorage.getItem(STORAGE_KEY)
        if (savedPgn) chess.loadPgn(savedPgn)
    } catch {
        localStorage.removeItem(STORAGE_KEY)
    }
}

function persistGame() {
    localStorage.setItem(STORAGE_KEY, chess.pgn())
}

function squareName(row, col) {
    return `${FILES[col]}${8 - row}`
}

function syncBoardOrientation() {
    const blackView = autoRotateEnabled && chess.turn() === 'b'
    boardElement.classList.toggle('flipped', blackView)
    boardElement.classList.toggle('no-rotation-animation', !rotationAnimationEnabled)
    boardColumnElement.classList.toggle('black-view', blackView)
}

function renderBoard() {
    const activeSquare = document.activeElement?.dataset.square
    if (activeSquare) focusedSquare = activeSquare
    if (!deferBoardOrientation) syncBoardOrientation()

    const history = chess.history({ verbose: true })
    const lastMove = history.at(-1)
    const checkedKing = chess.isCheck() ? chess.board().flat().find((piece) => piece?.type === 'k' && piece.color === chess.turn()) : null
    const squares = []

    for (let row = 0; row < 8; row += 1) {
        for (let col = 0; col < 8; col += 1) {
            const square = squareName(row, col)
            const piece = chess.get(square)
            const isLight = (row + col) % 2 !== 0
            const isLastMove = lastMove && (lastMove.from === square || lastMove.to === square)
            const isTarget = legalTargets.includes(square)
            const isCapture = isTarget && Boolean(piece)
            const isChecked = checkedKing && piece?.type === 'k' && piece.color === chess.turn()
            const classes = ['square', isLight ? 'light' : 'dark']
            if (isLastMove) classes.push('last-move')
            if (isTarget) classes.push(isCapture ? 'capture-target' : 'move-target')
            if (isChecked) classes.push('in-check')
            if (selectedSquare === square) classes.push('selected')

            const pieceColor = piece?.color === 'w' ? 'white' : 'black'
            const pieceName = piece ? PIECE_NAMES[piece.type] : ''
            const pieceId = piece ? `piece-${pieceColor}-${pieceName}-${square}` : ''
            const pieceImage = piece
                ? `<img id="${pieceId}" class="piece piece-${pieceColor}" src="${PIECE_ASSETS[`imgs/${pieceSet}/${pieceColor}/${pieceName}.svg`]}" alt="" aria-hidden="true" draggable="false">`
                : ''

            squares.push(`<button class="${classes.join(' ')}" tabindex="${focusedSquare === square ? '0' : '-1'}" data-square="${square}" aria-label="${square}${piece ? `, ${pieceColor === 'white' ? 'bianco' : 'nero'} ${PIECE_LABELS[piece.type]}` : ', casella vuota'}" aria-pressed="${selectedSquare === square}" type="button">${col === 0 ? `<span class="coordinate rank-coordinate">${8 - row}</span>` : ''}${row === 7 ? `<span class="coordinate file-coordinate">${FILES[col]}</span>` : ''}${pieceImage}</button>`)
        }
    }
    boardElement.innerHTML = squares.join('')
    if (activeSquare) boardElement.querySelector(`[data-square="${activeSquare}"]`)?.focus({ preventScroll: true })
}

function renderMoves() {
    const moves = pendingHistory?.moves ?? chess.history({ verbose: true })
    const rows = moves.map((move, index) => {
        const moveLabel = index + 1
        const latestClass = index === moves.length - 1 ? ' latest-move' : ''
        const selectedClass = index === pendingHistory?.selectedIndex ? ' selected-move' : ''
        const futureClass = pendingHistory && index > pendingHistory.selectedIndex ? ' future-move' : ''
        const pieceColorClass = move.color === 'w' ? 'white-move-piece' : 'black-move-piece'
        const colorLabel = move.color === 'w' ? 'Bianco' : 'Nero'
        return `<button class="move-row${latestClass}${selectedClass}${futureClass}" type="button" data-move-index="${index}" aria-label="Mossa ${moveLabel}, ${colorLabel}: ${move.san}. Seleziona per rivedere la partita da questa mossa." aria-pressed="${index === pendingHistory?.selectedIndex}"><span class="move-number">${moveLabel}</span><span class="move-details"><span class="move-piece ${pieceColorClass}" aria-hidden="true" title="${MOVE_PIECE_LABELS[move.piece]}">${PIECES[move.color][move.piece]}</span><span class="move-coordinates">${move.from} <span aria-hidden="true">&rarr;</span> ${move.to}</span></span></button>`
    })
    moveList.innerHTML = rows.length ? rows.reverse().join('') : '<div class="empty-moves">Le mosse appariranno qui.</div>'
    if (pendingHistory) {
        const selectedMove = moveList.querySelector(`[data-move-index="${pendingHistory.selectedIndex}"]`)
        if (selectedMove) {
            const listRect = moveList.getBoundingClientRect()
            const moveRect = selectedMove.getBoundingClientRect()
            if (moveRect.left < listRect.left) moveList.scrollLeft -= listRect.left - moveRect.left
            else if (moveRect.right > listRect.right) moveList.scrollLeft += moveRect.right - listRect.right
            if (moveRect.top < listRect.top) moveList.scrollTop -= listRect.top - moveRect.top
            else if (moveRect.bottom > listRect.bottom) moveList.scrollTop += moveRect.bottom - listRect.bottom
        }
    } else {
        moveList.scrollTop = 0
        moveList.scrollLeft = 0
    }
    const count = moves.length
    document.querySelector('#move-count').textContent = `${count} ${count === 1 ? 'mossa' : 'mosse'}`
    const actions = document.querySelector('#history-actions')
    actions.hidden = !pendingHistory
    document.querySelector('#history-confirm').disabled = !pendingHistory || historyPreviewAnimating
    document.querySelector('#history-cancel').disabled = historyPreviewAnimating
    if (pendingHistory) {
        document.querySelector('#history-preview-label').textContent = historyPreviewAnimating
            ? `Ritorno alla mossa ${pendingHistory.selectedIndex + 1}...`
            : `Anteprima dopo la mossa ${pendingHistory.selectedIndex + 1}`
    }
}

function replayMoves(moves) {
    chess.reset()
    for (const move of moves) {
        chess.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    }
}

function planHistoryTransition(moves, currentCount, targetCount) {
    const positions = new Map()
    const currentBoard = chess.board()
    for (let row = 0; row < 8; row += 1) {
        for (let col = 0; col < 8; col += 1) {
            const piece = currentBoard[row][col]
            if (!piece) continue
            const square = squareName(row, col)
            positions.set(square, { origin: square, incoming: false })
        }
    }

    const moveToken = (from, to) => {
        const token = positions.get(from)
        positions.delete(from)
        if (token) positions.set(to, token)
    }
    const rookSquares = (move, backward) => {
        const rank = move.color === 'w' ? '1' : '8'
        if (move.flags.includes('k')) return backward ? [`f${rank}`, `h${rank}`] : [`h${rank}`, `f${rank}`]
        if (move.flags.includes('q')) return backward ? [`d${rank}`, `a${rank}`] : [`a${rank}`, `d${rank}`]
        return null
    }

    if (currentCount > targetCount) {
        for (let index = currentCount - 1; index >= targetCount; index -= 1) {
            const move = moves[index]
            moveToken(move.to, move.from)
            const rookRoute = rookSquares(move, true)
            if (rookRoute) moveToken(rookRoute[0], rookRoute[1])
            if (move.captured) {
                const capturedSquare = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to
                positions.set(capturedSquare, { origin: null, incoming: true })
            }
        }
    } else {
        for (let index = currentCount; index < targetCount; index += 1) {
            const move = moves[index]
            if (move.captured) {
                const capturedSquare = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to
                positions.delete(capturedSquare)
            }
            moveToken(move.from, move.to)
            const rookRoute = rookSquares(move, false)
            if (rookRoute) moveToken(rookRoute[0], rookRoute[1])
        }
    }

    const routes = []
    const incomingSquares = []
    for (const [square, token] of positions) {
        if (token.incoming) incomingSquares.push(square)
        else if (token.origin !== square) routes.push({ from: token.origin, to: square })
    }
    return { routes, incomingSquares }
}

function animateHistoryPreview() {
    if (!pendingHistory) return

    const targetCount = pendingHistory.selectedIndex + 1
    const currentMoves = chess.history({ verbose: true })
    const currentCount = currentMoves.length
    if (currentCount === targetCount) {
        historyPreviewAnimating = false
        if (autoRotateEnabled) syncBoardOrientation()
        if (pendingHistory.cancelAfterPreview) {
            pendingHistory = null
            render()
        } else {
            renderMoves()
            renderStatus()
        }
        return
    }

    const { routes, incomingSquares } = planHistoryTransition(pendingHistory.moves, currentCount, targetCount)
    const animationPlans = prepareRouteAnimations(routes)
    const animateIncoming = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

    deferBoardOrientation = autoRotateEnabled
    replayMoves(pendingHistory.moves.slice(0, targetCount))
    selectedSquare = null
    legalTargets = []
    render()
    deferBoardOrientation = false

    playMoveAnimations(animationPlans, () => {
        window.requestAnimationFrame(() => {
            historyPreviewAnimating = false
            if (autoRotateEnabled) syncBoardOrientation()
            if (pendingHistory?.cancelAfterPreview) {
                pendingHistory = null
                render()
            } else {
                renderMoves()
                renderStatus()
            }
        })
    }, {
        duration: HISTORY_PREVIEW_PIECE_DURATION_MS,
        staggerMs: 35,
        incomingSquares: animateIncoming ? incomingSquares : [],
    })
}

function renderCaptured() {
    const capturedByWhite = []
    const capturedByBlack = []
    for (const move of chess.history({ verbose: true })) {
        if (move.captured) (move.color === 'w' ? capturedByWhite : capturedByBlack).push(move.captured)
    }
    const renderPieces = (pieces) => pieces.sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a]).map((piece) => `<span aria-hidden="true">${PIECES[pieces === capturedByWhite ? 'b' : 'w'][piece]}</span>`).join('')
    document.querySelector('#white-captured').innerHTML = renderPieces(capturedByWhite)
    document.querySelector('#black-captured').innerHTML = renderPieces(capturedByBlack)
}

function renderStatus() {
    const gameOver = chess.isGameOver()
    const turn = chess.turn()
    const whitePlayer = document.querySelector('#white-player')
    const blackPlayer = document.querySelector('#black-player')
    const gameStatus = document.querySelector('#game-status')
    const announcement = document.querySelector('#game-announcement')
    const checkmate = chess.isCheckmate()
    const draw = !checkmate && chess.isDraw()
    const winner = turn === 'w' ? 'Neri' : 'Bianchi'
    const currentPlayer = turn === 'w' ? 'Bianchi' : 'Neri'
    let statusText = ''

    if (checkmate) statusText = `Scacco matto. Vincono i ${winner}.`
    else if (chess.isStalemate()) statusText = 'Patta per stallo.'
    else if (chess.isThreefoldRepetition()) statusText = 'Patta per ripetizione della posizione.'
    else if (chess.isInsufficientMaterial()) statusText = 'Patta per materiale insufficiente.'
    else if (draw) statusText = 'Partita patta.'
    else if (chess.isCheck()) statusText = `Scacco ai ${currentPlayer.toLowerCase()}.`

    gameStatus.textContent = checkmate ? '' : statusText
    gameStatus.hidden = checkmate || !statusText
    announcement.textContent = checkmate || draw
        ? statusText
        : `${statusText ? `${statusText} ` : ''}Tocca ai ${currentPlayer}.`

    if (checkmate && !pendingHistory && !gameOverDialog.open) {
        const winnerColor = turn === 'w' ? 'b' : 'w'
        const winner = winnerColor === 'w' ? 'Bianchi' : 'Neri'
        document.querySelector('#victory-title').textContent = `Vincono i ${winner}!`
        document.querySelector('#victory-piece').textContent = PIECES[winnerColor].k
        gameOverDialog.dataset.winner = winnerColor === 'w' ? 'white' : 'black'
        gameOverDialog.showModal()
    }

    whitePlayer.classList.toggle('is-turn', !gameOver && turn === 'w')
    blackPlayer.classList.toggle('is-turn', !gameOver && turn === 'b')
    whitePlayer.setAttribute('aria-label', `Bianchi, Giocatore 1${!gameOver && turn === 'w' ? ', turno attuale' : ''}${checkmate && turn === 'w' ? ', partita persa per scacco matto' : ''}${draw ? ', partita patta' : ''}`)
    blackPlayer.setAttribute('aria-label', `Neri, Giocatore 2${!gameOver && turn === 'b' ? ', turno attuale' : ''}${checkmate && turn === 'b' ? ', partita persa per scacco matto' : ''}${draw ? ', partita patta' : ''}`)
    document.querySelector('#undo-move').disabled = chess.history().length === 0 || Boolean(pendingHistory)
    document.querySelector('#new-game').disabled = Boolean(pendingHistory)
    document.querySelector('#new-game').classList.toggle('finished', gameOver)
    orientationSelect.value = autoRotateEnabled ? 'automatic' : 'fixed'
    document.querySelector('#rotation-animation-toggle').setAttribute('aria-pressed', String(rotationAnimationEnabled))
    document.querySelector('#rotation-animation-state').textContent = rotationAnimationEnabled ? 'Attiva' : 'Disattivata'
    pieceSetSelect.value = pieceSet
}

function render() {
    renderBoard()
    renderMoves()
    renderCaptured()
    renderStatus()
}

function selectSquare(square) {
    selectedSquare = square
    legalTargets = chess.moves({ square, verbose: true }).map((move) => move.to)
    renderBoard()
}

function prepareRouteAnimations(routes) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return []

    return routes.flatMap(({ from, to }) => {
        const source = boardElement.querySelector(`[data-square="${from}"] .piece`)
        const destination = boardElement.querySelector(`[data-square="${to}"]`)
        if (!source || !destination) return []

        const clone = source.cloneNode(true)
        clone.style.visibility = ''

        return [{
            clone,
            fromRect: source.getBoundingClientRect(),
            toSquare: to,
        }]
    })
}

function prepareMoveAnimations(move) {
    const routes = [{ from: move.from, to: move.to }]
    if (move.flags.includes('k')) {
        const rank = move.color === 'w' ? '1' : '8'
        routes.push({ from: `h${rank}`, to: `f${rank}` })
    } else if (move.flags.includes('q')) {
        const rank = move.color === 'w' ? '1' : '8'
        routes.push({ from: `a${rank}`, to: `d${rank}` })
    }
    return prepareRouteAnimations(routes)
}

function prepareUndoAnimations(move) {
    const routes = [{ from: move.to, to: move.from }]
    if (move.flags.includes('k')) {
        const rank = move.color === 'w' ? '1' : '8'
        routes.push({ from: `f${rank}`, to: `h${rank}` })
    } else if (move.flags.includes('q')) {
        const rank = move.color === 'w' ? '1' : '8'
        routes.push({ from: `d${rank}`, to: `a${rank}` })
    }
    return prepareRouteAnimations(routes)
}

function playMoveAnimations(plans, onComplete, { duration = 230, staggerMs = 0, incomingSquares = [] } = {}) {
    const animations = plans.flatMap((plan, index) => {
        const target = boardElement.querySelector(`[data-square="${plan.toSquare}"] .piece`)
        if (!target) return []

        const targetRect = target.getBoundingClientRect()
        const clone = plan.clone
        clone.removeAttribute('id')
        clone.classList.add('piece-animation-clone')
        clone.style.left = `${plan.fromRect.left}px`
        clone.style.top = `${plan.fromRect.top}px`
        clone.style.width = `${plan.fromRect.width}px`
        clone.style.height = `${plan.fromRect.height}px`
        document.body.append(clone)
        target.style.visibility = 'hidden'

        const animation = clone.animate([
            { transform: 'translate(0, 0)' },
            { transform: `translate(${targetRect.left - plan.fromRect.left}px, ${targetRect.top - plan.fromRect.top}px)` },
        ], {
            duration,
            delay: index * staggerMs,
            easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)',
            fill: 'forwards',
        })

        return [{ clone, target, animation }]
    })

    animations.push(...incomingSquares.flatMap((square, index) => {
        const target = boardElement.querySelector(`[data-square="${square}"] .piece`)
        if (!target) return []

        const animation = target.animate([
            { opacity:0 },
            { opacity:1 },
        ], {
            duration,
            delay: (plans.length + index) * staggerMs,
            easing:'ease-out',
            fill:'both',
        })
        return [{ clone:null, target, animation }]
    }))

    if (animations.length === 0) {
        onComplete?.()
        return
    }
    isAnimating = true
    let remaining = animations.length

    for (const { clone, target, animation } of animations) {
        let finished = false
        const finish = () => {
            if (finished) return
            finished = true
            clone?.remove()
            target.style.visibility = ''
            target.style.opacity = ''
            remaining -= 1
            if (remaining === 0) {
                isAnimating = false
                onComplete?.()
            }
        }
        animation.onfinish = finish
        animation.oncancel = finish
    }
}

function playDroppedPieceAnimation(clone, toSquare, { duration = 150, returning = false, onComplete } = {}) {
    const target = boardElement.querySelector(`[data-square="${toSquare}"] .piece`)
    if (!target) {
        clone.remove()
        onComplete?.()
        return
    }

    const targetRect = target.getBoundingClientRect()
    const startLeft = Number.parseFloat(clone.style.left)
    const startTop = Number.parseFloat(clone.style.top)
    clone.querySelector('.drag-sweat')?.remove()
    clone.classList.remove('piece-drag-ghost')
    clone.classList.add('piece-animation-clone')
    document.body.append(clone)
    target.style.visibility = 'hidden'
    isAnimating = true

    const animation = clone.animate([
        { transform: 'translate(0, 0)' },
        { transform: `translate(${targetRect.left - startLeft}px, ${targetRect.top - startTop}px)` },
    ], {
        duration,
        easing: returning ? 'cubic-bezier(0.22, 1.15, 0.36, 1)' : 'cubic-bezier(0.2, 0.75, 0.25, 1)',
        fill: 'forwards',
    })

    let finished = false
    const finish = () => {
        if (finished) return
        finished = true
        clone.remove()
        target.style.visibility = ''
        isAnimating = false
        onComplete?.()
    }
    animation.onfinish = finish
    animation.oncancel = finish
}

function makeMove(from, to, promotion, draggedPiece = null) {
    try {
        const move = chess.moves({ verbose: true }).find((candidate) => (
            candidate.from === from
            && candidate.to === to
            && (!candidate.promotion || candidate.promotion === promotion)
        ))
        const animationPlans = move && !draggedPiece ? prepareMoveAnimations(move) : []
        const shouldFlipAfterMove = autoRotateEnabled
        deferBoardOrientation = shouldFlipAfterMove
        chess.move({ from, to, ...(promotion ? { promotion } : {}) })
        selectedSquare = null
        legalTargets = []
        persistGame()
        render()
        deferBoardOrientation = false
        const onAnimationComplete = shouldFlipAfterMove ? syncBoardOrientation : undefined
        if (draggedPiece) playDroppedPieceAnimation(draggedPiece, to, { onComplete: onAnimationComplete })
        else playMoveAnimations(animationPlans, onAnimationComplete)
    } catch {
        deferBoardOrientation = false
        draggedPiece?.remove()
        selectedSquare = null
        legalTargets = []
        renderBoard()
    }
}

function showPromotion(from, to) {
    pendingPromotion = { from, to }
    const color = chess.turn()
    const options = ['q', 'r', 'b', 'n']
    document.querySelector('#promotion-options').innerHTML = options.map((piece) => `<button class="promotion-choice" type="button" data-piece="${piece}" aria-label="${piece}">${PIECES[color][piece]}</button>`).join('')
    promotionDialog.showModal()
}

boardElement.addEventListener('click', (event) => {
    if (suppressNextClick) {
        suppressNextClick = false
        return
    }
    const squareElement = event.target.closest('[data-square]')
    if (!squareElement || chess.isGameOver() || isAnimating || pendingHistory) return
    const square = squareElement.dataset.square
    focusedSquare = square
    const piece = chess.get(square)

    if (selectedSquare && legalTargets.includes(square)) {
        const moves = chess.moves({ square: selectedSquare, verbose: true })
        const move = moves.find((candidate) => candidate.to === square)
        if (move?.promotion) showPromotion(selectedSquare, square)
        else makeMove(selectedSquare, square)
    } else if (piece?.color === chess.turn()) {
        selectSquare(square)
    } else {
        selectedSquare = null
        legalTargets = []
        renderBoard()
    }
})

boardElement.addEventListener('keydown', (event) => {
    const squareElement = event.target.closest('[data-square]')
    if (!squareElement) return
    const deltas = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
    }
    const delta = deltas[event.key]
    if (!delta) return
    event.preventDefault()

    const [row, col] = [8 - Number(squareElement.dataset.square[1]), FILES.indexOf(squareElement.dataset.square[0])]
    const direction = boardElement.classList.contains('flipped') ? -1 : 1
    const nextRow = row + delta[0] * direction
    const nextCol = col + delta[1] * direction
    if (nextRow < 0 || nextRow > 7 || nextCol < 0 || nextCol > 7) return
    focusedSquare = squareName(nextRow, nextCol)
    boardElement.querySelectorAll('[data-square]').forEach((square) => {
        square.tabIndex = square.dataset.square === focusedSquare ? 0 : -1
    })
    boardElement.querySelector(`[data-square="${focusedSquare}"]`)?.focus({ preventScroll: true })
})

boardElement.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || isAnimating || chess.isGameOver() || pendingHistory) return

    const squareElement = event.target.closest('[data-square]')
    if (!squareElement) return

    const from = squareElement.dataset.square
    const piece = chess.get(from)
    const image = squareElement.querySelector('.piece')
    if (!piece || piece.color !== chess.turn() || !image) return

    activeDrag = {
        pointerId: event.pointerId,
        from,
        startX: event.clientX,
        startY: event.clientY,
        image: image.cloneNode(true),
        imageRect: image.getBoundingClientRect(),
        moved: false,
    }
})

document.addEventListener('pointermove', (event) => {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return

    if (!activeDrag.moved) {
        const distance = Math.hypot(event.clientX - activeDrag.startX, event.clientY - activeDrag.startY)
        if (distance < 5) return

        activeDrag.moved = true
        selectSquare(activeDrag.from)
        const source = boardElement.querySelector(`[data-square="${activeDrag.from}"] .piece`)
        if (source) source.style.visibility = 'hidden'

        const ghost = document.createElement('div')
        ghost.className = 'piece-drag-ghost'
        ghost.setAttribute('aria-hidden', 'true')
        ghost.style.width = `${activeDrag.imageRect.width}px`
        ghost.style.height = `${activeDrag.imageRect.height}px`

        const image = activeDrag.image
        image.removeAttribute('id')
        image.className = `drag-piece-image ${image.classList.contains('piece-white') ? 'piece-white' : 'piece-black'}`
        ghost.append(image)

        const sweat = document.createElement('span')
        sweat.className = 'drag-sweat'
        sweat.innerHTML = '<i></i><i></i><i></i>'
        ghost.append(sweat)

        document.body.append(ghost)
        activeDrag.ghost = ghost
    }

    if (activeDrag.ghost) {
        activeDrag.ghost.style.left = `${event.clientX - activeDrag.imageRect.width / 2}px`
        activeDrag.ghost.style.top = `${event.clientY - activeDrag.imageRect.height / 2}px`
    }
})

document.addEventListener('pointerup', (event) => {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return

    const drag = activeDrag
    activeDrag = null
    if (!drag.moved) return

    const targetSquare = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-square]')
    const to = targetSquare?.dataset.square
    const move = legalTargets.includes(to)
        ? chess.moves({ square: drag.from, verbose: true }).find((candidate) => candidate.to === to)
        : null

    suppressNextClick = true
    window.setTimeout(() => {
        suppressNextClick = false
    }, 500)

    if (move?.promotion) {
        drag.ghost?.remove()
        const source = boardElement.querySelector(`[data-square="${drag.from}"] .piece`)
        if (source) source.style.visibility = ''
        showPromotion(drag.from, to)
    } else if (move) {
        makeMove(drag.from, to, undefined, drag.ghost)
    } else {
        selectedSquare = null
        legalTargets = []
        renderBoard()
        if (drag.ghost) {
            playDroppedPieceAnimation(drag.ghost, drag.from, { duration: 260, returning: true })
        }
    }
})

document.addEventListener('pointercancel', (event) => {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return

    if (activeDrag.moved) {
        const drag = activeDrag
        selectedSquare = null
        legalTargets = []
        renderBoard()
        if (drag.ghost) {
            playDroppedPieceAnimation(drag.ghost, drag.from, { duration: 260, returning: true })
        }
    }
    activeDrag = null
})

document.querySelector('#promotion-options').addEventListener('click', (event) => {
    const choice = event.target.closest('[data-piece]')
    if (!choice || !pendingPromotion) return
    const { from, to } = pendingPromotion
    pendingPromotion = null
    promotionDialog.close()
    makeMove(from, to, choice.dataset.piece)
})

promotionDialog.addEventListener('close', () => {
    if (pendingPromotion) {
        pendingPromotion = null
        selectedSquare = null
        legalTargets = []
        renderBoard()
    }
})

document.querySelector('#undo-move').addEventListener('click', () => {
    if (isAnimating || pendingHistory) return
    const lastMove = chess.history({ verbose: true }).at(-1)
    const animationPlans = lastMove ? prepareUndoAnimations(lastMove) : []
    const shouldFlipAfterUndo = autoRotateEnabled
    deferBoardOrientation = shouldFlipAfterUndo
    chess.undo()
    selectedSquare = null
    legalTargets = []
    persistGame()
    render()
    deferBoardOrientation = false
    playMoveAnimations(animationPlans, shouldFlipAfterUndo ? syncBoardOrientation : undefined)
})

function startNewGame() {
    if (isAnimating || pendingHistory) return
    if (gameOverDialog.open) gameOverDialog.close()
    chess.reset()
    selectedSquare = null
    legalTargets = []
    persistGame()
    render()
}

document.querySelector('#new-game').addEventListener('click', startNewGame)
document.querySelector('#victory-new-game').addEventListener('click', startNewGame)
document.querySelector('#victory-review').addEventListener('click', () => gameOverDialog.close())
gameOverDialog.addEventListener('cancel', (event) => event.preventDefault())

moveList.addEventListener('click', (event) => {
    const moveRow = event.target.closest('[data-move-index]')
    if (!moveRow || isAnimating || historyPreviewAnimating) return

    const selectedIndex = Number(moveRow.dataset.moveIndex)
    if (!pendingHistory) {
        const moves = chess.history({ verbose: true }).map((move) => ({ ...move }))
        if (selectedIndex < 0 || selectedIndex >= moves.length) return
        pendingHistory = {
            moves,
            selectedIndex,
        }
    } else {
        if (selectedIndex < 0 || selectedIndex >= pendingHistory.moves.length) return
        pendingHistory.selectedIndex = selectedIndex
    }

    pendingHistory.cancelAfterPreview = false
    historyPreviewAnimating = true
    render()
    animateHistoryPreview()
})

document.querySelector('#history-cancel').addEventListener('click', () => {
    if (!pendingHistory || historyPreviewAnimating) return
    pendingHistory.cancelAfterPreview = true
    pendingHistory.selectedIndex = pendingHistory.moves.length - 1
    historyPreviewAnimating = true
    render()
    animateHistoryPreview()
})

document.querySelector('#history-confirm').addEventListener('click', () => {
    if (!pendingHistory || historyPreviewAnimating) return
    const movesToKeep = pendingHistory.moves.slice(0, pendingHistory.selectedIndex + 1)
    pendingHistory = null
    replayMoves(movesToKeep)
    persistGame()
    render()
})

orientationSelect.addEventListener('change', () => {
    if (isAnimating || activeDrag || historyPreviewAnimating) {
        orientationSelect.value = autoRotateEnabled ? 'automatic' : 'fixed'
        return
    }
    autoRotateEnabled = orientationSelect.value === 'automatic'
    try {
        localStorage.setItem(ROTATION_STORAGE_KEY, String(autoRotateEnabled))
    } catch {
        // Keep the preference for the current page if storage is unavailable.
    }
    render()
})

document.querySelector('#rotation-animation-toggle').addEventListener('click', () => {
    if (isAnimating || activeDrag || historyPreviewAnimating) return
    rotationAnimationEnabled = !rotationAnimationEnabled
    try {
        localStorage.setItem(ROTATION_ANIMATION_STORAGE_KEY, String(rotationAnimationEnabled))
    } catch {
        // Keep the preference for the current page if storage is unavailable.
    }
    render()
})

document.querySelector('#settings-open').addEventListener('click', () => settingsDialog.showModal())
document.querySelector('#settings-close').addEventListener('click', () => settingsDialog.close())
settingsDialog.addEventListener('click', (event) => {
    if (event.target === settingsDialog) settingsDialog.close()
})

themeSelect.addEventListener('change', () => {
    themePreference = themeSelect.value
    try {
        localStorage.setItem(THEME_STORAGE_KEY, themePreference)
    } catch {
        // Keep the theme selection for the current page if storage is unavailable.
    }
    applyTheme()
})

pieceSetSelect.addEventListener('change', () => {
    if (isAnimating || activeDrag || historyPreviewAnimating) {
        pieceSetSelect.value = pieceSet
        return
    }
    pieceSet = pieceSetSelect.value
    try {
        localStorage.setItem(PIECE_SET_STORAGE_KEY, pieceSet)
    } catch {
        // Keep the piece set selection for the current page if storage is unavailable.
    }
    renderBoard()
})

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (themePreference === 'system') applyTheme()
})

applyTheme()
restoreGame()
render()
