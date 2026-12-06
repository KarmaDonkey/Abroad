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
- Versionen står längst ner på sidan (v1.1 när den här filen skrevs).

## Filer

- `index.html`: allt i en fil, vanilla HTML, CSS och JS. Samma stil som
  Familjeappar (Source Serif 4, IBM Plex Sans, ljust och mörkt tema).
  Accentfärg havsblå/turkos.
- `manifest.json` (scope `./`), `sw.js` (nätet först, cache offline).
- `ai.js`: fristående AI-modul (Claude via Anthropics officiella SDK). Gjord för
  att kunna kopieras till andra familjeappar. Ingen nyckel i koden: användaren
  skriver in sin egen nyckel i appen.
- `vendor/anthropic-sdk-1.17.0.mjs`: SDK:n buntad till en fil (esbuild), så att
  appen inte hämtar kod från en CDN. Licens i `vendor/anthropic-sdk-LICENSE.txt`.
- `icons/`: tillfällig ikon, en vit jordglob på turkos. Byt inte ikonen utan
  att jag uttryckligen ber om det.

## Funktioner (v1.0–v1.1)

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
- **Säkerhetskopia:** export/import av en JSON-fil i inställningarna (utan Claude-nyckeln).
- All data sparas i `localStorage` (nyckel `abroad.data.v1`, fältet `schema` = 2
  sedan v1.1; v1.0-data migreras automatiskt).

### Nytt i v1.1
- Namn och födelsedatum är obligatoriska. Datumväljare för födelsedatum och för
  resans datum (från–till). Datum visas med månaden i bokstäver.
- Telefonnummer har landskod (meny + nummer, inledande nolla tas bort). Korta
  lokala larmnummer markeras som "Lokalt kortnummer". ⚠️ om landskod saknas.
- Blodgrupp väljs från en lista.
- **Hälsa:** allergier (ämne, reaktion, allvarlighetsgrad), mediciner (substans,
  handelsnamn, dos, används mot) och diagnoser (term som i journalen + ICD-10).
  Appen varnar för saknade uppgifter.
- **Översättning med Claude** av allt märkt 🆘 Hjälpare till engelska + språken
  för tillagda länder. Med egen API-nyckel (krypterad med PIN) eller utan nyckel
  via kopiera/klistra i Claude-appen. Granskas innan det sparas. Ändras svenskan
  blir översättningen "inaktuell". Modell: Claude Opus 5.5, structured outputs,
  server-side refusal fallback.
- Hjälparläget visar det medicinska på engelska + landets språk, med svenskan
  under och en varning (på båda språken) om att det är AI-översatt och inte
  verifierat av vårdpersonal.

## Planerat

- **v2.1: ärendemodulen** ("sekreterare" vid sjukhus/försäkringsärenden), byggs
  efter v2 eftersom den kräver delning. Ärende per händelse, privat eller delat
  med familjen; logg med vem som gjort vad; att-göra åt båda håll (vi ska skicka
  / vi väntar på) med deadline och uppföljning; tider i både svensk och lokal
  tid; förhandsgodkännanden (CT/MR, operation, inläggning, hemtransport) med
  referensnummer; ekonomi (utlägg, ersättning, självrisk, kvar att få);
  dokument i en OneDrive-mapp per ärende; påminnelser via "Lägg till i
  Kalender". Senare: Claude som skriver mejl och plockar ut att-göra-punkter.
- **Senare: AI-assistent i Familjeappar** som förstår alla apparna (data via
  OneDrive och Supabase, eftersom hemskärmsappar på iPhone inte delar lagring).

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
