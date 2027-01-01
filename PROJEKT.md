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
- Versionen står längst ner på sidan (v2.4 när den här filen skrevs). Den är en
  länk till sidan Om Abroad med ändringsloggen.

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
- `onedrive.js`: fristående OneDrive-modul (Microsoft-inloggning med PKCE,
  Graph, mappar, delning, `familjeappar.json`). Gjord för att kunna kopieras
  till andra familjeappar.
- `icons/`: tillfällig ikon, en vit jordglob på turkos. Byt inte ikonen utan
  att jag uttryckligen ber om det.

## Funktioner (v1.0–v1.1)

- **Gäller alla resor:** nödkort, försäkring, nummer hem, tips.
- **Ett kort per land.** Thailand finns från början. Fler kan läggas till från
  en lista (Frankrike, England, Nederländerna, Tyskland, Estland, Lettland,
  Litauen, USA, Sydkorea, Singapore) eller som eget land. Varje land har
  larmnummer (förifyllda), svenska ambassaden, den här resan (hotell, adress,
  telefon, datum) och tips.
- **Tre nivåer per uppgift:** 🔒 Privat, 👨‍👧 Delad, 🆘 Hjälpare
  (visas i hjälparläget). Se v2.0 nedan för var de sparas.
- **Hjälparläget:** stor text, engelska + landets språk, ring-knappar.
- **Säkerhetskopia:** export/import av en JSON-fil i inställningarna (utan Claude-nyckeln).
- All data sparas i `localStorage` (nyckel `abroad.data.v1`, fältet `schema` = 3
  sedan v2.0; äldre data migreras automatiskt) och, när man är inloggad, i OneDrive.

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

### Nytt i v2.0
- **OneDrive.** Samma app-registrering som Ledger. Dess Client ID
  (`1b6e7eb9-…`) är inskrivet i koden (`CLIENT_IDS`); det är en publik
  identifierare, ingen hemlighet. Ledgers setup-länk (`#setup=<id>`) fungerar
  också. Behörighet `Files.ReadWrite.All offline_access User.Read` (`.All`
  behövs för att skriva i en mapp någon annan delar). Inloggningen förnyas tyst
  (`prompt=none`) högst var tionde minut, som i Ledger.
- **Två mappar:**
  - `Abroad` (familjemappen, i `FamilyApps/` sedan v2.1) på OneDrive hos den som satte upp Abroad (jag),
    delad med familjen (skrivrätt): `abroad.json` med länder, deras uppgifter,
    Nummer hem, tips och delade dokument (`Dokument/<land>/`).
  - `Abroad Personal` på varje persons eget OneDrive: `abroad-personal.json`
    med nödkort, försäkring, hälsa, allt 🔒 Privat och privata dokument. Kan
    delas (bara läsa) med någon i familjen; då syns personen under "Familjen"
    hos mottagaren, med eget hjälparläge.
  - Den som blir inbjuden loggar in och klistrar in inbjudningslänken (v2.1);
    den personliga mappen skapas av appen själv.
- **Synk:** varje post har `u` (senast ändrad). Nyast vinner, raderingar
  sparas som stämplar i `deleted` (180 dagar), ETag/if-match skyddar mot att
  två enheter skriver samtidigt. Standardposter som ingen rört (`u` 0) slås
  ihop med likadana från andra enheter.
- **`familjeappar.json`** i app-registreringens egen mapp (`Appar/…` i
  OneDrive) är gemensam för alla familjeappar med samma registrering:
  `claude.apiKey` och `family` (inbjudna e-postadresser). Gjord en gång i en
  app finns den i nästa efter inloggning. Familjemappens ägare kan också välja
  att dela Claude-nyckeln med familjen (sparas då i `abroad.json`).
- **PIN-koden är borttagen.** v1-data som var krypterad låses upp en sista gång.
- **Resedokument** per land (och Dokument under Gäller alla resor), bild eller
  PDF, privat eller delat. **Claude läser bokningar** och föreslår hotell,
  adress, telefon, datum, flyg och anteckningar; man bockar i vad som sparas.
- **Om Abroad** (`#about`) med ändringsloggen (`VERSIONS` i `index.html`) och en
  banner "Abroad har uppdaterats" en gång per ny version.

### Nytt i v2.1
- Microsoft har avvecklat `GET /me/drive/sharedWithMe` (slutade ge data i
  november 2026). Abroad använder det inte längre. Delade mappar öppnas med id
  från en **inbjudningslänk eller QR-kod**, samma format som Ledger v3.26:
  `#setup=<Client ID>&folder=<driveId>|<itemId>` för familjemappen och
  `&person=<driveId>|<itemId>` för någons personliga mapp. Länken är ingen
  inloggning; mappen öppnas bara för inbjudna konton. Visas under ⚙︎ →
  Familjen och delning och följer med i OneDrives inbjudningsmejl. Den som
  bjuds in klistrar in länken eller skannar koden i Abroad (en länk som öppnas
  i Safari når inte hemskärmsappen). QR-ritaren (`qr.js`) kommer från Ledger,
  QR-läsaren är jsQR 1.4.0 i `vendor/` (Apache-2.0).
- En delad familjemapp glöms aldrig vid fel (403/404); egna mappar letas upp
  igen med namn. En enhet som använt en delad mapp (`hadShared`) eller har en
  väntande länk erbjuds inte att skapa en ny familjemapp, och att skapa kräver
  två tryck.
- Mapparna ligger i `FamilyApps/Abroad` och `FamilyApps/Abroad Personal`, som i
  Ledger. Äldre mappar direkt i OneDrive hittas fortfarande och kan flyttas
  från inställningarna (samma id, så synk, delning och länkar fortsätter).

### Nytt i v2.2: nödblad
- På landets sida: **Spara nödblad i OneDrive**. `sheet.js` ritar A4-sidor på en
  canvas med enhetens egna typsnitt (så thai och alla andra skrifter blir rätt)
  och lägger dem som JPEG-bilder i en PDF. Ingen extern tjänst.
- Innehåll: först på svenska (nödkort, hälsa, försäkring inklusive privata
  rader, nummer hem, landets avsnitt, lista över dokument), sedan hjälparsidan
  på engelska och landets språk (samma innehåll som 🆘-läget, via `helperModel`).
- Sparas i den personliga mappen: `Nödblad/Nödblad <Land>.pdf`, och skrivs över
  vid ny sparning (conflictBehavior=replace).
- `abroad.sheets.v1` på enheten minns när bladet sparades och en signatur av
  innehållet. Banner om resan börjar inom 21 dagar och bladet saknas eller är inaktuellt.

### Nytt i v2.3: "Inte min dator"
- Enligt "Nödåtkomst utan telefon" i projekt-navs konventioner. Väljs i
  inloggningsbannern eller i inställningarna. Flaggan `abroad.borrowed` ligger i
  sessionStorage (försvinner när fliken stängs).
- Allt som annars ligger i localStorage går via `store`, som i det här läget är
  ett minnesobjekt (`memStore`). OneDrive-kopplingen (Client ID, konto, mappars
  id) ligger i sessionStorage, refresh-token bara i minnet (`keepToken: false`
  i onedrive.js). Efter omladdning loggar appen in tyst (`prompt=none`) så länge
  Microsoft minns personen; misslyckas det krävs vanlig inloggning.
- Ingen service worker och ingen cache. Synk sker efter 0,3 s i stället för 1,5 s.
- Inloggningen ber Microsoft visa kontoväljaren (`prompt=select_account`).
- "Logga ut och rensa" (och automatiskt efter 30 minuter utan aktivitet):
  synkar det som väntar, rensar minnet, Abroads nycklar i session- och
  localStorage, cachen och service workern, och skickar till Microsofts
  utloggning, som kommer tillbaka till en sida som säger att man är utloggad.
- Byter man från vanligt läge på en enhet tas Abroads localStorage bort först
  (efter en lyckad synk). Väljs läget på en dator där Abroad har egna uppgifter
  utan att vara inloggad rörs de inte.
- Säkerhetskopia (export/import) visas inte i läget.

### v2.4
- `sw.js` tar vid aktivering bara bort cacher som börjar med `abroad-` (CACHE_PREFIX).
  Alla familjeappar delar adressen karmadonkey.github.io och därmed Cache Storage,
  så den gamla regeln (allt utom den egna) raderade de andra apparnas offlinekopior.
  Läget "Inte min dator" rensar redan bara `abroad-`-cacher.

## Planerat

- **Ärendemodulen (nästa större version)** ("sekreterare" vid sjukhus/försäkringsärenden), byggs
  efter v2 eftersom den kräver delning. Ärende per händelse, privat eller delat
  med familjen; logg med vem som gjort vad; att-göra åt båda håll (vi ska skicka
  / vi väntar på) med deadline och uppföljning; tider i både svensk och lokal
  tid; förhandsgodkännanden (CT/MR, operation, inläggning, hemtransport) med
  referensnummer; ekonomi (utlägg, ersättning, självrisk, kvar att få);
  dokument i en OneDrive-mapp per ärende; påminnelser via "Lägg till i
  Kalender". Senare: Claude som skriver mejl och plockar ut att-göra-punkter.
- **Senare: AI-assistent i Familjeappar** som förstår alla apparna (data via
  OneDrive och Supabase, eftersom hemskärmsappar på iPhone inte delar lagring).
- **Senare: pass- och kortkopior** i den personliga mappen.

## Viktiga regler

- **Fråga alltid innan du börjar bygga.** Förklara först, bygg när jag säger till.
- Repot är publikt: inga nycklar eller hemligheter i koden.
- **Om jag tar bort hemskärmsikonen kan appens lokala data försvinna.** Varna
  mig och se till att jag har exporterat en säkerhetskopia innan du föreslår
  något sådant.
- Höj versionsnumret längst ner på sidan (`APP_VERSION` i `index.html`) och
  `CACHE_NAME` i `sw.js` vid varje ändring, och skriv vad som är nytt överst i
  `VERSIONS` (visas på sidan Om Abroad).
- Länken "← Familjeappar" leder tillbaka till startsidan.

## Relaterade projekt

- Familjeappar `KarmaDonkey/Familjeappar`: startsidan. Abroad behöver ett
  tredje kort där.
- Ledger `KarmaDonkey/Ledger`: OneDrive-synk; Abroad använder samma app-registrering.
- Shoppinglistan `KarmaDonkey/Shoppinglist`: Supabase-synk.
