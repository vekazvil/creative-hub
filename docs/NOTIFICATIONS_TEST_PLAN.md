# Notifikacije: plan testiranja na localhostu

Pisano 10. 12. 2026. Testira se ručno, u pregledniku. Svaki test ima korake i šta treba vidjeti.
Pored svakog upiši ✅ ili ❌ i kratko šta nije valjalo.

## 0. Priprema (jednom)

### Okruženje

U root `.env` dodaj:

```sh
# Da možeš ručno pokrenuti pozadinski poziv (inače ga zove GitHub Actions svakih 5 min).
CRON_SECRET=local-test
# Dodjele zadataka čitaju ovaj board. Bez njega se čita pravi Master Board, a na njemu ne
# testiramo. Stavi ID sandbox boarda iz VH_Sandbox (isti kao MONDAY_BOARD_ID).
MONDAY_WORK_BOARD_ID=<id sandbox boarda>
```

Zatim:

```sh
pnpm db:up
pnpm --filter @creative-hub/db db:migrate   # 0026 je već primijenjena, ovo samo potvrđuje
pnpm dev
```

**Pažnja:** `RESEND_API_KEY` je postavljen lokalno, pa postojeći emailovi stvarno odlaze. Koristi
samo svoje adrese za testne račune.

### Tri testna računa

| Uloga                   | Ko je                                     | Kako                    |
| ----------------------- | ----------------------------------------- | ----------------------- |
| **A, requester**        | šalje zahtjeve                            | običan račun (employee) |
| **B, osoba uključena**  | imenovan u zahtjevu kao "person involved" | običan račun            |
| **C, admin / approver** | odobrava hitne zahtjeve                   | email u `ADMIN_EMAILS`  |

`URGENT_APPROVERS` lokalno nije postavljen, pa hitne zahtjeve odobravaju admini, tj. C.

Najlakše je imati tri prozora: običan, privatni (incognito) i drugi preglednik ili profil. Tako
su sva tri računa prijavljena u isto vrijeme.

### Pomoćne naredbe

Pozadinski poziv (čita Monday i radi poslove iz outboxa):

```sh
curl -s -H "Authorization: Bearer local-test" http://localhost:3000/api/jobs/run
```

Odgovor je `{"processed":…,"teamRead":…,"assigned":…}`.

Pogled u bazu:

```sh
docker compose exec postgres psql -U creative_hub -c "
  select id, recipient_email, kind, title, read_at is not null as read, created_at
  from notifications order by id desc limit 20;"
```

## 1. Zvonce i prazno stanje

1. Prijavi se kao A.
2. U headeru, lijevo od avatara, je zvonce bez broja.
3. Klik: panel "Notifications" s porukom "You're all caught up" i linkom "See all".
4. Suzi prozor na širinu mobitela: zvonce je i dalje vidljivo, panel stane na ekran.

## 2. Zahtjev poslan

1. Kao A napravi običan zahtjev (rok duži od 5 radnih dana). Kao "person involved" izaberi B.
2. Pošalji ga.
3. **A:** nema obavijesti "sent a request" (ne javljamo ti ono što si sam uradio).
4. **B** (tab otvoren i vidljiv): u roku od 60 sekundi broj 1 na zvoncu i toast "A sent a
   request" s dugmetom "View".
5. B klikne obavijest: otvori se zahtjev, plava tačka nestane, broj padne na 0.
6. **B ne može ništa mijenjati** na zahtjevu, samo gleda. U "My requests" kod B tog zahtjeva nema.

## 3. Projekat postavljen

Poslije Send-a worker pravi broj projekta, Monday item na sandboxu i Drive folder.

1. Pokreni `curl` iz pripreme (ili sačekaj nekoliko sekundi, worker kreće sam poslije Send-a).
2. **A:** obavijest "Your project is set up" s brojem projekta.

Ako Drive ili Slack lokalno nisu podešeni, posao pada i ponavlja se, pa ove obavijesti neće biti.
To nije greška obavijesti. Provjeri u bazi:

```sh
docker compose exec postgres psql -U creative_hub -c "
  select kind, status, attempts, last_error from outbox order by created_at desc limit 5;"
```

## 4. Hitan zahtjev: čeka odobrenje, odobren

1. Kao A pošalji zahtjev s rokom kraćim od 5 radnih dana. Kao "person involved" opet B.
2. **C:** obavijest "Urgent request needs your approval" s brojem radnih dana. Klik vodi na
   `/approvals`.
3. **B:** "A sent a request".
4. C odobri zahtjev.
5. **A:** "Your request was approved".
6. **B:** "<naslov> was approved".
7. **C:** ništa o vlastitoj odluci.

## 5. Hitan zahtjev: odbijen

1. Kao A pošalji još jedan hitan zahtjev.
2. C ga odbije s komentarom, npr. "Need at least 5 working days".
3. **A:** "Your request was not approved", ispod komentar.
4. **B:** "<naslov> was not approved" s istim komentarom.
5. Klik vodi na zahtjev.

## 6. Pročitano, sve pročitano, stranica s listom

1. Kao B (ima bar 3 obavijesti) otvori panel: nepročitane su podebljane i imaju plavu tačku,
   grupisane su u "Today" / "Earlier".
2. "Mark all as read": tačke nestanu, broj na zvoncu nestane.
3. "See all": stranica `/notifications`, kartice "All" i "Unread".
4. "Unread" je prazna: "Nothing unread."
5. Napravi novu obavijest za B (npr. novi zahtjev od A), pa na `/notifications` klikni red: otvori
   se zahtjev i red je pročitan i u zvoncu.
6. Ctrl/Cmd + klik na red otvara zahtjev u novom tabu.

## 7. Postavke

1. Kao A: meni na avataru, "Notification settings" (ili zupčanik u panelu).
2. Grupe "My requests", "Approvals", "My work", svaka vrsta ima opis i prekidač, sve uključeno.
3. A **nema** grupe "Admin" ni sekcije "For everyone".
4. A isključi "Approved". Osvježi stranicu: prekidač ostaje isključen.
5. Ponovi test 4 (hitan zahtjev, C odobri).
6. **A:** ništa. **B:** i dalje dobija "was approved".
7. A ponovo uključi "Approved".
8. Kao C: vidi i grupu "Admin" ("Project setup failed") i sekciju "For everyone" s prekidačem
   "Notify team members when a task is assigned to them".

## 8. Postavljanje projekta nije uspjelo (admini)

Pravi neuspjeh se teško izazove, pa ga simuliramo nepoznatim poslom koji je već iskoristio sve
pokušaje. Uzmi ID nekog poslanog zahtjeva:

```sh
docker compose exec postgres psql -U creative_hub -c "
  insert into outbox (request_id, kind, attempts)
  select id, 'test.fail', 7 from requests where status <> 'draft' order by submitted_at desc limit 1;"
curl -s -H "Authorization: Bearer local-test" http://localhost:3000/api/jobs/run
```

1. **C:** "Project setup failed" s naslovom zahtjeva. Klik otvara zahtjev, iako C nije requester.
2. **A i B:** ništa.

## 9. Monday: status tima i komentari

Ovo radi samo sa zahtjevom koji ima Monday item na sandbox boardu (test 3 je uspio).

**Važno:** prvo čitanje itema samo zapamti stanje, bez obavijesti. Monday se ne čita ponovo dok
ne prođe 5 minuta od zadnjeg čitanja. Da ne čekaš, prije svakog `curl` vrati vrijeme čitanja
unazad:

```sh
docker compose exec postgres psql -U creative_hub -c "
  update team_statuses set synced_at = now() - interval '10 minutes';"
```

Na Mondayu samo mijenjaš status i pišeš komentare na **sandbox** itemu. Ništa ne briši.

| #   | Na Mondayu (sandbox item)      | Onda                  | Očekivano                                                             |
| --- | ------------------------------ | --------------------- | --------------------------------------------------------------------- |
| 9.1 | ništa                          | vrati vrijeme, `curl` | nema obavijesti (prvo čitanje), `teamRead` ≥ 1                        |
| 9.2 | status "For feedback"          | vrati vrijeme, `curl` | **A:** "Draft ready for your review"; **B:** "Draft ready for review" |
| 9.3 | ništa                          | vrati vrijeme, `curl` | ništa novo (nema duplikata)                                           |
| 9.4 | status "Requester review"      | vrati vrijeme, `curl` | ništa (i dalje je draft za pregled)                                   |
| 9.5 | status "Needs changes"         | vrati vrijeme, `curl` | **A:** "The team is waiting on you", ispod "Needs changes · naslov"   |
| 9.6 | status "For feedback"          | vrati vrijeme, `curl` | **A i B:** novi "Draft ready" (druga runda revizije)                  |
| 9.7 | komentar kao neko drugi (ne A) | vrati vrijeme, `curl` | **A:** "<ime> commented on <naslov>", ispod početak komentara         |
| 9.8 | status "On hold"               | vrati vrijeme, `curl` | **A:** "Your project is on hold"                                      |
| 9.9 | status "Done"                  | vrati vrijeme, `curl` | **A:** "Your project is delivered"; **B:** "<naslov> is delivered"    |

Isto mora raditi i bez `curl`: kad A otvori "My requests", status se pročita i obavijest nastane
(ako je prošlo 5 minuta od zadnjeg čitanja).

### Zaštita od starih obavijesti

```sh
docker compose exec postgres psql -U creative_hub -c "
  update team_statuses set synced_at = now() - interval '2 days';"
```

Na Mondayu promijeni status jednog itema, pa `curl`. Očekivano: **nema** obavijesti, jer je
zapamćeno stanje starije od 24 sata.

## 10. Monday: dodjela zadatka

Treba `MONDAY_WORK_BOARD_ID` na sandbox board i račun čiji email ima i neki korisnik na Mondayu
(npr. tvoj).

| #    | Na Mondayu (sandbox board)                                         | Onda   | Očekivano                                                                     |
| ---- | ------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------- |
| 10.1 | ništa                                                              | `curl` | prvo čitanje: `assigned` 0, nema obavijesti                                   |
| 10.2 | dodaj sebe u "🙋 Responsible" na nekom otvorenom itemu             | `curl` | tvoj račun: "You were assigned a task", ispod ime itema; klik vodi na `/work` |
| 10.3 | ništa                                                              | `curl` | ništa novo                                                                    |
| 10.4 | skini sebe s itema, `curl`, pa se vrati                            | `curl` | nova obavijest (nova dodjela)                                                 |
| 10.5 | kao C isključi "Notify team members…", pa dodaj sebe na drugi item | `curl` | nema obavijesti                                                               |
| 10.6 | kao C ponovo uključi prekidač, ništa ne mijenjaj                   | `curl` | nema vala obavijesti za 10.5                                                  |

Provjera u bazi:

```sh
docker compose exec postgres psql -U creative_hub -c "
  select monday_item_id, person_id, item_name, active, since from work_assignments
  order by since desc limit 10;"
```

## 11. Izgled

Za svaku stranicu (zvonce i panel, `/notifications`, `/notifications/settings`):

1. Svijetla i tamna tema: tekst se čita, boje ikona odgovaraju (odobreno zeleno, odbijeno crveno,
   čeka na tebe narandžasto).
2. Mobilna širina: ništa ne izlazi iz ekrana, prekidači se lako klikću.
3. Tastatura: Tab dolazi do zvonca, Enter otvara panel, strelice idu kroz obavijesti, Space mijenja
   prekidač u postavkama.
4. Broj iznad 9 piše "9+" (napravi 10 obavijesti, npr. 10 zahtjeva koji imenuju B).

## 12. Osvježavanje

1. B ima otvorenu aplikaciju i prebaci se na drugi tab.
2. A pošalje zahtjev koji imenuje B.
3. B se vrati na tab: broj i toast se pojave odmah, ne za minutu.
4. B ostavi tab otvoren i vidljiv, A pošalje još jedan: toast u roku od 60 sekundi, bez
   osvježavanja stranice.

## Kad nešto ne valja

Zapiši broj testa, račun (A, B ili C), šta si očekivao i šta se desilo. Ako se tiče Mondaya,
dodaj i odgovor `curl`-a i rezultat ovog upita:

```sh
docker compose exec postgres psql -U creative_hub -c "
  select request_id, phase, status_label, synced_at from team_statuses order by synced_at desc limit 5;"
```
