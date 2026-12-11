# Chat po projektima: uputstvo za implementaciju

Pisano 10. 12. 2026. za onoga ko implementira. Šta se gradi i zašto stoji u
`docs/PROJECT_CHAT_PLAN.md`; ovdje je kako. Gdje se dva dokumenta razlikuju, vrijedi ovaj.

## 0. Odluke po kojima se gradi

Korisnik ih je potvrdio 10. 12. 2026. Nisu otvorena pitanja: gradi po njima.

1. Chat za novi zahtjev ostaje na `/chat`, u sekciji "New requests" ispod projekata.
2. Chatovi su privatni: svako vidi samo svoje, i admin.
3. Employee vidi projekat ako je na Monday itemu u bilo kojoj ulozi, ili je zahtjev iz kojeg je
   item nastao njegov (poslao ga, tražio ga, došao kroz njegov javni link), ili je u tom zahtjevu
   imenovan kao osoba uključena.
4. Završeni projekti se vide samo ako korisnik u njima ima chat.
5. Stari razgovori iz "My work" i sa stranice zahtjeva ostaju gdje jesu i ne prenose se.

## 1. Pravila rada u ovom repou

- Odgovaraj korisniku na bosanskom. Tekst u aplikaciji i komentari u kodu su na engleskom.
- Radno stablo ima necommitane izmjene: notifikacije (vidi `docs/NOTIFICATIONS_IMPLEMENTATION.md`)
  i 6 starijih fajlova (`intake-turn.ts`, `requests/prefill.ts`, `core/forms/intake*.ts`,
  `core/forms/prefill.ts`, `core/skus.ts`). Ništa od toga ne vraćaj. Ovaj posao se nadograđuje
  na kod notifikacija.
- Ne commitaj dok korisnik ne zatraži. Kad zatraži: direktno na `main`, git korisnik ostaje
  Vekaz Hadzic, bez `Co-Authored-By` i bez ikakve Claude atribucije.
- Ne pokreći Playwright ni provjere u pregledniku. UI provjerava korisnik na localhostu.
- Monday: samo čitanje. Ništa se ne piše, ne briše i ne arhivira.
- Produkcijska baza se ne migrira bez korisnikovog odobrenja. Lokalno slobodno.
- Bez novih zavisnosti.
- Prije pisanja Next.js koda pogledaj relevantnu stranicu u `node_modules/next/dist/docs/`.
- Prati stil postojećeg koda: kratki JSDoc komentari koji kažu zašto, `import 'server-only'` u
  `apps/web/src/lib`, zod na ulazu svake server akcije, `getDb()` za bazu.
- Na kraju formatiraj prettierom **samo fajlove koje si ti mijenjao**.

## 2. Šta već postoji i šta se od toga koristi

| Šta                      | Gdje                                                                                                                            | Kako se koristi ovdje                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Chat za novi zahtjev     | `apps/web/src/app/(app)/chat/chat.tsx`, `actions.ts`                                                                            | ostaje; mijenja mu se samo lista sa strane  |
| Lista sa strane          | `chat-sidebar.tsx`: `ChatSidebar`, `MobileChats`, `ChatSidebarSpacer`                                                           | prepravlja se u stablo projekata            |
| Chatovi u bazi           | `packages/db/src/schema/chats.ts`, `apps/web/src/lib/chats.ts`                                                                  | `chats` dobija kolone; `chat_messages` isti |
| Board tima               | `apps/web/src/lib/my-work.ts`: `loadWork`, `workOn`, `workBoardId`, `toCard`                                                    | ko je na kojem zadatku, imena ljudi         |
| Opis zadatka za model    | `packages/core/src/my-work.ts`: `describeTask`, `rolesOn`, `taskDone`, `blockersOf`                                             | činjenice o projektu s boarda               |
| Činjenice o zahtjevu     | `apps/web/src/lib/requests/status.ts`: `getTrackedRequest`, `withDocuments`, `kickoffText`, `channelPeopleLine`, `appFileLinks` | brief, Drive, odobrenje, Slack              |
| Slack sažetak            | `freshSlackDigest` u `lib/jobs.ts`, `slackContext` u `my-work.ts`                                                               | osvježi se u trenutku pitanja               |
| Prikaz odgovora          | `apps/web/src/components/request/status-chat.tsx`: `Formatted`, `FileBlock`, `inline`                                           | isti prikaz poruka (linkovi, fajlovi)       |
| Faza projekta            | `packages/core/src/team-status.ts`: `teamPhase(group, status)`                                                                  | boja tačke u listi                          |
| Ko smije vidjeti zahtjev | `lib/requests/data.ts`: `visibleTo`                                                                                             | dio pravila za employeea                    |
| Pozadinski poziv         | `lib/jobs.ts`: `syncForNotifications`; `packages/jobs/src/work-assignment-sync.ts`                                              | isto čitanje boarda puni i snimak           |
| Uloge                    | `lib/roles.ts`: `roleOf`, `isAdmin`                                                                                             | admin / employee                            |

Činjenice koje mijenjaju dizajn:

- `loadWork(user)` vraća `tasks` (otvoreni zadaci osobe), `all` (svi otvoreni, samo admin),
  `personId`, `nameOf`. Board drži u memoriji 2 minute, po instanci.
- `readMondayWork` preskače grupe "delivered", a `taskDone` izbacuje završene. Završen projekat
  dakle nije na boardu kako ga mi čitamo.
- Veza Monday item → zahtjev je u tabeli `operations`: `operation = 'monday.item'`,
  `status = 'succeeded'`, `externalId = itemId`.
- `askStatus` čuva poruke u `status_messages`, a `askWork` u `work_messages`. Novi chat čuva u
  `chat_messages`; te dvije funkcije se ne mijenjaju.
- Fajlove zahtjeva služi `/api/requests/[id]/files/...` i pušta samo onoga koga pusti
  `getOwnRequest`.

## 3. Baza: migracija 0027

`chats` (u `packages/db/src/schema/chats.ts`) dobija:

| Kolona         | Tip                                | Napomena                                                                 |
| -------------- | ---------------------------------- | ------------------------------------------------------------------------ |
| `kind`         | `text` not null default `'intake'` | `'intake'` ili `'project'`                                               |
| `mondayItemId` | `text`                             | samo za `project`                                                        |
| `projectName`  | `text`                             | ime projekta kad je chat otvoren; lista radi i kad item nestane s boarda |

Indeks `(ownerEmail, mondayItemId)`. Ažuriraj komentar iznad tabele: više nije samo intake.
Kolona `requestId` zadržava staro značenje (draft napravljen iz intake chata) i za `project` se
ne koristi; zahtjev projekta se nalazi preko `operations`.

Nova tabela `board_tasks` (novi fajl `schema/board-tasks.ts`, izvezen iz `schema/index.ts`):

| Kolona         | Tip                                | Napomena                                                |
| -------------- | ---------------------------------- | ------------------------------------------------------- |
| `mondayItemId` | `text` PK                          |                                                         |
| `name`         | `text` not null                    |                                                         |
| `task`         | `jsonb` not null                   | cijeli `WorkTask` kako ga daje `toWorkTask`             |
| `open`         | `boolean` not null default true    | false kad ga zadnje čitanje više nema ili je `taskDone` |
| `syncedAt`     | `timestamptz` not null default now |                                                         |

Indeks `(open)`. Ništa se ne briše.

```sh
pnpm db:up
pnpm --filter @creative-hub/db db:generate --name project_chats
pnpm --filter @creative-hub/db db:migrate
```

Provjeri `0027_project_chats.sql`, snapshot i `_journal.json`, pa `pnpm --filter @creative-hub/db test`.

## 4. Snimak boarda

U `packages/jobs/src/work-assignment-sync.ts` čitanje boarda se danas radi samo za dodjele.
Preuredi tako da jedno čitanje služi oboje:

```ts
syncBoard(db, boardId): Promise<{ tasks: number; notified: number; first: boolean }>
```

1. `readMondayWork(boardId)` → `toWorkTask` (jednom).
2. Upsert u `board_tasks` za svaki zadatak: `open = !taskDone(task)`, `syncedAt = now`.
3. Redovi koji su bili `open`, a nisu u ovom čitanju: `open = false`. **Samo kad je čitanje
   uspjelo i vratilo bar jedan zadatak**, da prazan ili neuspio odgovor ne zatvori sve.
4. Dodjele zadataka kao i dosad (postojeća logika, isti ulaz).

`syncWorkAssignments` ostaje kao tanak omotač ili se zamijeni, ali ponašanje dodjela i njihov
test u `packages/core` ne smiju se promijeniti. `syncForNotifications` u `lib/jobs.ts` zove
`syncBoard` i u odgovoru rute vraća i broj zadataka.

U `apps/web/src/lib/jobs.ts` dodaj `freshBoard()` po uzoru na `freshTeamStatus`: ako je najnoviji
`syncedAt` u `board_tasks` stariji od 5 minuta (ili je tabela prazna), pokreni `syncBoard`, čekaj
najviše 1,5 s, a sporo čitanje neka završi u `after()`. Ne radi ništa kad `workOn()` nije tačno.

## 5. Pravila: `packages/core/src/project-chat.ts`

Čiste funkcije, izvezene iz `core/index.ts`, s testovima u `project-chat.test.ts`.

```ts
visibleProjects(viewer, tasks, linkedItemIds): { mine: WorkTask[]; all: WorkTask[] }
```

- `viewer`: `{ role, personId }`. `tasks`: svi zadaci iz snimka koji su `open`.
  `linkedItemIds`: itemi nastali iz zahtjeva koje korisnik smije vidjeti (odluka 3).
- `mine`: zadaci gdje je `rolesOn(task, personId)` neprazno, plus oni iz `linkedItemIds`.
- `all`: samo za admina, svi ostali otvoreni. Za employeea prazno.
- Poredak unutar grupe: po roku (`finalDeadline ?? draftDue`), bez roka zadnji.

```ts
projectTree(projects, chats, known): ProjectNode[]
```

- `chats`: korisnikovi `project` chatovi (`id`, `mondayItemId`, `projectName`, `title`,
  `lastMessageAt`), nesakriveni.
- `ProjectNode`: `{ itemId, name, phase, due, section: 'mine' | 'all', finished, chats: [] }`.
- Čvor je **folder** kad ima dva ili više chatova (`chats.length >= 2`); to odlučuje UI iz
  dužine liste, ne posebno polje.
- Projekat koji nije među vidljivima, a korisnik u njemu ima chat i `known` kaže da je item
  zatvoren (`open = false`): ulazi u `mine` s `finished: true` i imenom iz `projectName`.
- Projekat koji nije vidljiv i nije zatvoren (korisnik je skinut sa zadatka): **ne ulazi**.
- Poredak: prvo projekti s chatom, po zadnjoj poruci silazno; zatim ostali po roku.
- `phase` je `teamPhase(task.group, task.status)`.

```ts
projectInstructions(opts): string
```

`opts`: `person`, `today`, `task` (tekst iz `describeTask`), `request` (činjenice o zahtjevu kao
tekst, ili null), `finished`. Sadržaj, po uzoru na `workInstructions` i `statusInstructions`:

- govori samo o ovom projektu; pitanje o drugom projektu: reci da za to otvore njegov chat
- koristi samo date činjenice, ne nagađa napredak, rokove ni ljude
- "blocked by" dolazi s boarda; imenuj osobu i korak
- odgovara jezikom pitanja, kratko
- ništa ne mijenja na Mondayu, Driveu ni Slacku; može samo reći gdje se to radi
- linkove daje samo one iz činjenica

Shema odgovora: `projectReplySchema = z.object({ reply: z.string() })`.

```ts
chatTitleFrom(question): string
```

Prvo pitanje u jednom redu, najviše 60 znakova, s "…" kad je skraćeno.

Testovi: admin i employee u `visibleProjects`, item iz zahtjeva za employeea koji nije na
Mondayu, folder od dva chata, završen projekat s chatom, skinut sa zadatka (ne ulazi), poredak,
`chatTitleFrom`.

## 6. Server: `apps/web/src/lib/project-chats.ts`

`import 'server-only'`. Svaka funkcija prima korisnika iz sesije.

```ts
linkedItemIds(email): Promise<string[]>
```

Itemi zahtjeva koje korisnik smije vidjeti: `operations` (`monday.item`, `succeeded`) spojene sa
`requests` gdje vrijedi `visibleTo(email)` (izvezi je iz `data.ts`) **ili** je korisnik osoba
uključena. Osoba uključena je u `brief_versions` verzija 1, `data->'values'->>'point_of_contact'`:
vrijednost je ili sam email ili `"Ime <email>"`, pa poredi malim slovima na jednako ili na
završetak `<email>`. Bez draftova i otkazanih.

```ts
projectAccess(user): Promise<{ view, nodes, byId }>
```

Jedno mjesto koje odlučuje ko vidi šta; koriste ga lista, stranice i `askProject`:

1. `freshBoard()`, pa svi redovi iz `board_tasks`.
2. `loadWork(user)` samo za `personId`, `role` i `nameOf` (ako Monday nije dostupan, uhvati
   grešku: lista tada radi iz snimka, bez imena ljudi).
3. `linkedItemIds`, korisnikovi `project` chatovi.
4. `visibleProjects` + `projectTree`.

```ts
canSeeProject(user, itemId): Promise<boolean>
```

Tačno kad je `itemId` u čvorovima iz `projectAccess` (uključuje i završene s chatom).

```ts
listProjectChats(user, itemId)
getProjectChat(user, chatId)      // 404 kad nije njegov, nije 'project' ili projekat više ne vidi
askProject(user, { chatId?, itemId }, question)
renameChat(user, chatId, title)
```

`askProject`, korak po korak:

1. `canSeeProject`; inače `{ ok: false, error }`.
2. Dnevno ograničenje: 40 korisnikovih poruka u `project` chatovima u zadnja 24 sata (spoji
   `chat_messages` i `chats`). Ista poruka o grešci kao u `askWork`.
3. `getAiClient()`; kad je `isFake`, ista poruka kao u `askWork`.
4. Zadatak: iz `loadWork` (svjež board) ako je tamo, inače `task` iz `board_tasks`.
5. Zahtjev projekta preko `operations`. Kad postoji: `freshSlackDigest([requestId])`,
   `freshTeamStatus([requestId])`, pa činjenice kao u `askStatus` za jedan zahtjev
   (`getTrackedRequest`, `withDocuments`, `kickoffText`, `channelPeopleLine`). Izvuci iz
   `status.ts` jednu funkciju koja to vraća (npr. `requestFactsFor(requestId, fileBase)`) i neka
   je koristi i `askStatus`, da ne nastanu dvije verzije.
6. Slack redovi za item kao u `askWork` (`slackContext`).
7. Istorija: zadnjih 12 poruka **tog chata**.
8. `ai.structured` s `projectInstructions` i `projectReplySchema`; `logAiCall(..., 'project_reply')`.
9. U jednoj transakciji: napravi chat ako ga nema (`kind: 'project'`, `mondayItemId`,
   `projectName`, `title = chatTitleFrom(question)`), upiši obje poruke, postavi `lastMessageAt`.
10. Vrati `{ ok: true, chatId, title, reply }`. Linkove na fajlove u odgovoru pretvori s
    `appFileLinks`, kao `askStatus`.

`lib/chats.ts`: `listChats` i `getOwnChat` moraju filtrirati `kind = 'intake'`, da project chat
nikad ne uđe u intake tok (i obrnuto).

### Fajlovi

Član tima koji vidi projekat, a nije requester, mora moći otvoriti fajl iz odgovora. U
`/api/requests/[id]/files/[fileId]/[name]/route.ts` pusti i onoga za koga je
`canSeeProject(user, itemId)` tačno, gdje je `itemId` Monday item tog zahtjeva. Samo ta ruta;
`getOwnRequest` se ne mijenja.

### Server akcije: `apps/web/src/app/(app)/chat/project-actions.ts`

`askProjectAction(itemId, chatId | null, question)`, `renameChatAction(chatId, title)`.
`requireSession()` i zod na svakoj. Brisanje koristi postojeći `deleteChat` (provjeri da radi i
za `project` chat; sakriva, ne briše).

## 7. Adrese i stranice

| Adresa             | Ponašanje                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/chat`            | Bez parametara: preusmjeri na korisnikov zadnji chat bilo koje vrste. Bez ijednog chata: prazno stanje "Pick a project to start" s listom. `?q=` i `?new=1` rade kao danas (novi zahtjev). |
| `/chat/[id]`       | Učitaj chat; po `kind` prikaži `Chat` (intake, kao danas) ili `ProjectChat`.                                                                                                               |
| `/chat/p/[itemId]` | Provjera `canSeeProject` (404 inače). Bez `?new=1`: korisnikov zadnji chat tog projekta, ili prazan novi. S `?new=1`: prazan novi.                                                         |

Prazan novi chat se ne upisuje u bazu dok ne stigne prva poruka; poslije prve poruke adresa
postaje `/chat/<chatId>` (`router.replace`), kao što intake chat već radi.

## 8. UI

Izgled prati postojeći chat: isti razmaci, fontovi, animacije (`motion/react` je već tu).

### Lista: `chat-sidebar.tsx`

- Ulaz više nije `chats: ChatListItem[]`, nego `{ nodes: ProjectNode[], intake: ChatListItem[] }`
  i `active: { chatId?, itemId? }`. Koriste je i `Chat` i `ProjectChat`.
- Širina na desktopu s `w-52` na `w-72`; `ChatSidebarSpacer` prati.
- Redoslijed: dugme "New request" (`/chat?new=1`), pretraga, "My projects", "All projects"
  (samo kad nije prazno), "New requests".
- Red projekta: tačka u boji faze (`production` plava, `waiting_on_you` narandžasta, `review`
  ljubičasta, `on_hold` siva, `delivered` zelena, `planning` svijetlo siva), ime u jednom redu
  s `truncate` i `title`, rok kratko ("Dec 18"). Link na `/chat/p/<itemId>`.
- Folder (dva ili više chatova): strelica, otvara se i zatvara; otvoren je kad je aktivan chat u
  njemu. Ispod su chatovi: naslov i vrijeme (`when` već postoji). Klik na ime foldera otvara
  zadnji chat.
- Završen projekat: prigušen, s oznakom "Delivered".
- Na redu chata, na hover: preimenuj i obriši (potvrda kao danas).
- Pretraga filtrira projekte po imenu i chatove po naslovu; pogodak u chatu otvara njegov folder.
- "All projects" može imati stotine redova: prikaži prvih 30 i "Show all (N)".
- Mobilna ladica (`MobileChats`) dobija isto stablo.
- Pristupačnost: folder je dugme s `aria-expanded`; aktivan red ima `aria-current`.

### Chat projekta: novi `project-chat.tsx`

- Isti raspored kao `Chat`: lista lijevo, razgovor u sredini (`max-w-3xl`), polje dolje.
- Zaglavlje: ime projekta, značka statusa s boarda, "First draft" i "Final" datumi, ko je
  odgovoran, linkovi (Monday; Drive, Slack i zahtjev u Creative Hubu kad postoje, vidi
  `getRequestPlaces`) i dugme "New chat" (`/chat/p/<itemId>?new=1`).
- Prazno stanje: četiri prijedloga: "Where is this project?", "What is blocking it?", "What is
  due next?", "Summarize the Slack channel". Klik šalje pitanje.
- Poruke: izvezi `Formatted` iz `status-chat.tsx` i koristi ga, da linkovi i fajlovi izgledaju
  isto. Ne piši drugi prikaz.
- Slanje je optimistično: pitanje se pojavi odmah, zatim indikator čekanja, pa odgovor. Greška
  ide ispod polja, a tekst pitanja se vraća u polje.
- Polje za pitanje: uzmi `Composer` iz `chat.tsx` (izdvoji ga u zajednički fajl ako treba), bez
  glasovnog unosa ako ga je teško odvojiti.
- Završen projekat: traka "This project is delivered. You can still ask about it."

### Linkovi iz ostatka aplikacije

- `components/work/task-card.tsx`: link "Open in Chat" → `/chat/p/<id>`.
- `components/request/request-detail.tsx`: link "Chat about this project" kad zahtjev ima Monday
  item (uzmi id iz `getRequestPlaces` ili `operations`).

## 9. Redoslijed i provjere

| #   | Korak                                                                              | Gotovo kad                                             |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 1   | Migracija 0027                                                                     | lokalno prolazi, db testovi prolaze                    |
| 2   | Pravila u core s testovima                                                         | `pnpm --filter @creative-hub/core test` prolazi        |
| 3   | `syncBoard`, `freshBoard`                                                          | typecheck i postojeći testovi prolaze                  |
| 4   | `project-chats.ts`, `requestFactsFor`, filter `kind` u `chats.ts`, ruta za fajlove | typecheck prolazi                                      |
| 5   | Server akcije i stranice                                                           | typecheck prolazi                                      |
| 6   | Lista sa strane                                                                    | build prolazi; intake chat i dalje radi s novom listom |
| 7   | Chat projekta                                                                      | build prolazi                                          |
| 8   | Linkovi iz "My work" i sa stranice zahtjeva                                        | build prolazi                                          |
| 9   | Završne provjere                                                                   | sve ispod prolazi                                      |

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Prije kraja pročitaj svoj kod još jednom s ovim pitanjima:

- Može li employee, mijenjajući `itemId` ili `chatId` u adresi ili u pozivu akcije, doći do
  projekta ili chata koji ne smije vidjeti? Svaka stranica i svaka akcija mora proći kroz
  `canSeeProject` ili `getProjectChat`.
- Radi li intake chat tačno kao prije (novi chat s Home, nastavak starog, otvaranje forme,
  brisanje)?
- Šta se desi kad Monday ne odgovara: lista mora raditi iz snimka, a pitanje mora vratiti jasnu
  grešku, ne srušiti stranicu.
- Šta se desi pri prvom pokretanju, kad je `board_tasks` prazna?

Na kraju korisniku reci tačno šta je provjereno, a šta nije (preglednik i pravi Monday nisu), i
gdje si odstupio od ovog uputstva i zašto. Dopiši red "Stanje" na vrh `docs/PROJECT_CHAT_PLAN.md`.

## 10. Šta se ne radi

- Zajednički chatovi, dijeljenje chata, spominjanje ljudi.
- Pisanje na Monday, Slack ili Drive iz chata.
- Prenos starih razgovora iz `work_messages` i `status_messages`.
- Streaming odgovora (ni postojeći asistenti ga nemaju).
- Promjene u "My work" asistentu i asistentu na stranici zahtjeva, osim zajedničke funkcije za
  činjenice o zahtjevu.

## 11. Za produkciju (tek kad korisnik kaže)

- Migracije 0026 i 0027 na produkcijskoj bazi.
- `.github/workflows/jobs.yml` mora zvati i produkcijski `/api/jobs/run`, inače se snimak boarda
  osvježava samo kad neko otvori Chat.
