# Abroad – projektbeskrivning

Klistra in den här filen som första meddelande när du startar en ny chatt om
Abroad, så kan den fortsätta där förra slutade.

## Vad det är

Abroad är den tredje appen i Familjeappar (efter Ledger och Shoppinglistan).
En PWA för iPhone med information som är viktig när man är utomlands, både för
mig själv och för att kunna visa upp för någon som hjälper mig. Familjen är jag
och min dotter.

## Var den finns

- Repo: `KarmaDonkey/Abroad` (publikt).
- Live: https://karmadonkey.github.io/Abroad/ via GitHub Pages.
- Versionen står längst ner på sidan (v1.0 när den här filen skrevs).

## Filer

- `index.html`: allt i en fil, vanilla HTML, CSS och JS. Samma stil som
  Familjeappar (Source Serif 4, IBM Plex Sans, ljust och mörkt tema).
  Accentfärg havsblå/turkos.
- `manifest.json` (scope `./`), `sw.js` (nätet först, cache offline).
- `icons/`: tillfällig ikon, en vit jordglob på turkos. Byt inte ikonen utan
  att jag uttryckligen ber om det.

## Funktioner i v1

- **Gäller alla resor:** nödkort, försäkring, nummer hem, tips.
- **Ett kort per land.** Thailand finns från början. Fler kan läggas till från
  en lista (Frankrike, England, Nederländerna, Tyskland, Estland, Lettland,
  Litauen, USA, Sydkorea, Singapore) eller som eget land. Varje land har
  larmnummer (förifyllda), svenska ambassaden, den här resan (hotell, adress,
  telefon, datum) och tips.
- **Tre nivåer per uppgift:** 🔒 Privat (krypterad med PIN-kod, AES-GCM,
  nyckeln bara i minnet, låses när appen lämnas), 👨‍👧 Delad, 🆘 Hjälpare
  (delad + visas i hjälparläget).
- **Hjälparläget:** stor text, engelska + landets språk, ring-knappar.
- **Säkerhetskopia:** export/import av en JSON-fil i inställningarna.
- All data sparas i `localStorage` (nyckel `abroad.data.v1`).

## Planerat

- **v2: delning mellan mig och min dotter** via en delad OneDrive-mapp, på
  samma sätt som Ledger (Microsoft-inloggning med PKCE, Client ID skrivs in i
  appen, aldrig i koden). Bara Delad och Hjälpare synkas, aldrig Privat.
  Supabase (som Shoppinglistan) passar inte för känsliga uppgifter.

## Viktiga regler

- **Fråga alltid innan du börjar bygga.** Förklara först, bygg när jag säger till.
- Repot är publikt: inga nycklar eller hemligheter i koden.
- **Om jag tar bort hemskärmsikonen kan appens lokala data försvinna.** Varna
  mig och se till att jag har exporterat en säkerhetskopia innan du föreslår
  något sådant.
- Höj versionsnumret längst ner på sidan (`APP_VERSION` i `index.html`) och
  `CACHE_NAME` i `sw.js` vid varje ändring.
- Länken "← Familjeappar" leder tillbaka till startsidan.

## Relaterade projekt

- Familjeappar `KarmaDonkey/Familjeappar`: startsidan. Abroad behöver ett
  tredje kort där.
- Ledger `KarmaDonkey/Ledger`: OneDrive-synk, mönster för v2.
- Shoppinglistan `KarmaDonkey/Shoppinglist`: Supabase-synk.
