# Home: kartice „In Progress“ — plan implementacije

Izvor: feedback klijenta, tačka 1 („Home screen: the In Progress cards“), decembar 2026.
Stanje koda: radno stablo nakon rada na tački 6 (chat i voice), **necommitano**. Ovaj plan se
gradi na tome; ništa od toga se ne vraća.

Plan je pisan za onoga ko implementira. Svaka faza se može isporučiti sama.

## Stanje (3. 12. 2026.)

- **Faza A: napisana.** Nova kartica, oba datuma, Monday status, bedževi, redoslijed.
- **Faza B: napisana.** Slike i inicijali, boja statusa. Migracija `0018_team_status_people` je
  generisana, **nije primijenjena**. Čitanje s Mondaya je provjereno na pravom boardu.
- **Faza C: napisana.** Requester se poziva u kanal, bot čita kanale projekata, kartica ima Slack
  liniju, ruta `/requests/[id]/slack` bilježi otvaranje. Migracija `0019_slack_activity` je
  generisana, **nije primijenjena**. Nije isprobano na pravom Slacku: bot još nema dozvole
  `channels:history` i `groups:history` (treba „Reinstall to Workspace“). Bez njih linije nema.
  Odstupanje: prikazuje se uvijek **najnovija** poruka, bez prednosti za spominjanja i pitanja.
- Ništa od ovoga nije viđeno u pregledniku (lokalna baza je bila ugašena) i nije commitano.
- Stranica zahtjeva nije dirana (tamo su ljudi iz forme, ne s Mondaya).

## Odgovori klijenta (Ana, 4. 12. 2026.) — ugrađeno, necommitano

1. **Home je jedna lista, bez grupa.** Prvo sve kartice koje trebaju korisnika („Review needed“
   na vrhu), zatim najbliži rokovi dok lista nema 6 kartica; ispod link „See all N requests“.
   Grupe (Blocked, Pending, For review, In progress) ostaju na My requests.
2. **„Review needed“** = status „For Feedback“ ili „Requester Review“, ili grupa „Revisions /
   Adjustments by Requester“. **„Needs Changes“ također čeka requestera**: bedž „Needs you“,
   faza `waiting_on_you`, grupa „For review“ na My requests.
3. **Slack poruka = kanal projekta.** Kratka linija s linkom na poruku, kako je i urađeno.
4. **Approveri vide bedž.** Hitni zahtjevi koji čekaju odobrenje su na Home approvera s „Review
   needed“ i „From <ime>“, i vode na `/approvals`. Ko je approver: `URGENT_APPROVERS`; dok je
   prazno, svako (kao i stranica Approvals) — **postaviti na produkciji**.
5. **Slack kanal se pravi za svaki projekat**, kućica „Open a Slack channel“ je uklonjena.
   Requester se dodaje automatski.

## 1. Šta klijent traži, i šta od toga već imamo

Kartica mora odgovoriti na četiri pitanja: **šta je, kod koga je, kad je rok, treba li mene.**

| Zahtjev                                                         | Danas                                                                                              | Šta nedostaje                                             |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Prva linija: naziv, tip, brend („Test, sell sheet, La Costeña“) | Naziv je naslov, tip i brend su čipovi ispod, a gore stoji kod tipa (`SELL`)                       | Jedna linija, tim redom                                   |
| Responsible: ime i mala slika ili inicijali                     | Samo prva imena u tekstu „In Progress · with Florence“ (`team_statuses.people`, samo imena)        | Slika, inicijali, puno ime; stanje „još nije dodijeljeno“ |
| Sent: kad je poslano                                            | Ima (`requests.submittedAt`), sitno u dnu                                                          | Vidljivije, s oznakom                                     |
| Due: prvi draft i finalni rok                                   | Samo finalni (`finalFilesOn`). `firstDraftOn` se već čita u `listOwnRequests`, ali se ne prikazuje | Oba datuma                                                |
| Status: iste oznake kao na Mondayu                              | Gore je **naš** status („In progress“), Monday oznaka je u sivoj liniji ispod                      | Monday oznaka kao glavni status, s bojom s boarda         |
| Review flag („Review needed“)                                   | Postoji faza `waiting_on_you` i narandžasta linija „Waiting on you“                                | Jasan bedž; bez bedža kad ništa ne treba                  |
| Slack linija s linkom na poruku                                 | Ništa. Bot ne čita poruke i **requester nije ni pozvan u kanal projekta**                          | Cijela faza C                                             |
| Redoslijed: review prvo, pa najbliži rok                        | Grupe Blocked / Pending / For review / In progress, unutar grupe po finalnom roku                  | Novi redoslijed, odluka o grupama (pitanje 1)             |
| Klik otvara zahtjev (brief, fajlovi, razgovor)                  | Radi (`/requests/[id]`)                                                                            | Samo provjera                                             |
| Slack linija nestaje kad osoba otvori poruku                    | Ništa                                                                                              | Faza C                                                    |

Provjereno na pravom boardu (samo čitanje, 3. 12. 2026.):

- Monday API vraća oznaku statusa **i njenu boju** po stavci (`... on StatusValue { label label_style { color } }`).
- Kolona Responsible vraća ID-eve ljudi (`... on PeopleValue { persons_and_teams { id kind } }`),
  a `users(ids) { name photo_thumb_small }` vraća sliku. Slike se učitavaju bez prijave, ali su
  to **potpisani linkovi koji ističu**, pa se moraju osvježavati i imati rezervu (inicijale).
- Oznake statusa na boardu: In Progress, Done, Canceled/Rejected, On hold, On Review, Not started,
  For Feedback, Needs Changes, Missing Info/materials, On-Going, Planning, Requester Review,
  Approved, Working on it. Boje se razlikuju između pravog boarda i sample boarda, zato se boja
  čita s boarda, ne upisuje u kod.

## 2. Odluke koje predlažem (i gdje treba potvrda)

1. **Home dobija jednu listu „In progress“ umjesto četiri grupe.** Klijent sada opisuje jednu
   listu u kojoj se kartice koje trebaju pažnju ističu bedžom i idu prve. Grupe Blocked / Pending /
   For review ostaju na stranici My requests, gdje je to i traženo u V2. Na Home se „blocked“ i
   „pending“ vide kroz status na kartici („Needs attention“, „Waiting for approval“).
   _Ako klijent želi zadržati grupe i na Home, mijenja se samo `page.tsx`; kartica je ista._
2. **Status na kartici je Monday oznaka, čim Monday stavka postoji.** Prije toga (poslano, čeka
   odobrenje, kreira se, greška) Monday stavke nema, pa se prikazuje naš status. Tako kartica
   nikad nije bez statusa, a čim tim preuzme, piše isto što i na boardu.
3. **Datumi dolaze s Mondaya kad ih tamo ima**, inače iz zahtjeva. Tim pomjera rokove na boardu,
   a kartica mora pokazati ono što tim stvarno planira.
4. **„Review needed“ znači da tim čeka requestera.** To već računamo (`teamPhase` →
   `waiting_on_you`): status For Feedback ili Requester Review, ili grupa „Revisions / Adjustments
   by Requester“. Missing Info/materials dobija poseban bedž **„Info needed“**, jer osoba tu ne
   pregleda nego nešto dostavlja. Oba bedža idu na vrh.
5. **Slack linija se odnosi samo na kanal projekta**, ne na privatne poruke. Bot ne može i ne
   treba čitati DM-ove. Linija kaže „Florence wrote in the project channel on Slack“.
6. **Čitamo i tekst poruka u kanalu projekta** (potvrđeno 3. 12.: smijemo povući šta se piše na
   kanalu, uključujući pitanja). Zato linija može reći i šta se traži, npr. „Florence asks you to
   confirm the copy“, a ne samo da je neko pisao. Čuvamo zadnju poruku i njen sažetak u jednoj
   rečenici, isto kao što već radimo za komentare s Mondaya (`team_statuses.lastComment`).

## 3. Kako kartica izgleda

```
┌──────────────────────────────────────────────┐
│ [Review needed]                 ● For Feedback│  bedž samo kad treba; status u boji s boarda
│                                              │
│ Crispy Jalapeño sell sheet                   │  naziv (do 2 reda)
│ Sell sheet · La Costeña                      │  tip · brend (+ „Update“, „Public link“)
│                                              │
│ (FD)(PE) Florence Delitzsch, Paula Espinosa  │  slika ili inicijali + imena
│                                              │
│ Sent        First draft      Final files     │
│ Nov 28      Dec 9            Dec 16          │  kasni datum crveno: „was Dec 9“
│──────────────────────────────────────────────│
│ ⌗ Florence asks you to confirm the copy   →  │  samo kad ima nepročitano; vodi na poruku
└──────────────────────────────────────────────┘
```

- Prva linija za čitač ekrana i `title`: „Crispy Jalapeño sell sheet, sell sheet, La Costeña“,
  tačno kako klijent navodi. Vizuelno je naziv jači, a tip i brend su odmah ispod, da dugi nazivi
  ne guraju brend iz vida.
- Kod tipa (`SELL`) se uklanja s kartice; zamjenjuje ga puno ime tipa.
- Bez Responsible: „Not assigned yet“ sivo. Više od tri osobe: tri avatara i „+2“.
- Bez prvog drafta: prikazuje se samo Final files. Bez ijednog datuma: „No dates yet“.
- Mreža ide na najviše 3 kolone (`lg:grid-cols-3`), jer kartica nosi više nego prije.
- Stil ostaje isti kao ostatak aplikacije (čisto, bez teških okvira). Bedž „Review needed“
  koristi postojeću narandžastu (`#fff1df` / `#8a4b00`), „Info needed“ ljubičastu blizu Monday boje.
- Status u boji s boarda: tačka u Monday boji + tekst u `foreground`, na neutralnoj podlozi. Sama
  Monday boja kao podloga ne prolazi kontrast (npr. žuta `#ffcb00`).

## 4. Faza A — kartica bez novih podataka (≈ 0,5 dana)

Sve iz postojećih kolona. Može odmah, bez migracije.

1. **`packages/core/src/request-card.ts` (novo), čista logika s testovima:**
   - `cardFlag(row)` → `'review' | 'info' | null` (iz `teamPhase` i `teamStatusLabel`).
   - `cardStatus(row)` → `{ label, color? , tone }`: Monday oznaka kad postoji, inače naš status.
   - `cardDates(row, today)` → `{ sent, firstDraft, finalFiles }`, svaki s `late: boolean`;
     Monday datumi imaju prednost.
   - `nextDue(row, today)` → datum za sortiranje: prvi draft ako još nije prošao, inače finalni.
   - `sortCards(rows, today)` → flag prvo (review, pa info), zatim `nextDue` rastuće, bez datuma na kraj.
2. **`apps/web/src/lib/requests/data.ts`:** `listOwnRequests` dodatno vraća
   `teamStatuses.draftDue` i `teamStatuses.finalDeadline`.
3. **`apps/web/src/components/request/request-card.tsx`:** novi raspored iz poglavlja 3.
   `RequestCardRow` dobija `firstDraftOn`, `teamDraftDue`, `teamFinalDeadline`. `TeamLine` se
   uklanja (njen sadržaj je sada bedž + status + ljudi); sažetak zadnjeg komentara tima ostaje
   kao jedna siva linija samo uz bedž („Florence asks you to confirm the copy“).
4. **`apps/web/src/app/(app)/page.tsx`:** jedna sekcija „In progress“, `sortCards`, limit 9 uz
   „See all“. Podnaslov ispod pozdrava postaje konkretan: „2 need your review“ kad ih ima.
5. **`apps/web/src/app/(app)/requests/page.tsx`:** ista kartica, grupe ostaju. Provjeriti da
   Drafts i Archived izgledaju ispravno s novom karticom (draft nema Sent ni Responsible).
6. **`status-badge.tsx`:** ostaje za naše statuse; nova mala komponenta `TeamStatusPill` za Monday oznaku.

Testovi: `request-card.test.ts` (flag, status prije i poslije Monday stavke, datumi i kašnjenje,
redoslijed), dopuna `groups.test.ts` ako se dira.

## 5. Faza B — Responsible sa slikom i boja statusa (≈ 1 dan, treba migraciju)

1. **Migracija** (`team_statuses`):
   - `people_info jsonb` — `[{ id, name, photoUrl }]`, redom kao na boardu.
   - `status_color text` — heks boja oznake.
     Kolona `people text[]` ostaje (koriste je asistent i stari kod).
     **Napomena:** migracija `0017_past_work_brief` još nije primijenjena, a dogovoreno je da se uz
     migracije uradi i AI izvlačenje činjenica iz briefova. Ovo je prilika da sve ide zajedno.
2. **`packages/connectors/src/monday.ts` → `readMondayItems`:** u isti upit dodati
   `... on StatusValue { label_style { color } }` i `... on PeopleValue { persons_and_teams { id kind } }`.
   Vratiti `statusColor` i `responsibleIds`. Nova funkcija `readMondayUsers(ids)` →
   `{ id, name, photoUrl }` (jedan upit za sve ID-eve iz prolaza; zadane Monday slike
   `dapulse_default` računati kao „nema slike“).
3. **`packages/core/src/team-status.ts`:** `MondayItemSnapshot` i `TeamStatus` dobijaju
   `statusColor` i `peopleInfo`. `teamPhase` se ne mijenja.
4. **`packages/jobs/src/team-status-sync.ts`:** upisuje nove kolone. Slike se osvježavaju pri
   svakom čitanju stavke (već svakih 5 minuta dok neko gleda), pa potpisani linkovi ostaju svježi.
5. **Kartica:** komponenta `PersonAvatar` (klijentska, zbog `onError`): `<img>` sa slikom, a kad
   nema slike ili se ne učita, inicijali na obojenoj podlozi (boja iz imena, stabilna).
   Običan `<img loading="lazy" referrerPolicy="no-referrer">`, ne `next/image`: linkovi ističu i
   ne smiju se keširati.
6. **Stranica zahtjeva** (`request-detail.tsx`): „At a glance“ već prikazuje ljude; koristiti
   isti `PersonAvatar`, da kartica i stranica izgledaju isto.

Rezerva ako slike zadaju probleme (istek, blokiran hotlink): faza B se isporučuje samo s
inicijalima, a slike idu kasnije kroz našu rutu koja ih prosljeđuje. Ne blokira ostatak.

## 6. Faza C — Slack linija (≈ 1,5–2 dana)

Klijent je izričito rekao da kartica ne čeka ovo. Faza C je iza provjere: bez prava čitanja
linija se jednostavno ne prikazuje.

**Preduslovi (izvan koda):**

- Aplikaciji u Slacku dodati `channels:history` i `groups:history` i ponovo je instalirati.
  Potvrđeno 3. 12. da to smijemo uraditi sami. Bot čita **samo kanale u kojima jeste**, a to su
  kanali projekata koje je sam otvorio.
- Kanal se otvara samo kad requester to označi pri slanju. Zahtjevi bez kanala nemaju Slack liniju.

**Koraci:**

1. **Requester mora biti u kanalu.** Danas se pozivaju samo `SLACK_DEFAULT_MEMBERS`. U
   `packages/jobs/src/index.ts` (korak `slack.invite`) dodati requestera i point of contact.
   Bez toga osoba ne može otvoriti poruku na koju je vodimo.
2. **Migracija, dvije tabele:**
   - `slack_activity` — `request_id` PK, `channel_id`, `last_ts`, `last_author_id`,
     `last_author_name`, `last_text` (do 4000 znakova), `summary`, `summary_of_ts`, `synced_at`.
     Zadnja poruka čovjeka u kanalu i njen sažetak.
   - `slack_seen` — (`request_id`, `email`) PK, `seen_ts`. Do koje poruke je osoba vidjela.
3. **`packages/connectors/src/slack.ts`:** `readSlackChannelSince(channelId, oldestTs)`
   (`conversations.history`, limit 30), `slackUserName(id)`, `slackPermalink(workspaceUrl,
channelId, ts)` (sastavlja se bez poziva: `…/archives/<channel>/p<ts bez tačke>`).
   `missing_scope` znači „faza C je isključena“, ne grešku. Zabrana brisanja ostaje kakva jeste.
4. **`packages/core/src/slack-notice.ts` (novo, čisto, s testovima):** iz liste poruka bira
   zadnju koju je napisao **čovjek koji nije requester** (bez botova, bez „joined“ poruka). Pravilo
   za prikaz: linija postoji kad je `last_ts` noviji od `seen_ts` **i** od zadnje poruke koju je
   requester sam napisao u kanalu (ako je odgovorio, vidio je). Poruka koja spominje requestera
   (`<@id>`) ili je pitanje ima prednost nad običnom porukom kad ih je više nepročitanih.
   Sažetak u jednoj rečenici pravi isti AI poziv kao za Monday komentare
   (`commentSummaryInstructions`), nakon odgovora, jednom po poruci.
5. **`packages/jobs/src/slack-activity-sync.ts` (novo) + `apps/web/src/lib/jobs.ts`:** isti
   obrazac kao `freshTeamStatus`: čita se samo za zahtjeve koji su na ekranu, najviše jednom u 5
   minuta po kanalu, čeka se najviše 1,5 s, ostatak nakon odgovora. Za desetak kartica to je
   desetak poziva, daleko ispod Slack ograničenja za interne aplikacije.
6. **Ruta `apps/web/src/app/(app)/requests/[id]/slack/route.ts`:** provjeri da osoba smije
   vidjeti zahtjev (`getOwnRequest`), upiše `slack_seen`, pa preusmjeri na Slack poruku. Tako
   „linija nestaje kad osoba otvori poruku“ radi bez čitanja Slackovog stanja pročitanosti, koje
   bot ionako ne vidi.
7. **Kartica:** donja linija sa sažetkom poruke (dok sažetak nije gotov: „Florence wrote on
   Slack“), relativnim vremenom i strelicom. To je link unutar
   kartice koja je i sama link, pa kartica prelazi na obrazac „rastegnut link“: naslov je glavni
   link preko cijele kartice (`::after`), a Slack linija je poseban link iznad njega. Ugniježdeni
   `<a>` nije dozvoljen.
8. **`docs/slack/README.md` i `app-manifest.json`:** novi opsezi i objašnjenje zašto; rečenica
   „it doesn't read messages“ se mijenja u „čita poruke samo u kanalima projekata koje je sam otvorio“.

Šta faza C **ne radi**: privatne poruke, poruke u drugim kanalima, obavještenja
u realnom vremenu (linija se osvježi kad osoba otvori Home). Ako kasnije zatreba odmah, prelazi
se na Slack Events API; tabele i kartica ostaju iste.

## 7. Redoslijed i provjera

| Faza | Šta se vidi                                               | Migracija | Zavisi od | Procjena   |
| ---- | --------------------------------------------------------- | --------- | --------- | ---------- |
| A    | Nova kartica, oba datuma, Monday status, bedž, redoslijed | ne        | ničega    | 0,5 dana   |
| B    | Slike i inicijali, boja statusa s boarda                  | da        | A         | 1 dan      |
| C    | Slack linija                                              | da        | A         | 1,5–2 dana |

Procjene su radni dani jednog developera, nisu obećanje klijentu.

Provjera nakon svake faze:

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (db testovi traže lokalnu bazu).
- Ručno na localhostu, sa zahtjevima u ovim stanjima: tek poslan (bez Monday stavke), čeka
  odobrenje, u radu s jednom i s više osoba, For Feedback, Missing Info, s prošlim rokom, bez
  datuma, draft, arhiviran. Svijetla i tamna tema, mobilna širina.
- Faza B: stavka kojoj je na Mondayu promijenjen status i Responsible, pa osvježiti Home nakon 5 minuta.
- Faza C: napisati poruku u kanalu projekta kao druga osoba, vidjeti liniju, kliknuti, vratiti
  se: linija je nestala. Odgovoriti u kanalu kao requester: linija ne postoji.

## 8. Pitanja za klijenta

1. **Grupe na Home.** Je li u redu da Home ima jednu listu „In progress“ (review prvo, pa po
   roku), a da grupe Blocked / Pending / For review ostanu na My requests?
2. **Šta tačno znači „needs my review“ na boardu.** Računamo: For Feedback, Requester Review, i
   grupa „Revisions / Adjustments by Requester“. Je li „Needs Changes“ na timu ili na requesteru?
   (U kodu već stoji napomena da ovo treba potvrditi s Naborom.)
3. **Slack: samo kanal projekta.** Linija će govoriti o porukama u kanalu projekta, ne o
   privatnim porukama. Je li to ono što se očekuje pod „Florence sent you a message on Slack“?
4. **Ljudi koji odobravaju hitne zahtjeve.** Trebaju li i oni na Home vidjeti „Review needed“ za
   zahtjeve koji čekaju njihovo odobrenje? Danas to vide na stranici Approvals. Nije u ovom planu.
