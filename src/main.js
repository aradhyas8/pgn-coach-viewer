import './styles.css'
import { START_FEN, createBoard } from './board.js'

// Task 3 temporary mount; Task 4 replaces this file with the full app wiring.
createBoard(document.getElementById('board'), START_FEN)
