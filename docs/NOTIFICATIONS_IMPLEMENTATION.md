# Notifikacije u aplikaciji: uputstvo za implementaciju

Pisano 10. 12. 2026. za onoga ko implementira. Šta se gradi i zašto stoji u
`docs/NOTIFICATIONS_PLAN.md`; ovdje je kako. Sve ide u jednoj isporuci, rok je 11. 12. 2026.

Gdje se ova dva dokumenta razlikuju, vrijedi ovaj.

## 0. Pravila rada u ovom repou

- Odgovaraj korisniku na bosanskom. Tekst u aplikaciji i komentari u kodu su na engleskom.
- U radnom stablu već postoje necommitane izmjene u 6 fajlova (`intake-turn.ts`,
  `requests/prefill.ts`, `core/forms/intake*.ts`, `core/forms/prefill.ts`, `core/skus.ts`). Nisu
  dio ovog posla: ne diraj ih i ne vraćaj.
- Ne commitaj dok korisnik ne zatraži. Kad zatraži: direktno na `main`, git korisnik ostaje
  Vekaz Hadzic, bez `Co-Authored-By` i bez ikakve Claude atribucije.
- Ne pokreći Playwright ni provjere u pregledniku. UI provjerava korisnik na localhostu.
- Monday: samo čitanje. Ništa se ne piše, ne briše i ne arhivira.
- Produkcijska baza se ne migrira bez korisnikovog odobrenja. Lokalno slobodno.
- Bez novih zavisnosti. Sve potrebno već postoji (drizzle, zod, radix dropdown, sonner, lucide).
- Prije pisanja Next.js koda pogledaj relevantnu stranicu u `node_modules/next/dist/docs/`
  (Next 16.4; middleware je `proxy.ts`).
- Prati stil postojećeg koda: kratki JSDoc komentari koji kažu zašto, `import 'server-only'` u
  `apps/web/src/lib`, zod na ulazu svake server akcije, `getDb()` za bazu.

## 1. Kako je kod složen (ono što trebaš znati)

| Šta                                     | Gdje                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| Čista pravila, bez baze, s testovima    | `packages/core/src` (izvoz kroz `index.ts`)                                         |
| Drizzle shema, `casing: 'snake_case'`   | `packages/db/src/schema/*.ts` (izvoz kroz `index.ts`)                               |
| Migracije                               | `packages/db/migrations`, zadnja je `0025_work_messages`                            |
| Worker i čitanje Mondaya                | `packages/jobs/src`                                                                 |
| Send zahtjeva                           | `apps/web/src/lib/requests/mutations.ts`, `submitDraft`                             |
| Odobri / odbij                          | `apps/web/src/lib/approvals.ts`, `decideApproval`                                   |
| Worker: projekat postavljen / neuspjelo | `packages/jobs/src/index.ts`, oko linija 680–715                                    |
| Status tima s Mondaya                   | `packages/jobs/src/team-status-sync.ts`, `refreshTeamStatuses`                      |
| Pravila faza tima                       | `packages/core/src/team-status.ts`                                                  |
| Postojeći emailovi                      | `apps/web/src/lib/notify.ts`, pravila u `packages/core/src/forms/involved-email.ts` |
| Board tima i Monday korisnici           | `apps/web/src/lib/my-work.ts`, `packages/core/src/my-work.ts`                       |
| Uloge (admin / employee)                | `apps/web/src/lib/roles.ts`                                                         |
| Ko smije vidjeti zahtjev                | `apps/web/src/lib/requests/data.ts`, `visibleTo` i `getOwnRequest`                  |
| Header i layout                         | `apps/web/src/components/app/app-header.tsx`, `apps/web/src/app/(app)/layout.tsx`   |
| Uzor za panel                           | `apps/web/src/components/app/user-menu.tsx` (radix dropdown)                        |
| Uzor za server akciju                   | `apps/web/src/app/(app)/approvals/actions.ts`                                       |
| Pozadinski poziv svakih 5 min           | `apps/web/src/app/api/jobs/run/route.ts`, `.github/workflows/jobs.yml`              |

Činjenice koje mijenjaju dizajn:

- Status zahtjeva ne prelazi u `created`: worker upisuje događaj `project.created`. Konačan
  neuspjeh je kad `retry` bude `false` (osmi pokušaj).
- Monday statusi "For feedback" i "Requester review" daju fazu `waiting_on_you`. "Draft spreman"
  je dakle poseban slučaj te faze, ne druga faza.
- Stranicu `/requests/[id]` danas mogu otvoriti requester, onaj ko je poslao i vlasnik javnog
  linka. Osoba uključena u zahtjev ne može (vidi korak 6).
- `team_statuses.lastComment.author` je ime s Mondaya, ne email.
- Monday korisnik ima `email`; `loadWork` ga spaja s računom po emailu, a ako ne nađe, po
  tačnom i jedinom podudaranju imena.

## 2. Baza: migracija 0026

Novi fajl `packages/db/src/schema/notifications.ts`, izvezen iz `schema/index.ts`.

`notifications`

| Kolona           | Tip                              | Napomena                                         |
| ---------------- | -------------------------------- | ------------------------------------------------ |
| `id`             | `bigint` identity, PK            | kao `work_messages`; služi i kao kursor za listu |
| `recipientEmail` | `text` not null                  | uvijek mala slova                                |
| `requestId`      | `uuid` → `requests.id`, nullable | null za zadatke koji nisu iz Creative Huba       |
| `kind`           | `text` not null                  | jedna od vrsta iz koraka 3                       |
| `title`          | `text` not null                  |                                                  |
| `body`           | `text`                           |                                                  |
| `href`           | `text` not null                  | putanja u aplikaciji, pravi je samo server       |
| `actorEmail`     | `text`                           | null za sistem                                   |
| `data`           | `jsonb` not null default `{}`    | komentar approvera, status tima                  |
| `dedupeKey`      | `text` not null                  |                                                  |
| `readAt`         | `timestamptz`                    | null = nepročitano                               |
| `createdAt`      | `createdAt()`                    |                                                  |

- `unique(recipientEmail, dedupeKey)`
- indeks `(recipientEmail, id)`
- djelimični indeks `(recipientEmail)` gdje je `read_at is null`

`notification_prefs`: `email` text PK (mala slova), `off` `text[]` not null default `{}`,
`updatedAt`.

`work_assignments`: `mondayItemId` text, `personId` text, `itemName` text not null, `active`
boolean not null default true, `since` timestamptz not null default now; PK `(mondayItemId,
personId)`. Red se ne briše: kad osoba siđe sa zadatka, `active` postaje false; kad se vrati,
opet true s novim `since`, i to je nova dodjela.

Prekidač za cijelu aplikaciju ide u postojeću tabelu `settings`, ključ `notifications`,
vrijednost `{ "workAssigned": boolean }`. Bez reda vrijedi `true`.

Naredbe:

```sh
pnpm db:up
pnpm --filter @creative-hub/db db:generate --name notifications
pnpm --filter @creative-hub/db db:migrate
```

Provjeri da je nastao `0026_notifications.sql` sa snapshotom i unosom u `_journal.json`, i da
`packages/db/src/schema.test.ts` prolazi (ako nabraja tabele, dodaj nove).

## 3. Pravila: `packages/core/src/notifications.ts`

Čiste funkcije, izvezene iz `core/index.ts`, s testovima u `notifications.test.ts`.

### Vrste

```ts
export const NOTIFICATION_KINDS = [
  'request.sent',
  'approval.needed',
  'request.approved',
  'request.rejected',
  'project.created',
  'project.failed',
  'team.draft_ready',
  'team.waiting_on_you',
  'team.delivered',
  'team.on_hold',
  'team.cancelled',
  'team.comment',
  'work.assigned',
] as const;
```

Uz to `NOTIFICATION_META: Record<NotificationKind, { group, label, description, tone }>` za
stranicu s postavkama i izgled: `group` je `'requests' | 'approvals' | 'work' | 'admin'`, `tone`
je `'neutral' | 'success' | 'danger' | 'attention'`.

### Ko dobija šta, tekst, cilj i ključ

`{title}` je naslov zahtjeva, ili "Creative request" kad ga nema.

| Vrsta                 | Primaoci                       | Naslov                               | Tekst                              | `href`           | `dedupeKey`                       |
| --------------------- | ------------------------------ | ------------------------------------ | ---------------------------------- | ---------------- | --------------------------------- |
| `request.sent`        | osoba uključena, vlasnik linka | `{requester} sent a request`         | `{title}`                          | `/requests/{id}` | `request.sent`                    |
| `approval.needed`     | approveri                      | `Urgent request needs your approval` | `{title}, due in {n} working days` | `/approvals`     | `approval.needed`                 |
| `request.approved`    | requester, osoba uključena     | `Your request was approved`          | `{title}`                          | `/requests/{id}` | `request.approved:{briefVersion}` |
| `request.rejected`    | requester, osoba uključena     | `Your request was not approved`      | komentar approvera                 | `/requests/{id}` | `request.rejected:{briefVersion}` |
| `project.created`     | requester                      | `Your project is set up`             | `{projectNumber} · {title}`        | `/requests/{id}` | `project.created`                 |
| `project.failed`      | admini                         | `Project setup failed`               | `{title}`                          | `/requests/{id}` | `project.failed:{outboxJobId}`    |
| `team.draft_ready`    | requester, osoba uključena     | `Draft ready for your review`        | `{title}`                          | `/requests/{id}` | `team.draft_ready:{at}`           |
| `team.waiting_on_you` | requester                      | `The team is waiting on you`         | `{statusLabel} · {title}`          | `/requests/{id}` | `team.waiting_on_you:{at}`        |
| `team.delivered`      | requester, osoba uključena     | `Your project is delivered`          | `{title}`                          | `/requests/{id}` | `team.delivered:{at}`             |
| `team.on_hold`        | requester                      | `Your project is on hold`            | `{title}`                          | `/requests/{id}` | `team.on_hold:{at}`               |
| `team.cancelled`      | requester                      | `Your project was cancelled`         | `{title}`                          | `/requests/{id}` | `team.cancelled:{at}`             |
| `team.comment`        | requester                      | `{author} commented on {title}`      | prvih 160 znakova komentara        | `/requests/{id}` | `team.comment:{commentId}`        |
| `work.assigned`       | član tima                      | `You were assigned a task`           | ime zadatka                        | `/work`          | `work.assigned:{itemId}:{since}`  |

`{at}` je ISO vrijeme čitanja u kojem je promjena viđena. Dvostruki upis sprječava zaključavanje
reda u koraku 5, ne ovaj ključ.

Za osobu uključenu naslov ne smije reći "Your": koristi `{title} was approved`, `Draft ready for
review`, `{title} is delivered`. Najjednostavnije je da funkcija za tekst prima i ulogu primaoca.

### Funkcije

```ts
notificationsFor(event, audience): NotificationDraft[]
```

- `event`: unija po vrsti s onim što ta vrsta treba (komentar, broj projekta, `at`, ...).
- `audience`: `{ requesterEmail, involvedEmail, linkOwnerEmail, approverEmails, adminEmails,
actorEmail, requesterName, title, requestId }`.
- Pravila: mala slova, isti primalac samo jednom po događaju, `actorEmail` nikad nije primalac,
  `guest@public-link.local` nikad nije primalac.
- `approval.needed`: `approverEmails` je `URGENT_APPROVERS`, a kad je prazno, `adminEmails`. Kad
  su oba prazna, niko (badge "To approve" i dalje radi).

```ts
teamChanges(prev: TeamState | null, next: TeamState): TeamChange[]
```

- `TeamState`: `{ phase, statusLabel, lastCommentId }`.
- `prev === null` (prvo čitanje itema): vraća prazno. Tako stari zahtjevi pri puštanju ne
  zatrpaju ljude.
- Vrsta stanja: `draft_ready` ako `statusLabel` odgovara `DRAFT_READY` (izvezi taj regex iz
  `forms/involved-email.ts` i koristi isti); inače `waiting_on_you`, `delivered`, `on_hold` ili
  `cancelled` po fazi; inače ništa.
- Obavijest nastaje kad je vrsta novog stanja različita od vrste starog i nije prazna. Primjeri:
  production → "For feedback" daje `draft_ready`; "For feedback" → "Requester review" ne daje
  ništa; "Needs changes" → "For feedback" daje `draft_ready`; druga runda revizije opet daje.
- Komentar: `next.lastCommentId` postoji i različit je od `prev.lastCommentId` → `comment`.
  Preskoči kad je autor komentara isto ime kao requester (poređenje bez obzira na velika slova).

```ts
newAssignments(known, board): { added, returned, gone }
```

- `known`: redovi iz `work_assignments`; `board`: `{ itemId, itemName, personIds }[]`, gdje su
  `personIds` iz `WorkTask.responsible`.
- `added`: par kojeg nema u `known`. `returned`: postoji s `active = false`. `gone`: aktivan, a
  više nije na boardu.

```ts
accountEmailFor(mondayUser, accounts): string | null
```

Isto pravilo kao u `loadWork`: po emailu, inače tačno i jedino podudaranje imena. Izvuci ga
ovdje i neka ga koristi i `my-work.ts`, da ne postoje dvije verzije.

Testovi moraju pokriti: primaoce za svaku vrstu, izostavljanje actora, spajanje istog primaoca,
gosta s javnog linka, sve gornje primjere za `teamChanges`, prvo čitanje, i sva tri ishoda
`newAssignments`.

## 4. Upis: `packages/jobs/src/notifications.ts`

Web već zavisi od `@creative-hub/jobs`, pa isti kod zovu i web i worker. Izvezi iz
`jobs/src/index.ts`.

```ts
writeNotifications(db, drafts: NotificationDraft[]): Promise<number>
```

- `db` je baza ili transakcija. Pogledaj kako `jobs/src/index.ts` tipizira `tx` i uradi isto.
- Učita `notification_prefs` za sve primaoce jednim upitom i izbaci vrste koje su isključili.
- Za `work.assigned` učita i `settings.notifications`; kad je `workAssigned === false`, ne upisuje
  ništa.
- `insert ... onConflictDoNothing` po `(recipientEmail, dedupeKey)`. Vraća broj upisanih.

```ts
requestAudience(db, requestId): Promise<Audience | null>
```

Učita zahtjev, brief verziju 1 i javni link: `requesterEmail`, ime requestera (`data.contact.name`
ili `users.name`), osobu uključenu (`involvedPerson(data.values[F.contact])`, treba samo email),
`publicLinks.createdByEmail`, naslov. Uzor je `requestFacts` u `apps/web/src/lib/notify.ts`.

```ts
adminEmails(db): Promise<string[]>
```

`ADMIN_EMAILS` iz okruženja plus `users.role = 'admin'`. Kad nema nijednog (svi se računaju kao
admini), vraća prazno: obavijest ne ide svima.

Test s pravom bazom (`createTempDb` iz `packages/db/src/testing/temp-db.ts`, uzor je
`packages/db/src/schema.test.ts`): isti `dedupeKey` dvaput daje jedan red, isključena vrsta se ne
upisuje, isključen `workAssigned` ne upisuje nikome.

## 5. Mjesta upisa

### Send: `submitDraft` u `apps/web/src/lib/requests/mutations.ts`

Unutar postojeće transakcije, poslije upisa u `events`:

- uvijek `request.sent`
- kad je `urgent`: `approval.needed` s `notice.workingDays`

`actorEmail` je onaj iz funkcije. Requester je `opts.requesterEmail ?? request.requesterEmail`.
`requestAudience` čita brief verziju 1, koja je upisana ranije u istoj transakciji, pa ga zovi s
`tx`.

### Odluka: `decideApproval` u `apps/web/src/lib/approvals.ts`

Unutar transakcije, samo kad je red stvarno promijenjen (`r` postoji): `request.approved` ili
`request.rejected`, `actorEmail = approverEmail`, komentar u `body` i `data.comment`.

### Worker: `packages/jobs/src/index.ts`

- U transakciji koja upisuje `project.created` događaj: obavijest `project.created` s brojem
  projekta.
- U `catch` grani, samo kad je `retry === false`: `project.failed` adminima, ključ po `job.id`.
  Greška pri upisu obavijesti ne smije prekinuti obradu posla: `try/catch` s logom.

### Status tima: `refreshTeamStatuses` u `packages/jobs/src/team-status-sync.ts`

Danas je upis jedan `insert ... onConflictDoUpdate` po zahtjevu. Zamijeni ga transakcijom:

1. `select phase, statusLabel, lastComment from team_statuses where requestId = ? for update`
2. `changes = teamChanges(prev, next)`
3. postojeći upsert
4. kad `changes` nije prazno: `requestAudience`, `notificationsFor`, `writeNotifications`, sve s
   `tx`

Zaključavanje reda je ono što sprječava dvije obavijesti kad dva čitanja idu u isto vrijeme
(stranica i pozadinski poziv). Kad reda još nema, `prev` je null i obavijesti nema, pa utrka
nije bitna.

Ova funkcija se zove i kad neko otvori stranicu (`freshTeamStatus`), pa obavijesti nastaju i tim
putem. To je u redu.

### Dodjele zadataka: novi `packages/jobs/src/work-assignment-sync.ts`

```ts
syncWorkAssignments(db, boardId): Promise<{ notified: number }>
```

1. Ako je `settings.notifications.workAssigned === false`, izađi odmah (ne čitaj Monday).
2. `readMondayWork(boardId)` i `toWorkTask`; uzmi zadatke koji nisu `taskDone`.
3. Učitaj `work_assignments`. **Ako je tabela prazna, ovo je prvo čitanje: upiši sve parove kao
   aktivne i izađi bez obavijesti.**
4. `newAssignments(known, board)`: upiši `added`, vrati `returned` na `active = true` s novim
   `since`, postavi `gone` na `active = false`.
5. Za `added` i `returned`: `listMondayUsers()`, učitaj `users` (ime, email), `accountEmailFor`
   → primalac. Ko nema račun, preskače se. Zatim `writeNotifications`.

Ako čitanje boarda baci grešku, ne mijenjaj ništa: neuspjelo čitanje ne smije sve označiti kao
`gone`. `boardId` dolazi iz `workBoardId()`; premjesti tu funkciju u `packages/jobs` ili je
proslijedi kao argument iz weba.

### Pozadinski poziv: `apps/web/src/app/api/jobs/run/route.ts`

Poslije `processDueJobs`, dva nova koraka, svaki u svom `try/catch` s logom, tako da greška u
jednom ne sruši drugi ni odgovor:

1. `syncActiveTeamStatuses()`: do 100 zahtjeva koji imaju uspješnu operaciju `monday.item` i čija
   faza nije `delivered` ni `cancelled` (ili još nemaju red u `team_statuses`), najstariji
   `syncedAt` prvi, null prije svih. Zatim `refreshTeamStatuses(db, ids)` i postojeći
   `notifyFromTeamStatus(ids)`, da i emailovi prestanu zavisiti od otvaranja stranice.
2. `syncWorkAssignments`, kad je `workOn()`.

Vrijeme: `curl` u `jobs.yml` čeka najviše 90 sekundi. Postavi `maxDuration = 90`, budžet za
`processDueJobs` spusti na 35 s, a korak 2 preskoči ako je od početka prošlo više od 60 s. Odgovor
neka vrati i šta je urađeno: `{ processed, teamRead, assigned }`.

## 6. Ko smije otvoriti zahtjev iz obavijesti

Osoba uključena dobija obavijest s linkom na `/requests/{id}`, a `getOwnRequest` joj danas vraća 404. U `apps/web/src/lib/requests/data.ts` proširi **samo `getOwnRequest`**, ne `visibleTo`
(`visibleTo` puni i listu "My requests", a ona se ne smije mijenjati): zahtjev se vidi i kad za
taj email i taj zahtjev postoji red u `notifications`.

Provjeri onda šta ta osoba može na stranici: pregled da, izmjene ne. Prođi akcije u
`apps/web/src/app/(app)/requests/actions.ts` koje koriste `getOwnRequest` i potvrdi da nijedna ne
dopušta izmjenu poslanog zahtjeva. Ako neka dopušta, ta akcija mora ostati na starom pravilu
(izdvoji staro pravilo kao zasebnu funkciju).

Isto provjeri za admina i `project.failed`: ako admin ne može otvoriti tuđi zahtjev, novo pravilo
ga već pokriva, jer i on ima red u `notifications`.

## 7. Čitanje: `apps/web/src/lib/notifications.ts`

`import 'server-only'`. Svaka funkcija prima email iz sesije i filtrira po njemu.

- `unreadCount(email)`
- `listNotifications(email, { limit = 20, before?, unreadOnly? })`, poredak po `id` silazno,
  `before` je `id` kursor
- `markRead(email, id)`: `where id = ? and recipientEmail = ? and readAt is null`
- `markAllRead(email)`
- `getPrefs(email)` → `{ off: NotificationKind[] }`
- `setPrefs(email, off)`: upsert; nepoznate vrste se odbacuju
- `teamAssignmentNotificationsOn()` i `setTeamAssignmentNotifications(on, byEmail)` nad
  `settings`

`GET apps/web/src/app/api/notifications/route.ts`: `getSession()`, bez sesije 401; vraća
`{ unread, items }` sa zadnjih 20. `Cache-Control: no-store`.

Server akcije u `apps/web/src/app/(app)/notifications/actions.ts`, sve s `requireSession()` i
zod validacijom: `markNotificationRead(id)`, `markAllNotificationsRead()`,
`saveNotificationPrefs(off)`, `setTeamAssignmentNotifications(on)` (ova s `requireAdmin()`).
Poslije izmjene `revalidatePath('/', 'layout')`.

## 8. UI

Izgled prati ostatak aplikacije: čisto, mirno, kao `user-menu.tsx` (`rounded-2xl`,
`shadow-(--shadow-float)`, `ring-1 ring-black/5`). Radi i u tamnoj temi.

### Zvonce: `apps/web/src/components/app/notification-bell.tsx` (client)

- U `AppHeader`, lijevo od `UserMenu`, vidljivo na svim širinama. Dugme 36 px, ikona `Bell`,
  `aria-label="Notifications, 3 unread"`.
- Broj nepročitanih u crvenom kružiću gore desno; iznad 9 piše "9+".
- Početne vrijednosti (`unread`, `items`) dolaze iz `(app)/layout.tsx`. U layoutu su sada tri
  `await` jedan za drugim: stavi ih zajedno s novim u jedan `Promise.all`.
- Osvježavanje: `fetch('/api/notifications')` svakih 60 s dok je tab vidljiv, i odmah na
  `visibilitychange` kad postane vidljiv. Bez intervala dok je tab skriven.
- Toast: kad osvježavanje donese obavijest s `id` većim od najvećeg dosad viđenog, pokaži
  `toast` (sonner) s naslovom i akcijom "View". Ne pri prvom učitavanju, i najviše 3 odjednom.

### Panel (radix `DropdownMenu`, širina oko 380 px, na mobitelu skoro puna širina)

- Zaglavlje: "Notifications", desno "Mark all as read" (samo kad ima nepročitanih) i zupčanik
  koji vodi na postavke.
- Lista: zadnjih 20, grupe "Today" i "Earlier". Red: ikona u obojenom krugu po `tone`, naslov
  (podebljan kad je nepročitano), tekst u jednom redu s `truncate`, relativno vrijeme, plava
  tačka za nepročitano. Za relativno vrijeme prvo potraži postojeću funkciju u komponentama
  zahtjeva (`request-card.tsx`), ne piši drugu.
- Klik na red: označi pročitanim (optimistično, bez čekanja) i idi na `href`.
- Dno: "See all" → `/notifications`.
- Prazno: "You're all caught up".

### `/notifications` (`apps/web/src/app/(app)/notifications/page.tsx`)

Server komponenta. Kartice "All" i "Unread" kroz `?filter=unread`, isti redovi kao u panelu,
"Load more" kao link s `?before={id}`. Naslov stranice "Notifications", desno "Mark all as read"
i link "Settings".

### `/notifications/settings`

- Grupe "My requests", "Approvals", "My work" iz `NOTIFICATION_META`, u svakoj red po vrsti:
  `label`, `description` i prekidač. Grupa "Admin" (`project.failed`) samo adminima.
- Prekidač nema gotovu komponentu: napravi mali `components/ui/switch.tsx` kao
  `<button role="switch" aria-checked>` s tastaturom i fokus prstenom, bez nove biblioteke.
- Promjena se čuva odmah (optimistično, toast samo na grešku).
- Za admina, odvojena sekcija "For everyone" s prekidačem "Notify team members when a task is
  assigned to them".

### Korisnički meni

U `user-menu.tsx` dodaj stavku "Notification settings" → `/notifications/settings`.

## 9. Redoslijed i provjere

| #   | Korak                                                                | Gotovo kad                                                               |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Shema i migracija 0026                                               | migracija lokalno prolazi, `pnpm --filter @creative-hub/db test` prolazi |
| 2   | Pravila u core s testovima                                           | `pnpm --filter @creative-hub/core test` prolazi                          |
| 3   | `writeNotifications`, `requestAudience`, `adminEmails`, test s bazom | test prolazi                                                             |
| 4   | Upis na Send, odluku, worker                                         | typecheck prolazi; red nastaje u istoj transakciji                       |
| 5   | Status tima, dodjele, pozadinski poziv                               | typecheck i testovi prolaze                                              |
| 6   | Pristup zahtjevu iz obavijesti                                       | pregledane sve akcije koje koriste `getOwnRequest`                       |
| 7   | Čitanje, API ruta, akcije                                            | typecheck prolazi                                                        |
| 8   | Zvonce, panel, lista, postavke, meni                                 | build prolazi                                                            |
| 9   | Završne provjere                                                     | sve ispod prolazi                                                        |

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Na kraju korisniku reci tačno šta je provjereno, a šta nije. Monday koraci (status tima, dodjele)
se bez pravog Monday tokena ne mogu isprobati lokalno: reci to otvoreno. Ažuriraj i red "Stanje"
na vrhu `docs/NOTIFICATIONS_PLAN.md`.

## 10. Šta se ne radi

- Emailovi ostaju isti, s istim primaocima. Nema novih emailova ni izbora "javi mi i emailom".
- Nema WebSocketa ni SSE: osvježavanje na 60 sekundi je dovoljno.
- Nema obavijesti za prošle događaje.
- Ništa se ne briše, ni obavijesti ni dodjele.

## 11. Za produkciju (uradi tek kad korisnik kaže)

- Migracija 0026 na produkcijskoj bazi.
- `.github/workflows/jobs.yml` zove `JOBS_URL`, koji je staging. Da obavijesti s Mondaya stižu i
  na produkciji, raspored mora zvati i produkcijski `/api/jobs/run`.
