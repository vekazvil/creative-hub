# V3 feedback — plan razvoja

Izvor: Anin dokument „V3: home cards, faster fill on every form, Merch form, and the Slack
notification“ (6 sekcija) i Vekazove bilješke od 2. 12. 2026.
Stanje koda: radno stablo 7. 12. 2026., **necommitano** (sekcije 1 i 6 su napisane i provjerene
lokalno). Slanje klijentu 8. 12., rok 11. 12.

Plan je pisan za onoga ko implementira. Svaka faza se može isporučiti sama.

## 0. Stanje (7. 12. 2026., veče) — sve sekcije napisane i pregledane, necommitano

Provjere prolaze: typecheck, lint, prettier, produkcijski build, testovi (core 171,
connectors 21, jobs 6, web 8, db 9). Asistent na formi je isproban s pravim AI modelom (Merch,
španski). Nije viđeno u pregledniku; Slack poruka i emailovi nisu isprobani na pravim servisima.
Nova migracija: `0021_settings` (lokalno primijenjena; produkcija treba 0017–0021).

- **Sekcija 5, Slack poruka:** `slackKickoffMessage` (core) u Block Kitu: „We have something new
  from Pedro!“, GIF (`SLACK_KICKOFF_GIFS`, prazno = bez GIF-a), linija projekta kao na Mondayu,
  tip, brend, prioritet, datumi, cilj i ključna poruka (najviše 2 reda), linkovi (Monday, Drive,
  Google Doc briefa, Creative Hub), ko traži i osoba u kontekstu, spominjanja
  (`SLACK_KICKOFF_MENTIONS`) i završna rečenica (6 varijanti, ista za isti zahtjev). Tekst koji
  su ljudi upisali se escapuje (`&`, `<`, `>`). PDF briefa ide u kanal odmah ispod poruke (ne u
  nit), dozvola `files:write` je u tokenu. Link „draft“ nije dodan (pitanje 5).
- **Sekcija 4, Merch:** polja Aninim redom; uslovna polja (`showWhen`) i opcije koje prate drugo
  polje: broj boja samo za screen i pad print, pitanja o veličini po artiklu (veličine i kroj,
  zapremina, dimenzije), „Material and quality“ obavezno za sve, Co-brand tek kad je „Partner
  brand on the item: Yes“. Skrivena polja nisu obavezna i ne idu u brief. Dodato „Quantity“
  (nije u Aninoj listi). **Listu uređuje tim sam** na stranici „Merch items“ (`/merch`): grupe,
  artikli, metode štampe i pitanje o veličini; čuva se u tabeli `settings`. Lista putuje sa
  zahtjevom (`RequestFormData.merch`), pa poslani zahtjevi zadržavaju listu s kojom su poslani.
- **Sekcija 3, osoba u kontekstu:** polje „Person involved“. Ako osobe nema na listi, upisuje se
  ime i email (`Ime <email>`), i chat to prihvata. Tri emaila (poslano; draft spreman = „For
  Feedback“ / „Requester Review“; odobreno = „Done“), svaki jednom, zapisani u `events`;
  statusni emailovi samo za zahtjeve poslane od sada. Email approverima za hitan zahtjev
  (`URGENT_APPROVERS`). **Pravi email:** `ResendEmailSender` se uključuje kad su postavljeni
  `RESEND_API_KEY` i `EMAIL_FROM`; bez njih emailovi idu u log servera (to važi i za kodove za
  prijavu gostiju i potvrdu registracije).
- **Sekcija 2, asistent na formi:** panel na vrhu svake forme (i na javnom linku), tekst i
  mikrofon, kartice za tap. Popunjava polja uživo s oznakom „From the chat“ ili „AI suggestion“.
  Odgovor koji je osoba sama upisala mijenja se samo kad ona to kaže u chatu; AI prijedlog ga
  nikad ne zamjenjuje, a polje u kojem se kuca se ne dira. Odgovori na polja koja se pojave tek
  nakon drugog odgovora (broj boja, zapremina) hvataju se u istoj poruci. Razgovor je chat
  zahtjeva: forma otvorena iz chata nastavlja isti. Logika je u
  `apps/web/src/lib/intake-turn.ts` i dijeli je stranica Chat. Forma koju je napravio AI
  (custom tip) nema asistenta.

## 0b. Vekazove stavke (7. 12. 2026., noć) — napisano, necommitano

Provjere prolaze (core 178 testova, build). Migracije 0022–0025, lokalno primijenjene.

- **Role (0022):** `users.role` (`admin` | `employee`), `apps/web/src/lib/roles.ts`. Admin
  upravlja stranicama People (s novim odjeljkom „Accounts and roles“), Merch items i Feedback;
  Employee ih ne vidi. `ADMIN_EMAILS` uvijek su admini. Dok niko nije admin, svi se računaju kao
  admin (da se instalacija ne zaključa); zadnjem adminu se rola ne može oduzeti.
- **Feedback kao na katalogu (0023):** lebdeće dugme na svakoj prijavljenoj stranici, prozor s
  imenom, emailom, porukom, prilozima (do 5, slike i video do 50 MB) i „Capture a section“
  (screenshot s izrezivanjem). Prilozi idu u Drive folder „Creative Hub feedback“ (ili
  `FEEDBACK_DRIVE_FOLDER_ID`): do 4 MB kroz naš server, veće direktno iz preglednika na Drive.
  Lista za admina na `/feedback` (New → In progress → Done), email na `FEEDBACK_TO`.
  Gasi se s `FEEDBACK_ENABLED=false`. Razlika od kataloga: prilozi se ne brišu s Drivea kad ih
  osoba ukloni prije slanja, a video se u listi otvara na Driveu.
- **Slack agent (0024):** `syncSlackDigests` jednom dnevno čita kanale projekata (i odgovore u
  nitima), i za svaki projekat vodi sažetak razgovora i listu otvorenih stvari (`slack_digests`).
  Ruta `/api/jobs/slack-digest` (CRON_SECRET), raspored u `apps/web/vercel.json` (11:00 UTC).
  Sažetak je kontekst za chat o zahtjevu i za „My work“. Nije isprobano na pravom kanalu.
- **Chat po profilu (0025):** stranica „My work“ (`/work`): otvoreni taskovi osobe s Master
  Boarda (Responsible, Owner, Approver ili vlasnik koraka), rokovi, i ko je blokira. Board nema
  kolonu zavisnosti, pa se bloker čita iz statusa taska (For Feedback, Needs Changes, Missing
  Info, On Review, On hold) i iz koraka (podstavki) redom: otvoren raniji korak druge osobe.
  Employee vidi samo svoje, admin i cijeli board. Isprobano na pravom boardu (52 otvorena taska,
  čitanje oko 5 s, zatim 2 min u memoriji) i s pravim AI modelom.

## 1. Pregled po sekcijama

| #   | Sekcija                                   | Stanje                        | Preostalo                                           |
| --- | ----------------------------------------- | ----------------------------- | --------------------------------------------------- |
| 1   | Home kartice                              | Napisano, provjereno lokalno  | Commit, produkcija, provjera na pravom Slacku       |
| 2   | Asistent s mikrofonom na svakoj formi     | **Nije urađeno**              | Cijela faza 2                                       |
| 3   | Approver → osoba uključena u kontekst     | Djelimično                    | Naziv, unos imena i emaila, tri emaila              |
| 4   | Merch forma                               | Stara forma s 8 polja         | Nova polja, lista artikala, zavisne opcije          |
| 5   | Slack poruka pri slanju                   | Jednostavna tekstualna poruka | Novi sadržaj, GIF, PDF, spominjanje, završna linija |
| 6   | Chat: glas, bez owner pitanja, prijedlozi | Napisano, provjereno lokalno  | Commit, produkcija, pravi snimci glasa              |

## 2. Preduslov za više stavki: pravi email

Aplikacija danas šalje email samo u konzolu servera (`apps/web/src/lib/email.ts` vraća
`ConsoleEmailSender`; pravi pošiljalac je bio zadatak 3.8 i nije urađen). Bez toga ne rade:

- emailovi osobi u kontekstu (sekcija 3),
- email approveru za hitan zahtjev (Vekaz),
- email preko Mondaya iz aplikacije (Vekaz).

**Posao:** `EmailSender` za jednog provajdera (Microsoft Graph, Gmail ili servis kao Resend),
izbor preko env varijable, konzola ostaje za lokalni rad. Pola dana kad se zna provajder.
**Odluka klijenta:** s koje adrese i preko čega aplikacija šalje.

## 3. Faze

### Faza 0 — isporuka gotovog (sekcije 1 i 6)

1. Commit na main (kad Edis kaže; autor Vekaz).
2. Produkcija: migracije 0017–0020, Slack token s `channels:history` i `groups:history`
   („Reinstall to Workspace“), `URGENT_APPROVERS`, ikona bota.
3. Provjera na pravom Slacku, samo čitanje: dozvole, čitanje jednog kanala, Slack linija na kartici.

Trajanje: pola dana. Blokira: Slack token u `.env` i odobrenje za commit.

### Faza 1 — Slack poruka pri slanju (sekcija 5)

Danas: `slackKickoffText` (`packages/core/src/slack-channel.ts`) i korak `slack.post`
(`packages/jobs/src/index.ts:360`). Brief PDF i Google Doc se već prave i stoje na Driveu.

| Zahtjev                                           | Posao                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Naslov „We have something new from Pedro!“        | Novi prvi red; ime iz kontakta ili imena korisnika                                                                        |
| GIF, nasumično s odobrene liste, može se ugasiti  | Lista URL-ova u kodu ili tabeli, `image` blok; `SLACK_GIFS=false` gasi                                                    |
| Linija projekta: broj, intake tag, naziv          | Isti format kao naziv stavke na Mondayu (funkcija već postoji za naziv projekta)                                          |
| Tip, brend, prioritet, prvi draft, finalni rok    | Jedan do dva reda; prioritet je već u odgovorima                                                                          |
| Sažetak: cilj i ključna poruka, najviše 2 reda    | `data.assist.summary` kad postoji, inače polja cilj i ključna poruka iz briefa, skraćeno                                  |
| Linkovi: Monday, Drive, draft, brief (Google Doc) | Monday i Drive postoje; dodati link na Google Doc; „draft“ — vidi pitanje 5                                               |
| Brief kao PDF u poruci                            | Nova dozvola `files:write`, upload preko `files.getUploadURLExternal` + `completeUploadExternal`; PDF bajtovi već postoje |
| Ime i email requestera, ime osobe u kontekstu     | Iz zahtjeva i polja `point_of_contact`                                                                                    |
| Završna linija, nekoliko varijanti                | Lista u kodu, bira se po ID-u zahtjeva (isti zahtjev uvijek dobije istu)                                                  |
| Spominjanje odgovorne osobe                       | `<@U…>` preko `findSlackUserIds`; vidi pitanje 6                                                                          |
| Standardni emoji                                  | `:rocket: :clipboard: :open_file_folder: :memo: :fire:`                                                                   |

Poruka prelazi s običnog teksta na Block Kit (naslov, slika, sekcije), uz `text` kao rezervu.
PDF ide kao odgovor u nit ispod poruke, ili kao posebna poruka odmah iza nje (Slack ne dozvoljava
fajl i blokove u istoj poruci). Testovi za tekst u core paketu.

Trajanje: 1 dan. Blokira: reinstalacija Slack aplikacije zbog `files:write`, lista GIF-ova od Ane.

### Faza 2 — Merch forma (sekcija 4)

Danas: `merch` u `packages/core/src/forms/work-types.data.ts:582`, osam polja, artikal je slobodan
tekst, metode štampe su četiri fiksne opcije.

Polja, ovim redom: Item and colors, Other, Print method, Number of ink colors, Print area size,
Size and qualities, Vendor template, Event (naziv i datum), Co-brand, Budget, Reference.

Šta je novo u motoru forme (koristiće i druge forme kasnije):

1. **Uslovno polje** (`showWhen`): „Number of ink colors“ samo kad je metoda screen print ili pad
   print. Skriveno polje se ne traži i ne ide u brief.
2. **Opcije koje zavise od drugog polja**: metode štampe po grupi artikla. Kad je izabrano više
   artikala, prikazuje se unija njihovih metoda.
3. **Artikal s bojama**: izbor više artikala iz grupisane liste (Apparel, Bags, Drinkware, Desk
   and office, Small items, Other), uz boje za svaki izabrani artikal.
4. **Pitanja „Size and qualities“ po artiklu**: raspon veličina i kroj za odjeću, zapremina za
   šolje, dimenzije za podloge, materijal za sve.

**Lista koju Ana može mijenjati bez developera:** artikli i metode idu u bazu (tabela
`merch_items`: grupa, naziv, metode, pitanja o veličini, aktivno), s početnim podacima iz njenog
dokumenta i stranicom za uređivanje pored People. Ako nema vremena do 11. 12.: lista u kodu sada,
stranica za uređivanje poslije.

Dodatno: vodič za Merch u `intake-guides.ts` (chat predlaže metode za izabrani artikal), stari
Merch zahtjevi i dalje prikazuju stara polja.

Trajanje: 1,5 dan s listom u kodu, 2,5 dana s uređivanjem u aplikaciji.

### Faza 3 — Osoba uključena u kontekst (sekcija 3)

Danas: polje `point_of_contact` („Point of contact“), obavezno, bira se samo s liste People. Polja
Approver, Owner i Responsible su već uklonjena iz forme.

1. Novi naziv i pomoćni tekst (prijedlog: „Person involved“ s tekstom „Who knows more about this
   request, or approves it“). Konačan naziv bira Ana.
2. Kad osobe nema na listi: unos imena i emaila u istom polju. Vrijednost ostaje email; ime se
   čuva uz zahtjev. Chat prihvata i osobu koje nema na listi.
3. Tri emaila toj osobi: zahtjev poslan, draft spreman, odobreno. „Draft spreman“ i „odobreno“ se
   prepoznaju iz promjene statusa na Mondayu (vidi pitanje 7); svaki se šalje jednom po zahtjevu.

Trajanje: 1 dan, plus pravi email (odjeljak 2).

### Faza 4 — Asistent s mikrofonom na svakoj formi (sekcija 2)

Danas: chat je posebna stranica (`/chat`), a forma se otvara iz njega (`openFormFromChat`). Na
formi nema asistenta. Logika chata (`packages/core/src/forms/intake.ts`), glas i oznake „From the
chat“ / „AI suggestion“ već postoje.

1. Panel asistenta na vrhu forme (`request-form.tsx`), za svaki tip i za javni link. Tekst i
   mikrofon, isti `VoiceButton`.
2. Razgovor je vezan za zahtjev: postojeća tabela `chats` već ima `requestId`. Forma otvorena bez
   chata dobija novi chat pri prvoj poruci; forma otvorena iz chata nastavlja isti.
3. Odgovor asistenta upisuje polja u nacrt uživo, s oznakom „From the chat“ ili „AI suggestion“.
   **Nikad ne prepisuje polje koje je osoba sama popunila.**
4. Asistent dobija trenutno stanje forme pri svakoj poruci, pa pita samo za ono što nedostaje.
5. Forma bez chata radi isto kao danas.

Rizik: istovremeno kucanje u polje i upis asistenta (autosave). Pravilo: upis asistenta ide kroz
istu funkciju kao ručna izmjena, polje koje je u fokusu se ne dira.

Trajanje: 2–3 dana. Ovo je najveća stavka iz Aninog dokumenta.

### Faza 5 — Vekazove stavke (novi posao, izvan Aninog dokumenta)

| Stavka                                  | Posao                                                                                             | Trajanje  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- | --------- |
| Email approveru za hitan zahtjev        | Broj u headeru postoji. Email pri prelasku u `pending_approval`, svima iz `URGENT_APPROVERS`      | 0,5 dana  |
| Role Admin i Employee                   | Kolona `role` na korisniku, provjera na serveru; People i Approvals samo za Admina                | 1 dan     |
| Chat po profilu (moji taskovi, blokeri) | Novi način rada chata: čita stavke s Mondaya gdje je osoba Responsible; Employee svoje, Admin sve | 2–3 dana  |
| Slack agent, dnevno čitanje kanala      | Dnevni posao (Vercel Schedules), sažetak po projektu u bazu, kontekst za chat                     | 1,5 dan   |
| Email preko Mondaya iz aplikacije       | Zavisi od toga koju opciju koriste na Mondayu (pitanje 9)                                         | nepoznato |
| Feedback feature „kao na katalogu“      | Nisam vidio katalog (pitanje 10)                                                                  | nepoznato |

Role idu prije chata po profilu, jer chat mora znati šta ko smije vidjeti.

## 4. Redoslijed i rok

| Dan       | Šta                                                                |
| --------- | ------------------------------------------------------------------ |
| 7.–8. 12. | Faza 0 (commit, produkcija, Slack provjera), Faza 1 (Slack poruka) |
| 9. 12.    | Faza 2 (Merch, lista u kodu), pravi email                          |
| 10. 12.   | Faza 3 (osoba u kontekstu, emailovi), email approveru              |
| 11. 12.   | Provjera, ispravke, isporuka                                       |
| Poslije   | Faza 4 (asistent na formi), uređivanje Merch liste, Faza 5         |

**Ne stane do 11. 12.:** asistent na svakoj formi (Faza 4) i Vekazove stavke osim emaila
approveru. Prijedlog je da se to klijentu kaže sutra uz isporuku, s datumom za drugi dio.
Ako je asistent na formi klijentu važniji od Merch forme, mijenjaju mjesta; oboje ne stane.

## 5. Odgovori na Anina pitanja („What I need from the developer“)

1. **Glas:** OpenAI `gpt-transcribe`, uz listu termina (sell sheet, spec sheet, imena brendova) u
   kontekstu. Testirano sintetičkim glasovima; pravi snimci tima (Meksiko, Španija, miješano) još
   nedostaju.
2. **Chat više ne pita** ko odobrava, ko je owner ili responsible. Urađeno, za sve tipove.
3. **Primjer razgovora za video** s karticama: postoji lokalno, snimiti nakon produkcije.
4. **Monday historija:** chat čita Master Board (naziv, kategorija, prvi update kao brief,
   podstavke), osvježava se pri otvaranju stranice kad su podaci stari; specifikacije iz briefa
   vadi AI jednom po briefu. Napomena: samo 62 od 463 briefa navode format, pa „prošli put je bilo
   16:9 i 9:16“ radi samo gdje brief to kaže.
5. **Slack linija na karticama:** može u V1, napisana je; čeka provjeru na pravom Slacku.
6. **Chat i mikrofon na svakoj formi:** moguće, oznake ostaju; dolazi poslije 11. 12. (Faza 4).
7. **Lista artikala i metoda za Merch:** uzimamo njenu listu kao početnu; šaljemo je nazad kao
   tabelu na potvrdu s dobavljačima.
8. **PDF briefa u Slacku:** može; PDF se već pravi, treba dozvola `files:write`.

## 6. Otvorena pitanja

Za klijenta:

1. S koje adrese i preko čega aplikacija šalje email (Microsoft 365, Google, drugo)?
2. Lista odobrenih GIF-ova (5–10 linkova) i završnih rečenica.
3. Naziv polja za osobu u kontekstu.
4. Merch: potvrda metoda štampe s dobavljačima; koja pitanja o veličini za koju grupu artikala.
5. Šta je „the draft“ u linkovima Slack poruke: folder s nacrtima na Driveu ili nešto drugo?
6. Ko je „responsible person“ u trenutku slanja? Tada još nije dodijeljen na Mondayu. Prijedlog:
   spominju se zadani članovi kanala (`SLACK_DEFAULT_MEMBERS`).
7. Koji Monday status znači „draft je spreman“, a koji „odobreno“?
8. Šta od Faze 4 i 5 ide u ovu isporuku, a šta poslije 11. 12.?

Za Vekaza / Edisa:

9. Koja je tačno opcija emaila na Mondayu (screenshot stavke)?
10. Kako izgleda feedback feature na katalogu (link, screenshot ili repo)?
11. Kako je na Mondayu zapisano ko koga blokira (kolona zavisnosti, status „Stuck“, drugo)?
12. Je li Slack token dodan u `.env`?
