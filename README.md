# Scacco Pazzo

Una partita di scacchi per due persone sullo stesso dispositivo. Non servono account: la partita viene salvata nel browser.

## Avvio

Puoi avviare la cartella del progetto con un server statico come Live Server in VS Code.

In alternativa, con [Node.js](https://nodejs.org/) installato, esegui `npm.cmd install` e poi `npm.cmd run dev`. Apri l'indirizzo locale mostrato da Vite, di solito `http://localhost:5173`.

Apri il sito tramite l'indirizzo del server scelto. Non aprire `index.html` direttamente con doppio clic.

Per generare la versione statica usa `npm.cmd run build`; i file pronti vengono creati nella cartella `dist`.

## Comandi

- Clicca un pezzo e poi la casella di destinazione, oppure trascina il pezzo. Le mosse legali sono evidenziate.
- Puoi usare i tasti freccia per spostarti tra le caselle e **Invio** per selezionarle.
- **Annulla mossa** torna indietro di una mossa; **Nuova partita** ricomincia dalla posizione iniziale.
- Lo storico si trova a destra della scacchiera, con l'ultima mossa in cima. Seleziona una mossa per rivedere la partita da quel punto; conferma per ripartire da lì.
- Lo scacco e la patta vengono segnalati accanto alla scacchiera. In caso di scacco matto appare una schermata con il vincitore e le opzioni per rivedere la partita o iniziarne una nuova.
- Da **Impostazioni** puoi cambiare tema, set dei pezzi, orientamento della scacchiera e animazione di rotazione.
- L'interfaccia si adatta anche agli schermi piccoli, dove lo storico viene disposto sotto la scacchiera.
- La partita e le preferenze vengono salvate in `localStorage` sul dispositivo corrente.

La scacchiera usa [chess.js](https://www.npmjs.com/package/chess.js) per le regole e Vite come server di sviluppo e build.
