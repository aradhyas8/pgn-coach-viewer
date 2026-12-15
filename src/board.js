import { Chessboard, BORDER_TYPE, COLOR } from 'cm-chessboard'
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js'
import 'cm-chessboard/assets/chessboard.css'
import 'cm-chessboard/assets/extensions/markers/markers.css'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const LAST_MOVE = { class: 'marker-last-move', slice: 'markerSquare' }

export function createBoard(element, startFen = START_FEN) {
  const board = new Chessboard(element, {
    position: startFen,
    assetsUrl: './cm-chessboard/',
    style: {
      cssClass: 'default',
      borderType: BORDER_TYPE.none,
      pieces: { file: 'pieces/standard.svg' },
      animationDuration: 0,
    },
    extensions: [{ class: Markers, props: { autoMarkers: null } }],
  })

  return {
    show(fen, lastMove) {
      board.setPosition(fen)
      board.removeMarkers(LAST_MOVE)
      if (lastMove?.from && lastMove?.to) {
        board.addMarker(LAST_MOVE, lastMove.from)
        board.addMarker(LAST_MOVE, lastMove.to)
      }
    },
    flip() {
      board.setOrientation(board.getOrientation() === COLOR.white ? COLOR.black : COLOR.white)
    },
  }
}
