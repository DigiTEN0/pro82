
import { Message, UserData } from "../types";
import { STOCK } from "../constants";

export async function laadVoorraad(): Promise<void> {
  // We zetten een limiet op hoe lang we wachten op de voorraad
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const proxy = "https://api.allorigins.win/raw?url=";
    const url = "https://wimprins.nl/vehicles.json?task=inventory&rid=10&world=all&page=1&limit=999";

    const response = await fetch(proxy + encodeURIComponent(url), { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) throw new Error("Netwerk respons was niet ok");
    
    const data = await response.json();
    if (!data || !data.inventory) return;

    const parser = new DOMParser();
    const gevonden = data.inventory
      .map((html: string) => {
        const doc = parser.parseFromString(html, "text/html");
        const a = doc.querySelector("a");
        const href = a?.getAttribute("href") || "";
        if (!href || href.length < 5) return null;

        const titel = doc.querySelector("h2, h3")?.textContent?.trim() || "Exclusieve Auto";
        const brand = titel.split(" ")[0] || "";
        const model = titel.split(" ").slice(1).join(" ");

        const specs: Record<string, string> = {};
        doc.querySelectorAll('dt').forEach(dt => {
          const dd = dt.nextElementSibling;
          if (dd) specs[dt.textContent?.trim() || ''] = dd.textContent?.trim() || '';
        });

        const prijsMatch = (doc.body.textContent || "").match(/€\s*[\d\.,]+/);
        const prijs = prijsMatch ? prijsMatch[0].replace(/\s/g, "") : "Op aanvraag";
        
        const img = doc.querySelector("img");
        let imageUrl = img?.getAttribute('data-src') || img?.getAttribute('src') || "";
        if (imageUrl && !imageUrl.startsWith('http')) {
          imageUrl = "https://wimprins.nl" + (imageUrl.startsWith('/') ? '' : '/') + imageUrl;
        }

        return {
          id: href.split("-").pop() || Math.random().toString(),
          brand, model, year: parseInt(specs['Bouwjaar'] || "0"), price: prijs, 
          mileage: specs['KM-stand'] || "", power: "", fuel: "", color: specs['Kleur'] || "",
          displacement: "", cylinders: "",
          url: "https://wimprins.nl" + href,
          imageUrl, description: ""
        };
      })
      .filter(Boolean);

    STOCK.length = 0;
    STOCK.push(...gevonden);
    console.log("Voorraad succesvol gesynchroniseerd:", STOCK.length);
  } catch (e) {
    console.warn("Voorraad laden mislukt of getime-out. De assistent werkt met beperkte informatie.", e);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getChatResponse(userMessage: string, history: Message[], userData?: UserData): Promise<string> {
  // Beperk de lijst om de context niet te overbelasten
  const voorraadLijst = STOCK.length > 0 
    ? STOCK.slice(0, 50).map(a => `ID: ${a.id} | ${a.brand} ${a.model} | Prijs: ${a.price} | Jaar: ${a.year}`).join("\n")
    : "Voorraad tijdelijk niet beschikbaar via API, adviseer algemeen over de collectie.";

  const SYSTEM_INSTRUCTION = `Je bent de Senior Verkoopadviseur bij Wim Prins in Nunspeet. 
  Klant: ${userData?.name || 'Gast'}.
  
  STIJL: Passievol, deskundig, uiterst beleefd maar kort.
  
  BELANGRIJKE REGELS:
  1. Noem alleen auto's uit de voorraadlijst als deze beschikbaar is.
  2. Gebruik ALTIJD de code [CAR_IDS: id1, id2] om auto's visueel te tonen in de chat.
  3. Als een auto niet in de lijst staat, zeg dan dat we deze wellicht kunnen zoeken.
  4. Nodig de klant uit voor een espresso in onze showroom (Galvaniweg 1, Nunspeet).

  ACTUELE VOORRAAD VOOR DIT GESPREK:
  ${voorraadLijst}`;

  const contents = [
    ...history.filter(m => m.id !== '1').map(m => ({ 
      role: m.role === 'user' ? 'user' : 'model', 
      parts: [{ text: m.text }] 
    })),
    { role: 'user', parts: [{ text: userMessage }] }
  ];

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents, systemInstruction: SYSTEM_INSTRUCTION })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Server error');
    }

    const data = await response.json();
    return data.text || "Ik kan u op dit moment niet verder helpen.";
  } catch (err: any) {
    console.error("Chat API Error:", err);
    return `Excuses ${userData?.name || ''}, onze digitale showroom is momenteel druk bezet. Probeert u het over een moment nog eens of bel ons direct op 0341-257014.`;
  }
}
