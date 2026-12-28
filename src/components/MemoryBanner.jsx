import { useState } from "react";
import { getMemorySummary } from "../lib/triageMemory";

const copy = {
  en:['Still looking? We can try different options.','Find more →'],
  es:['¿Sigue buscando? Podemos probar otras opciones.','Buscar más →'],
  ht:['Ou toujou ap chèche? Nou ka eseye lòt opsyon.','Chèche plis →'],
};

export function MemoryBanner({ onSuggestNext, language = 'en' }) {
  const L = copy[language] || copy.en;
  const [dismissed, setDismissed] = useState(false);
  const summary = getMemorySummary();
  const show = !dismissed && summary && summary.attemptCount >= 2 && summary.contacted.length === 0;

  if (!show) return null;

  return (
    <div className="memory-banner">
      <span>{L[0]}</span>
      <button onClick={() => { setDismissed(true); onSuggestNext(); }}>
        {L[1]}
      </button>
    </div>
  );
}
