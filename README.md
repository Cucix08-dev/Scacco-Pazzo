# Casa Scacchi

Una partita di scacchi per due persone sullo stesso computer. Non servono account o server: la partita viene salvata nel browser.

## Avvio

Puoi avviare la cartella del progetto con un server statico come Live Server in VS Code.

In alternativa, con [Node.js](https://nodejs.org/) installato, esegui `npm.cmd install` e poi `npm.cmd run dev`. Apri l'indirizzo locale mostrato da Vite, di solito `http://localhost:5173`.

Apri il sito tramite l'indirizzo del server scelto. Non aprire `index.html` direttamente con doppio clic.

Per generare la versione statica usa `npm.cmd run build`; i file pronti vengono creati nella cartella `dist`.

## Comandi

- Clicca un pezzo e poi la casella di destinazione per muoverlo. Le mosse legali sono evidenziate.
- **Annulla mossa** toglie l'ultima mossa giocata.
- **Nuova partita** ricomincia dalla posizione iniziale.
- La partita e la cronologia vengono salvate in `localStorage` sul dispositivo corrente.

La scacchiera usa [chess.js](https://www.npmjs.com/package/chess.js) per le regole e Vite come server di sviluppo.
