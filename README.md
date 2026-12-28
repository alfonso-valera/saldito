# Saldito

Recibos, gastos e ingresos, claros. PWA sin servidor: los datos viven solo en el navegador (IndexedDB).

App publicada: https://alfonso-valera.github.io/saldito/ (cada push a `main` la actualiza).

- `npm start` compila y abre la app en http://localhost:4173
- `npm run dev` para desarrollar (otro puerto: sus datos son independientes)
- `npm test` para las pruebas

`src/lib` contiene la lógica (importar, categorizar, detectar recibos) y `src/ui` las pantallas.
Los importes se guardan en céntimos enteros y las fechas como texto AAAA-MM-DD.
