# Chat po projektima: plan

Pisano 10. 12. 2026.

Stanje: 10. 12. 2026., napravljeno po `docs/PROJECT_CHAT_IMPLEMENTATION.md`, necommitano.
Provjere prolaze: typecheck, lint, prettier, testovi (core 217, jobs 10, db 9, connectors 21,
web 8), produkcijski build. Migracija `0027_project_chats` primijenjena lokalno. Nije viđeno u
pregledniku; čitanje boarda i odgovori asistenta nisu isprobani na pravom Mondayu i AI-ju.

## Cilj

Stranica Chat dobija sa strane listu projekata s Mondaya. Klik na projekat otvara chat s AI-jem
o tom projektu. Iz projekta se može otvoriti novi chat; tada projekat u listi postaje folder, a
chatovi su unutar njega. Admin vidi sve projekte, employee samo one za koje je vezan.

## Šta već postoji

| Šta                     | Gdje                                        | Kako radi danas                                                                                          |
| ----------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Chat stranica (`/chat`) | `apps/web/src/app/(app)/chat`               | Chat za **pravljenje novog zahtjeva**. Sa strane je lista tih razgovora.                                 |
| Asistent za posao       | `/work`, `apps/web/src/lib/my-work.ts`      | Čita board tima, odgovara o zadacima. **Jedan** razgovor po osobi, s "čipom" za zadatak u fokusu.        |
| Asistent za zahtjev     | stranica zahtjeva, `lib/requests/status.ts` | Odgovara o jednom zahtjevu: brief, fajlovi na Driveu, status, Slack. Jedan razgovor po osobi i zahtjevu. |
| Ko vidi šta na boardu   | `loadWork`                                  | Admin vidi sve otvorene zadatke, employee one na kojima je (responsible, owner, approver ili korak).     |
| Slack sažeci            | `slack_digests`                             | Sažetak kanala projekta, osvježava se kad se pita o projektu.                                            |

Dakle: znanje o projektima već postoji u dva asistenta. Fali mjesto gdje je svaki projekat svoj
razgovor, s više chatova po projektu.

## Kako će izgledati

### Lista sa strane

```
[ + New request ]
[ Search projects and chats ]

MY PROJECTS
  ● 01.07 – LC – Pizza Expo banner        Dec 18
  ▾ 02.11 – LC – Holiday campaign         Dec 22
      What is blocking the copy?           2:31 PM
      Summary for Florence                 Dec 8
  ● 03.02 – Merch – Staff t-shirts        Jan 9

ALL PROJECTS            (samo admin)
  ● 04.01 – LC – Shelf talkers            Dec 30
  …

NEW REQUESTS
  Holiday banners (draft)                  Yesterday
```

- **Projekat bez chata ili s jednim chatom** je običan red: tačka u boji statusa s Mondaya, ime,
  rok. Klik otvara njegov chat (ili prazan chat, ako ga još nema).
- **Projekat s dva ili više chatova** je folder: strelica, klik ga otvara i pokaže chatove s
  naslovom i vremenom. Klik na folder otvara zadnji chat.
- **Poredak**: prvo projekti u kojima si nedavno pisao, zatim po roku (najbliži prvi).
- **Pretraga** traži po imenu projekta i po naslovu chata.
- **"New requests"**: razgovori za pravljenje novog zahtjeva ostaju ovdje, u svojoj sekciji na
  dnu. Dugme "New request" ostaje na vrhu.
- Na mobitelu je lista u ladici, kao i danas.

### Chat projekta

- **Zaglavlje**: ime projekta, status s Mondaya, rokovi (draft, final), ko je odgovoran, linkovi
  (Monday, Drive, Slack, zahtjev u Creative Hubu kad postoji) i dugme **"New chat"**.
- **Prazan chat** nudi prijedloge: "Where is this project?", "What is blocking it?", "What is due
  next?", "Summarize the Slack channel".
- **Naslov chata** je prvo pitanje, skraćeno. Može se preimenovati.
- **Brisanje chata** ga sakrije, kao i danas. Kad projektu ostane jedan chat, opet je običan red.

### Šta AI zna o projektu

Jedan asistent koji spaja ono što danas znaju dva:

- s boarda: status, grupa, prioritet, rokovi, ljudi i uloge, koraci (Copy, Design, Review,
  Deployment), šta ga blokira i na koga se čeka, zadnji komentar
- iz Slacka: sažetak kanala projekta, pročitan u trenutku pitanja
- kad je projekat nastao iz zahtjeva u Creative Hubu: brief kako je poslan, broj projekta, ko je
  tražio, odluka o odobrenju, fajlovi u Drive folderu

Pravila: odgovara samo iz tih činjenica i samo o tom projektu; ne nagađa napredak koji ne vidi;
ništa ne mijenja na Mondayu (samo čita). Pamti samo taj chat, ne druge chatove istog projekta.

## Ko vidi koje projekte

| Uloga        | Vidi                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Admin**    | sve otvorene projekte na boardu; svoje u "My projects", ostale u "All projects"                                                                                           |
| **Employee** | projekte na kojima je na Mondayu (responsible, owner, approver, korak) **i** projekte nastale iz zahtjeva koje je sam poslao ili u kojima je imenovan kao osoba uključena |

- Pravilo se provjerava pri svakom otvaranju i pri svakom pitanju, na serveru. Ko izgubi pristup
  projektu (skinut sa zadatka), više ga ne vidi ni u listi, ni njegove chatove.
- **Chatovi su privatni**: svako vidi samo svoje chatove, i admin. Dvoje ljudi na istom projektu
  imaju svako svoje razgovore.
- **Završeni projekti** nestaju iz liste, osim onih u kojima imaš chatove. Ti ostaju, s oznakom
  "Delivered", da se razgovor ne izgubi.

## Tehnički dizajn

### Baza (migracija 0027)

**`chats`** dobija tri kolone, pa isti kod za listu, adresu i brisanje služi obje vrste:

- `kind`: `'intake'` (postojeći, početna vrijednost) ili `'project'`
- `mondayItemId`: Monday item o kojem je chat (samo za `project`)
- `projectName`: ime projekta kad je chat otvoren, da lista radi i kad item nestane s boarda
- indeks `(ownerEmail, mondayItemId)`

Poruke ostaju u `chat_messages`.

**`board_tasks`** (novo): snimak boarda u bazi, red po itemu: ime, grupa, status i boja, rokovi,
ljudi po ulozi, link, `open`, `syncedAt`. Bez njega bi svako otvaranje Chat stranice čekalo
Monday (danas je snimak samo u memoriji i traje 2 minute). Puni ga pozadinski poziv koji od
notifikacija ionako čita board svakih 5 minuta: jedno čitanje za oboje. Kad je snimak stariji od
5 minuta, stranica ga osvježi sama.

Ništa se ne briše: item koji nestane s boarda dobija `open = false`.

### Pravila (`packages/core/src/project-chat.ts`, s testovima)

- `visibleProjects(viewer, tasks, ownRequestItemIds)`: lista projekata po ulozi, podijeljena na
  "mine" i "all".
- `projectTree(projects, chats)`: red ili folder (dva ili više chatova), poredak, završeni
  projekti s chatovima.
- `projectInstructions(...)`: upute za asistenta, složene od postojećih `describeTask` (posao) i
  činjenica o zahtjevu (status asistent).

### Server (`apps/web/src/lib/project-chats.ts`)

- `listProjectTree(user)`: board iz snimka, zahtjevi korisnika, njegovi chatovi → stablo za
  listu.
- `getProjectChat(chatId, user)` i `openProject(itemId, user)`: uz provjeru pristupa.
- `askProject(user, chatId | itemId, question)`: provjeri pristup, pročitaj item svjež s
  Mondaya, osvježi Slack sažetak, dodaj činjenice o zahtjevu, pitaj model, sačuvaj obje poruke.
  Chat se pravi s prvom porukom, kao i danas.
- Dnevno ograničenje pitanja po osobi, kao kod postojećih asistenata (40).
- Server akcije: pitaj, novi chat, preimenuj, obriši.

### Adrese

| Adresa                     | Šta otvara                                                         |
| -------------------------- | ------------------------------------------------------------------ |
| `/chat`                    | zadnji chat u kojem si pisao; ako ga nema, poruku "Pick a project" |
| `/chat/p/<itemId>`         | projekat: njegov zadnji chat, ili prazan novi                      |
| `/chat/p/<itemId>?new=1`   | novi chat u tom projektu                                           |
| `/chat/<chatId>`           | sačuvan chat, bilo koje vrste                                      |
| `/chat?new=1`, `/chat?q=…` | novi zahtjev, kao i danas (Home i dalje vodi ovdje)                |

### UI

- `chat-sidebar.tsx`: nova lista sa sekcijama i folderima; širina s 208 na oko 288 px.
- Novi `project-chat.tsx`: zaglavlje projekta, poruke, polje za pitanje, prijedlozi. Poruke i
  polje se uzimaju iz postojećeg chata, da izgled ostane isti.
- Postojeći chat za novi zahtjev (`chat.tsx`) se ne mijenja, osim što dijeli novu listu.

### Veze s ostatkom aplikacije

- "My work": na kartici zadatka link "Open in Chat" → `/chat/p/<itemId>`.
- Stranica zahtjeva: link "Chat about this project" kad zahtjev ima Monday item.
- Postojeći razgovori u "My work" i na stranici zahtjeva ostaju gdje jesu i rade kao dosad.

## Redoslijed rada

1. Migracija 0027: kolone u `chats`, tabela `board_tasks`.
2. Pravila u core s testovima: ko vidi šta, stablo, upute za asistenta.
3. Snimak boarda u pozadinskom pozivu (isto čitanje kao za dodjele zadataka).
4. Server: stablo, pristup, `askProject`, akcije.
5. Adrese i stranice.
6. Lista sa strane s folderima i pretragom.
7. Chat projekta: zaglavlje, prijedlozi, novi chat, preimenovanje, brisanje.
8. Linkovi iz "My work" i sa stranice zahtjeva.
9. Provjere: testovi, typecheck, lint, build. UI na localhostu.

## Odluke (potvrđene 10. 12. 2026.)

Gradi se po prvoj mogućnosti u svakoj tački.

1. **Chat za novi zahtjev ostaje na istoj stranici**, u sekciji "New requests" ispod projekata.
   Druga mogućnost: preseliti ga na svoju adresu (npr. `/requests/new/chat`), pa da Chat bude
   samo o projektima.
2. **Chatovi su privatni.** Druga mogućnost: chatovi projekta su zajednički svima koji vide
   projekat. To je veća promjena (ko je šta pitao, ko smije brisati).
3. **"Vezan" za employeea** znači: na Monday itemu u bilo kojoj ulozi, ili je poslao zahtjev, ili
   je imenovan u njemu. Ako treba uže (samo Monday), reci.
4. **Završeni projekti** se vide samo ako u njima imaš chat. Druga mogućnost: prekidač "Show
   finished" za sve završene.
5. **Stari razgovori** iz "My work" i sa stranice zahtjeva se ne prenose u novi Chat. Ostaju
   tamo.
