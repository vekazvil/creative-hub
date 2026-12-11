# Notifikacije u aplikaciji: plan

Stanje: 10. 12. 2026., napravljeno po `docs/NOTIFICATIONS_IMPLEMENTATION.md`, necommitano.
Provjere prolaze: typecheck, lint, prettier, testovi (core 207, jobs 10, db 9, connectors 21,
web 8), produkcijski build. Migracija `0026_notifications` primijenjena lokalno. Nije viđeno u
pregledniku; Monday koraci (status tima, dodjele) nisu isprobani na pravom Mondayu.

## Cilj

Kad se na zahtjevu ili zadatku nešto desi, osoba vezana za njega to vidi u aplikaciji: zvonce u
headeru s brojem nepročitanih, lista obavijesti, klik vodi na pravo mjesto. Svako sam bira koje
vrste obavijesti želi.

## Šta već postoji

- **Emailovi** (`apps/web/src/lib/notify.ts`): "sent", "draft ready" i "approved" za osobu
  uključenu u zahtjev, "approval needed" za approvere. Svaki ide jednom po zahtjevu.
- **Badge "To approve"** u headeru.
- **Tabela `events`**: poslovni log, append-only.
- **Status tima s Mondaya** (`team_statuses`): čita se samo kad neko otvori stranicu sa
  zahtjevima, ne u pozadini.
- **My work**: čita cijeli board tima i zna koji Monday korisnik ima koji email.

Čega nema: mjesto u aplikaciji gdje korisnik vidi šta se promijenilo. Requester danas ne dobija
ništa kad mu se hitan zahtjev odobri ili odbije.

## Vrste obavijesti

| Vrsta (`kind`)        | Kad nastaje                                                    | Ko dobija                                                              | Vodi na      |
| --------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------ |
| `request.sent`        | Send                                                           | osoba uključena; vlasnik javnog linka ako je zahtjev došao preko linka | zahtjev      |
| `approval.needed`     | Send hitnog zahtjeva                                           | approveri (`URGENT_APPROVERS`; ako je prazno, admini)                  | `/approvals` |
| `request.approved`    | approver odobri                                                | requester, osoba uključena                                             | zahtjev      |
| `request.rejected`    | approver odbije, s komentarom                                  | requester, osoba uključena                                             | zahtjev      |
| `project.created`     | worker postavi projekat (broj, Monday, Drive)                  | requester                                                              | zahtjev      |
| `project.failed`      | postavljanje konačno ne uspije (bez novih pokušaja)            | admini                                                                 | zahtjev      |
| `team.draft_ready`    | Monday status "For feedback" / "Requester review"              | requester, osoba uključena                                             | zahtjev      |
| `team.waiting_on_you` | Monday faza `waiting_on_you` ("Missing info", "Needs changes") | requester                                                              | zahtjev      |
| `team.delivered`      | Monday faza `delivered`                                        | requester, osoba uključena                                             | zahtjev      |
| `team.on_hold`        | Monday faza `on_hold`                                          | requester                                                              | zahtjev      |
| `team.cancelled`      | Monday faza `cancelled`                                        | requester                                                              | zahtjev      |
| `team.comment`        | novi komentar osobe na Monday itemu                            | requester                                                              | zahtjev      |
| `work.assigned`       | član tima dobije zadatak na boardu ("🙋 Responsible")          | taj član tima                                                          | `/work`      |

Pravila:

- Niko ne dobija obavijest o onome što je sam uradio.
- Primalac je email adresa, ne korisnički ID. Zahtjevi se već vode po `requesterEmail`, a osoba
  uključena ne mora još imati račun: obavijesti je čekaju kad se registruje.
- Gosti s javnog linka nemaju račun, pa ne dobijaju obavijesti u aplikaciji. Za njih ostaju
  email i `/track`.
- Svaka runda revizije dobija svoju obavijest (emailovi danas idu samo jednom po zahtjevu).
- Pri puštanju se ne prave obavijesti za prošle događaje: lista kreće prazna.

## Postavke

**Lične** (`/notifications/settings`, link iz panela i iz korisničkog menija): prekidač za svaku
vrstu, grupisano u "My requests", "Approvals" i "My work". Sve je uključeno dok korisnik ne
isključi. Isključena vrsta se za tog korisnika uopšte ne upisuje.

**Za cijelu aplikaciju** (samo admin, na istoj stranici): prekidač "Notify team members when a
task is assigned to them". Dok je isključen, `work.assigned` ne nastaje ni za koga. Tako se
odluka o članovima tima može promijeniti bez nove isporuke. Početno: uključeno.

## Tehnički dizajn

### Baza (migracija 0026)

`notifications`

- `id`, `recipientEmail` (mala slova), `requestId` (null za zadatke koji nisu iz Creative Huba)
- `kind`, `title`, `body`, `href`, `actorEmail` (null za sistem), `data` (jsonb)
- `dedupeKey`, jedinstven uz `recipientEmail`: ponovljen posao ne pravi drugu obavijest
- `readAt`, `createdAt`
- indeks `(recipientEmail, createdAt)` i djelimični indeks za nepročitane

`notification_prefs`: `email` (PK), `off` (lista isključenih vrsta), `updatedAt`.

`work_assignments`: `mondayItemId`, `personId`, `itemName`, `seenAt`; ključ `(mondayItemId,
personId)`. Pamti ko je na kojem zadatku, da se vidi ko je nov.

Prekidač za cijelu aplikaciju ide u postojeću tabelu `settings` (ključ `notifications`).

Ništa se ne briše: pročitane obavijesti ostaju, lista se učitava po stranicama.

### Pravila (`packages/core/src/notifications.ts`)

Čiste funkcije, bez baze, s testovima:

- `notificationsFor(event)`: iz događaja vraća obavijesti s primaocima, naslovom, tekstom i
  linkom. Izostavlja actora, spaja istog primaoca, poštuje isključene vrste.
- `teamChanges(prije, poslije)`: iz starog i novog stanja Monday itema vraća vrste koje su se
  desile (promjena faze, promjena statusa, novi komentar). Prvo čitanje itema ne daje ništa.
- `newAssignments(poznato, board)`: ko je nov na kojem zadatku.

Tekstovi su na engleskom, kao ostatak aplikacije, npr. "Your request was approved", "Draft ready
for your review", "Ana commented on Holiday banners".

### Upis (`packages/jobs/src/notifications.ts`)

Jedna funkcija `writeNotifications(tx, obavijesti)` koju zovu i web i worker: čita postavke
primalaca, upisuje s `onConflictDoNothing` po `dedupeKey`. Mjesta poziva:

| Mjesto                                             | Vrste                                  | Kako                                                         |
| -------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| `apps/web/src/lib/requests/mutations.ts` (Send)    | `request.sent`, `approval.needed`      | u istoj transakciji kao prelaz                               |
| `apps/web/src/lib/approvals.ts` (`decideApproval`) | `request.approved`, `request.rejected` | u istoj transakciji                                          |
| `packages/jobs/src/index.ts` (worker)              | `project.created`, `project.failed`    | uz postojeće `events` upise                                  |
| `packages/jobs/src/team-status-sync.ts`            | sve `team.*`                           | uz upis novog stanja, samo kad se stanje stvarno promijenilo |
| novi `packages/jobs/src/work-assignment-sync.ts`   | `work.assigned`                        | poredi board s `work_assignments`                            |

Kod Monday statusa upis stanja i provjera "je li se promijenilo" idu jednim upitom, pa dva
čitanja u isto vrijeme ne mogu napraviti dvije obavijesti.

### Monday u pozadini

Danas se status tima čita samo kad neko otvori stranicu. Za obavijesti to nije dovoljno: zvonce
bi se upalilo tek kad korisnik sam ode pogledati zahtjev. `/api/jobs/run` (GitHub Actions ga
zove svakih 5 minuta) zato dobija još dva koraka, unutar istog vremenskog ograničenja:

1. Status tima za aktivne zahtjeve (imaju Monday item, nisu isporučeni ni otkazani), najstarije
   čitanje prvo, najviše 100 po pozivu.
2. Board tima za dodjele zadataka. Prvo čitanje samo zapamti stanje, bez obavijesti.

Samo čitanje: na Monday se ništa ne piše i ništa ne briše. Usput, postojeći emailovi "draft
ready" i "approved" prestaju zavisiti od toga da neko otvori stranicu.

### Čitanje (`apps/web/src/lib/notifications.ts`)

`unreadCount`, `listNotifications` (po stranicama), `markRead`, `markAllRead`, `getPrefs`,
`setPrefs`. Svaki upit je vezan za email iz sesije, pa niko ne može čitati ni mijenjati tuđe.

`GET /api/notifications`: broj nepročitanih i zadnjih nekoliko, za osvježavanje zvonca.

### UI

- **Zvonce u headeru**, lijevo od korisničkog menija, s brojem nepročitanih. Vidljivo i na
  mobitelu.
- **Panel** na klik: zadnjih 20, grupisano Today / Earlier, nepročitane s plavom tačkom, ikona
  i boja po vrsti (odobreno zeleno, odbijeno crveno, čeka na tebe narandžasto), relativno
  vrijeme. Klik otvara cilj i označava pročitanim. "Mark all as read", "See all", zupčanik za
  postavke.
- **`/notifications`**: cijela lista, filter All / Unread, "Load more".
- **`/notifications/settings`**: prekidači po vrsti, i adminov prekidač za cijelu aplikaciju.
- **Osvježavanje**: broj dolazi s layoutom, zatim se provjerava svakih 60 sekundi i kad se tab
  vrati u fokus. Nova obavijest dok je aplikacija otvorena pokaže i toast (sonner već postoji).
- Prazno stanje: "You're all caught up".
- Badge "To approve" ostaje gdje jeste.
- Izgled prati ostatak aplikacije: čisto, mirne animacije, bez novih biblioteka.

## Redoslijed rada

1. Shema i migracija 0026 (tri tabele), lokalno primijenjena.
2. Pravila u core s testovima: primaoci, tekstovi, promjene statusa tima, nove dodjele.
3. `writeNotifications` i postavke (lične i za cijelu aplikaciju).
4. Upis na Send, odobreno / odbijeno, projekat postavljen / neuspjelo.
5. Upis iz Monday statusa, novi komentar, dodjele zadataka; dva nova koraka u `/api/jobs/run`.
6. Čitanje, API ruta i server akcije.
7. Zvonce, panel, stranica s listom, stranica s postavkama, toast.
8. Provjera: testovi, typecheck, lint, build. UI provjeravaš ti na localhostu.

## Šta svjesno ostaje kako jeste

- **Emailovi**: isti kao danas, isti primaoci. Ne dodajem nove emailove ni izbor "javi mi i
  emailom", jer bi to proširilo ko dobija poštu dan prije isporuke.

## Za produkciju

- Migracija 0026 na produkcijskoj bazi (treba tvoje odobrenje, kao i dosad).
- `.github/workflows/jobs.yml` zove `JOBS_URL`, koji je sada staging. Da obavijesti s Mondaya
  stižu i na produkciji, raspored mora zvati i produkcijski `/api/jobs/run`.
