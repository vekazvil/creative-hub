# Naborov feedback — stanje i plan razvoja

Izvor: „Nabor's feedback: alignment with V1–V3“ (6 tačaka). Stanje koda: `main` na `4b721bd`, 13. 12. 2026. Plan je pisan za onoga ko implementira; svaka faza se može isporučiti sama.

## 0. Urađeno 13. 12. 2026. (necommitano, bez odgovora klijenta)

Provjere prolaze: typecheck, lint, prettier, build, testovi (core 249, connectors 22, jobs 10,
db 9, web 8). Nije viđeno u pregledniku; email i Monday upis nisu isprobani na pravim servisima.
Migracija `0031_project_surveys` (lokalno primijenjena; produkcija je treba prije deploya).

- **Faza B, vanjski kontakti (tačka 1): gotovo.** Polje „Retailer or vendor contact“
  (`outside_contacts`, vrsta `contacts`) u sekciji „When and who“ za tipove gdje je vanjska
  strana uobičajena; nikad obavezno. Chat, asistent na formi i prefill ga pune kad osoba spomene
  kontakt, i prihvataju djelimičan („Mike, Walmart rep, email to follow“). Kontakt bez emaila i
  telefona postaje red „Follow-up“ u briefu i podstavka „Follow up: Get contact details for
  Mike (Walmart)“ odmah iza Kickoffa. Logika: `packages/core/src/forms/contacts.ts`.
  Nije urađeno: chat ne pita sam za kontakt (samo ga hvata kad se spomene).
- **Faza E, anketa (tačka 5): gotovo, ugašeno** (`CLOSE_SURVEY=true` pali). Kad board pokaže
  „delivered“ (u zadnjih 7 dana), requester dobije email s linkom `/s/<token>` (bez prijave i bez
  access keya); odgovor se čuva u `project_surveys`, upisuje kao komentar na Monday stavku
  (`createMondayUpdate`) i vidi na stranici za admina „Project feedback“ (`/project-feedback`):
  prosjeci, stopa odgovora, po mjesecu i po tipu, lista odgovora.
- **Faza A, dio (tačke 6 i 2): logika gotova, ugašeno** (`TAILORED_PLAN=true` pali).
  `assessComplexity` i `projectTasks` u core; složen zahtjev dobija podstavke Budget approval
  (Finance), Vendor specs and quote, Retailer specs, Legal review, Stakeholder approval.
  Jednostavan zahtjev ostaje isti i kad je upaljeno (test). **Čeka klijenta:** dodatni sloj
  odobrenja, ljudi za finansije i legal, konačna lista taskova i pragovi.

## 1. Stanje po tačkama

| #   | Tačka                             | Stanje           | Šta postoji                                                                                                                                                                            | Šta fali                                                                                                                 |
| --- | --------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | Kontakti vendora i retailera      | **Nije urađeno** | Samo interna „Person involved“ (`point_of_contact`), obavezan email; ime bez emaila se odbija (`cleanPersonAnswer`). Retailer je tekstualno polje u nekim tipovima                     | Vanjski kontakt (ime, firma, email, telefon), djelimičan kontakt, follow-up task                                         |
| 2   | Složeni projekti, teži workflow   | **Djelimično**   | Korak Review za neke tipove, legal odgovor ili kampanju (`processSteps`); PM agent pita budžet, claims, odobrenja (`pm-skills.ts`); odobrenje samo za hitne zahtjeve (< 5 radnih dana) | Ocjena složenosti, dodatni sloj odobrenja, automatsko uključivanje finansija, legala i stakeholdera                      |
| 3   | Pošalji sad, počni kasnije        | **Nije urađeno** | Suprotno: `submitDraft` blokira dok fali ijedno obavezno polje (`missingRequired`) i budžet pitanje PM agenta. Postoji čitanje Monday statusa „Missing Info“ kao „Waiting on you“      | Podjela polja, stanje „Waiting on info“ s listom, rok koji teče od kompletnih informacija                                |
| 4   | Emailovi agenta praćeni u Mondayu | **Djelimično**   | Resend pošiljalac, tri emaila osobi u kontekstu i reporteru, zapis `email.sent` u `events`, stranica Approvals                                                                         | Analiza nakon slanja, nacrt emaila, PM odobrenje emaila, prijem odgovora, upis u Monday (connector nema `create_update`) |
| 5   | Feedback na kraju                 | **Nije urađeno** | Prepoznavanje „delivered“ iz Mondaya (`teamPhase`, `involvedEmailsDue`). Postojeći „Feedback“ je prijava grešaka u aplikaciji, nije ovo                                                | Anketa, javna stranica, upis u Monday, dashboard                                                                         |
| 6   | Projekti, ne tiketi               | **Djelimično**   | Jedna stavka na Master Boardu sa podstavkama po tipu, prva je Kickoff (`monday-project.ts`, `process.ts`)                                                                              | Taskovi po složenosti, vendorima, odobrenjima i stakeholderima; podstavke nemaju vlasnika ni rok                         |

## 2. Pravila da se ništa ne pokvari

1. **Samo dodavanje.** Novi ključevi u `RequestFormData` su opcionalni; poslani zahtjevi
   (`brief_versions.data`) se ne mijenjaju i ponašaju se kao danas. Migracije od `0031`, samo
   nove tabele i nove nullable kolone.
2. **Bez nove vrijednosti u `request_status` enumu.** `RequestStatus` se koristi u desetinama
   mjesta (`STATUS_MEANING`, filteri, kartice, chat). „Waiting on info“ je posebna kolona
   (`requests.info_complete_at`) i izvedeno stanje, ne novi status.
3. **Prekidač za sve što piše van aplikacije**, env varijabla, ugašena po defaultu:
   `TAILORED_PLAN` (dodatne podstavke na Mondayu za složen zahtjev) i `CLOSE_SURVEY` (email s
   anketom). Ugašeno = ponašanje kao danas. Pali se prvo na stagingu sa sandbox boardom. Polje
   za vanjske kontakte nema prekidač: neobavezno je i prazno ne mijenja ništa.
4. **Čista logika u `packages/core` s testovima**, kao do sada; web i jobs je samo pozivaju.
5. **Monday: nikad brisanje** (`assertNotDestructive` ostaje). Nove mutacije su samo
   `create_update` i `change_multiple_column_values`, i to samo na stavkama koje je Creative Hub
   napravio. Novi koraci idu kroz `runStep`, pa se ponovljen posao ne duplira.
6. **Vanjski email nikad bez odobrenja PM-a** dok se prekidač `autoSendEmails` izričito ne upali.
7. Prije svake isporuke: typecheck, lint, testovi (core, jobs, db, web), build; zatim ručna
   provjera na stagingu sa stvarnim zahtjevom po tipu (jednostavan, složen, kampanja, javni link).

## 3. Faze

Redoslijed prati zavisnosti: 6 i 2 dijele isti model plana; 3 treba kontakt iz 1; 4 treba listu
iz 3; 5 je nezavisna.

### Faza A — plan projekta po mjeri (tačke 6 i 2)

**Core, nova datoteka `forms/complexity.ts`:** `assessComplexity(type, data)` vraća
`{ level: 'simple' | 'complex', signals: string[] }`. Signali, svaki iz onoga što brief već ima:
retailer naveden, vendor ili štampa, snimanje (photo, video), broj SKU-ova iznad praga (prijedlog
10), packaging, `type.budget` (nešto se proizvodi ili kupuje), kampanja, legal ili giveaway
odgovor. Složen = packaging, ili kampanja, ili dva i više signala. Pragovi u jednoj konstanti.

**Core, nova datoteka `forms/project-plan.ts`:** `projectPlan(type, data)` vraća listu taskova
`{ key, name, role, piece?, dueOffset? }`. Zamjenjuje `processPlan` kao izvor podstavki; za
jednostavan zahtjev vraća **tačno** današnje korake (test to čuva). Za složen dodaje:

- „Collect missing info“ (kad ima otvorenih stavki iz faze C) i „Follow up: <kontakt>“ (faza B),
- „Budget approval (Finance)“ kad se nešto proizvodi ili kupuje,
- „Legal review“ za claims, compliance, packaging, giveaway,
- „Vendor specs and quote“ kad je vendor u poslu, „Retailer specs“ kad je retailer,
- „Stakeholder approval“ (dodatni sloj prije Deployment),
- „Close and feedback“ na kraju (faza E).

**Ljudi za finansije i legal:** stranica People dobija uloge „Finance“ i „Legal“ (nova kolona
`approvers.roles text[]`). Kad je plan složen, te osobe se pozovu u Slack kanal i dobiju
notifikaciju; na Mondayu im se dodijeli njihova podstavka (samo ako je `MONDAY_ASSIGN_PEOPLE`).

**Dodatni sloj odobrenja:** složen zahtjev ide u `pending_approval` kao hitan danas (isti put,
ista stranica Approvals), s razlogom „complex“ pored „urgent“. `approvals.urgent` ostaje; dodaje
se `approvals.reason text`. Jednostavni zahtjevi prolaze kao i sada.

**Gdje se dira:** `monday-project.ts` (`processSubitems` čita `projectPlan`), `brief-doc.ts` i
`subitemsText` (isti izvor), `submitDraft` (razlog odobrenja), `createSlackChannelFor` (poziv
finansija i legala), My work (čita podstavke po imenu: provjeriti da nova imena ne kvare
prepoznavanje blokera u `my-work.ts`).

Trajanje: 2 do 3 dana. Migracija `0031_workflow` (`approvers.roles`, `approvals.reason`).

### Faza B — kontakti vendora i retailera (tačka 1)

- `RequestFormData.externalContacts?: { role: 'retailer' | 'vendor' | 'other'; name; company?;
email?; phone?; note? }[]`. Novo polje vrste `contacts` u sekciji „Dates and contact“,
  prikazano kad tip ili odgovori govore da je retailer ili vendor u poslu (isti signali kao
  složenost). Nije obavezno za slanje.
- Chat i asistent na formi: nova funkcija `cleanContactAnswer` prihvata djelimičan kontakt
  („Mike, Walmart rep, email to follow“ → ime Mike, firma Walmart, `note: 'email to follow'`).
  `cleanPersonAnswer` za internu osobu ostaje kakav jeste.
- Kontakt bez emaila i telefona = otvorena stavka „Get contact details for Mike (Walmart)“ u
  listi iz faze C i task u planu iz faze A. Ne blokira slanje.
- Brief (PDF, Doc, Slack poruka) dobija red „Outside contacts“.

Trajanje: 1,5 dan. Bez migracije (sve je u JSON-u briefa).

### Faza C — pošalji sad, počni kasnije (tačka 3)

- `FieldDef.needed?: 'send' | 'start'` (default `send` za obavezna polja, pa se stari tipovi ne
  mijenjaju dok se ne označe). **Za slanje:** naslov, brend, cilj, tip datuma i rok, requester,
  kontakt. **Za početak:** proizvodi i SKU-ovi, specifikacije tipa, fajlovi, budžet (PM pitanje
  o budžetu prestaje blokirati slanje i postaje stavka za početak).
- `missingRequired` dobija parametar `needed`; `submitDraft` blokira samo na `send`. Nova
  `startChecklist(type, mode, data)` u core vraća otvorene stavke za početak.
- Nove kolone: `requests.info_complete_at timestamptz null`, `requests.start_items jsonb`
  (stavke sa `doneAt`). Zahtjev poslan s otvorenim stavkama: projekat se pravi kao i sada, ali
  Monday status je „Missing Info“ (tu oznaku board već ima i aplikacija je već čita kao „Waiting
  on you“), lista ide u prvi update stavke i u Slack poruku, kartica i `/track` pokazuju
  „Waiting on info“ s listom i rečenicom da tim ne može početi dok ne stignu.
- Dopuna: vlasnik zahtjeva (ili gost preko `/track`) dopunjava stavke na stranici zahtjeva; svaka
  dopuna je nova verzija briefa (`brief_versions` verzija 2, 3…; verzija 1 se ne dira). Napomena:
  worker danas čita samo verziju 1; čitanje treba prebaciti na `currentBriefVersion` samo za nove
  korake.
- **Rok teče od kompletnih informacija:** pri slanju se zapamte rasponi u radnim danima (slanje →
  prvi draft, slanje → finalni fajlovi). Kad se zadnja stavka zatvori, upisuje se
  `info_complete_at`, datumi se pomjeraju za isti raspon (`addWorkingDays`), ažuriraju kolone
  zahtjeva i dvije datumske kolone na Mondayu (samo ako su još onakve kakve smo ih mi upisali),
  status ide na „Planning“, a requester i tim dobiju obavijest s novim datumima. Datum događaja
  (`type_date`) se ne pomjera; ako novi rok pada poslije njega, PM dobija upozorenje umjesto
  tihog pomjeranja.
- `FORM_VERSION` se povećava.

Trajanje: 4 dana. Migracija `0032_start_items`. Najosjetljivija faza: dira `submitDraft`, pa ide
iza prekidača i s testovima koji potvrđuju da je s ugašenim prekidačem ponašanje isto.

### Faza D — emailovi agenta, praćeni u Mondayu (tačka 4)

- Novi posao u outboxu `contact.followup`, stavlja se u red nakon `project.created` kad ima
  otvorenih stavki. Agent (isti AI sloj kao PM agent) piše kratak email kontaktu: samo konkretne
  stavke koje fale, bez ičega što brief već ima.
- Nova tabela `outbound_emails` (zahtjev, primalac, predmet, tekst, stanje `draft → approved →
sent | rejected`, ko je odobrio, token niti). PM ih vidi i uređuje na stranici Approvals
  (novi odjeljak „Emails to send“); tek odobren email ide kroz `EmailSender`.
- Svaki poslan email se upisuje kao update na Monday stavku (`createMondayUpdate`, korak kroz
  `runStep`).
- **Odgovori:** `Reply-To: reply+<token>@<inbound domena>`; ruta `/api/email/inbound` (potpisan
  webhook) nalazi zahtjev po tokenu, čuva poruku (`inbound_emails`), upisuje je kao update na istu
  Monday stavku, obavještava PM-a, a agent predlaže koje stavke iz liste odgovor zatvara (PM
  potvrđuje). Email uz to nosi link na stranicu za dopunu (postojeći `/track`), jer se SKU-ovi i
  fajlovi pouzdanije unose tamo nego u odgovoru.
- Podsjetnik nakon N radnih dana bez odgovora, također kroz odobrenje.

Trajanje: 4 do 5 dana. Migracija `0033_emails`. **Blokira:** odluka o emailu (vidi pitanja 1 i 2).
Bez prijema odgovora može se isporučiti prva polovina (nacrt, odobrenje, slanje, upis u Monday).

### Faza E — anketa na kraju (tačka 5)

- Kad Monday pokaže „delivered“ (isto mjesto gdje danas ide email „approved“,
  `notifyFromTeamStatus`), requester dobije email s linkom `/s/<token>`: tri pitanja (jesmo li
  isporučili šta je trebalo 1–5, koliko je bilo lako raditi s nama 1–5, jedna stvar za popraviti).
  Jednom po zahtjevu, bez prijave, token kao kod javnih linkova.
- Tabela `project_surveys`; odgovor se upisuje kao update na Monday stavku.
- Stranica za admina „Project feedback“: prosjeci po mjesecu, tipu i brendu, lista komentara,
  stopa odgovora. Naziv se namjerno razlikuje od postojećeg „Feedback“ (prijave grešaka).

Trajanje: 2 dana. Migracija `0034_project_surveys`.

## 4. Redoslijed i trajanje

| Red | Faza                     | Dana | Zavisi od          |
| --- | ------------------------ | ---- | ------------------ |
| 1   | A — plan po mjeri (6, 2) | 2–3  | —                  |
| 2   | B — vanjski kontakti (1) | 1,5  | A (task u planu)   |
| 3   | C — pošalji sad (3)      | 4    | B                  |
| 4   | E — anketa (5)           | 2    | pravi email        |
| 5   | D — emailovi agenta (4)  | 4–5  | C, odluka o emailu |

Ukupno oko 14 do 16 radnih dana. E ide prije D jer je nezavisna i ne čeka odluku o prijemu emaila.

## 5. Pitanja za klijenta (Nabor, Florence)

1. **Email:** s koje adrese aplikacija piše vanjskim kontaktima, i smijemo li postaviti
   poddomenu za prijem odgovora (MX zapis)? Bez toga odgovori ne mogu automatski u Monday.
2. **Ko odobrava vanjske emailove:** isti ljudi kao `URGENT_APPROVERS`, ili PM projekta?
3. **„Projekat“ na Mondayu:** ostaje li stavka s podstavkama na Master Boardu (prijedlog: da, tim
   tako već radi i My work to čita), ili projekat treba biti grupa ili poseban board?
4. **Šablon taskova:** ima li tim svoje Workflow Templates za složene projekte? Naša lista u fazi
   A je prvi prijedlog.
5. **Finansije i legal:** ko su te osobe i imaju li Monday i Slack naloge?
6. **Pragovi složenosti:** koliko SKU-ova je „mnogo“; da li svaki packaging traži legal?
7. **Pomjeranje roka:** kad informacije kasne, pomjeramo li i datume na Mondayu automatski ili
   samo predložimo PM-u?
8. **Anketa:** ide li requesteru ili i osobi u kontekstu; skala 1–5 je u redu?
9. **Status „Missing Info“** na Master Boardu: smijemo li ga postavljati mi pri kreiranju stavke?

## 6. Naborovi odgovori (14. 12. 2026.) i šta mijenjaju

| #   | Odgovor                                                                                                                                            | Šta to znači za plan                                                                                                                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Adresa `creative@vilore.com`. Druga opcija: Mondayev email iz automatizacije na promjenu statusa. Poddomenu za odgovore treba provjeriti s IT-jem. | Faza D: prva polovina (nacrt, odobrenje, slanje, upis u Monday) može krenuti. Prijem odgovora i dalje čeka IT. Domena `vilore.com` mora biti potvrđena kod pošiljaoca (DNS zapisi), inače se s te adrese ne može slati. |
| 2   | Vanjske emailove odobrava vlasnik projekta (owner). Bez vlasnika: Ana; ako nje nema: Nabor.                                                        | Faza D: odobrenje nije lista `URGENT_APPROVERS` nego osoba iz polja Owner, uz rezervni red Ana → Nabor (dvije postavke, ne u kodu).                                                                                     |
| 3   | „Groups. Each project can be set up its own way and keep its own items.“                                                                           | Faza A se mijenja: projekat nije jedna stavka s podstavkama, nego grupe sa svojim stavkama. Vidi 6.1.                                                                                                                   |
| 4   | Nema šablona. Referenca su boardovi kampanja: Digital Aisles Content Syndication, Embrace Spicy Planning, Embrace Spicy Content.                   | Listu grupa i stavki predlažemo mi, po uzoru na te boardove. Vidi 6.1.                                                                                                                                                  |
| 5   | Finansije: Angeles Centeno. Legal: David Calderon. (Adrese su u Naborovoj poruci; repo je javan, pa nisu ovdje.)                                   | Uloge „Finance“ i „Legal“ na stranici People s tim osobama. Angeles ima Monday nalog; David Calderon pod tom adresom nije nađen na Mondayu (provjereno 14. 12.), pa mu se stavka ne može dodijeliti dok ga ne dodaju.   |
| 6   | Složeno = mnogo isporuka: kampanje, video, ponekad prezentacije. Svaki packaging traži legal; packaging ide Victoru Gonzalezu.                     | `assessComplexity`: složenost po broju isporuka i tipu (kampanja, video), ne po pragu od 10 SKU-ova. Packaging uvijek dobija „Legal review“ dodijeljen Victoru (ima Monday nalog), bez obzira na složenost.             |
| 7   | Nove datume predložiti PM-u, ne pomjerati automatski.                                                                                              | Faza C: kad informacije stignu kasno, PM dobija prijedlog novih datuma i potvrđuje ga; datumi na Mondayu se ne diraju bez potvrde.                                                                                      |
| 8   | Anketa samo requesteru; skala 1 do 5 je u redu.                                                                                                    | Faza E je već tako urađena. Bez izmjena.                                                                                                                                                                                |
| 9   | Creative Hub smije postaviti „Missing Info“.                                                                                                       | Faza C: stavka se pravi sa statusom „Missing Info“ kad fale stavke za početak.                                                                                                                                          |

### 6.1 „Groups“: šta smo vidjeli na Mondayu

Od tri navedena boarda naš token pod tim imenima ne vidi nijedan; „Project Plan — Digital Aisles
Reimage / Omni System“ je obrisan. Vidi srodne boardove kampanja, i svi imaju isti oblik:

- **Jedan board po kampanji**, npr. „01-110 How do you Spice - Campaign“ (46 stavki).
- **Grupe su dijelovi posla**: „1. Campaign Structure“, „2. Art Direction - Master Graphics“,
  „3. Pitch Deck“, „7. Landing Page - Design“, „8. Social Media“, „Deliverables / Done“.
- **Stavke su zadaci ili asseti**, s kolonama Owner, Responsable, Draft Due Date, Final Deadline,
  Status, Priority, Timeline, Working Link, Dependent On.
- **Kolona „Brief“ veže stavku za Master Board** (`board_relation`).

Zato „Groups“ najvjerovatnije znači: složen projekat dobija svoj board s grupama po dijelovima
posla, vezan za stavku na Master Boardu. Na samom Master Boardu grupe su faze (Brief & Planning,
Production, Delivered…) i aplikacija iz njih čita fazu zahtjeva, pa grupa po projektu tamo ne
može postojati bez promjene načina rada tima.

**Dopuna 14. 12. (workspace VFC):** tim već pravi board po većem projektu, nazvan brojem
projekta u istom obliku koji mi dajemo: „01 154 – LC – Tastemakers Holiday 2025“, „07 65 -
Vitafive - Website Redesign“, „08 54 - Respect Co - Digital Package“, „0030 Sales Catalog Portal
— Project Board“. Grupe su faze ili dijelovi posla (Planning, Design Tasks, Launch Week…),
stavke su zadaci. Kolone se razlikuju od boarda do boarda; zajedničke su Owner, Status, a često
Responsable, Priority, Timeline, Final Deadline i linkovi (Brief, Drive, Slack). Na Master Boardu
nema kolone koja vodi na board projekta. Naborov odgovor je doslovno „Groups“, bez riječi board:
da grupe žive na boardu projekta zaključujemo iz ovoga, i to on treba potvrditi.

**Prijedlog:** jednostavan zahtjev ostaje stavka s podstavkama na Master Boardu (kao danas).
Složen (kampanja, video, mnogo isporuka) dobija uz tu stavku i svoj board, napravljen po uzoru na
boardove kampanja, s grupama i stavkama iz briefa. **Ovo treba potvrditi s Naborom prije gradnje.**

### 6.2 Šta je i dalje otvoreno

1. Potvrda čitanja iz 6.1 (board po složenom projektu, ili grupa po projektu na nekom boardu).
2. Poddomena za prijem odgovora na email (IT).
3. Potvrda domene `vilore.com` za slanje s `creative@vilore.com` (DNS, IT).
4. Anina adresa i Naborova adresa za rezervno odobrenje emailova.
5. David Calderon nema Monday nalog pod navedenom adresom.

### 6.3 Redoslijed nakon odgovora

| Red | Šta                                                                            | Dana | Čeka            |
| --- | ------------------------------------------------------------------------------ | ---- | --------------- |
| 1   | Složenost i legal po odgovoru 6; uloge Finance i Legal na People (odgovor 5)   | 1    | ništa           |
| 2   | Faza C: pošalji sad, počni kasnije („Missing Info“, prijedlog datuma PM-u)     | 4    | ništa           |
| 3   | Faza D, prva polovina: nacrt emaila, odobrenje vlasnika, slanje, upis u Monday | 2–3  | DNS za slanje   |
| 4   | Faza A: board po složenom projektu s grupama                                   | 3–4  | potvrdu iz 6.1  |
| 5   | Faza D, druga polovina: prijem odgovora                                        | 2    | poddomenu od IT |

## 7. Urađeno 14. 12. 2026. nakon odgovora (necommitano, ugašeno prekidačima)

Provjere prolaze: typecheck, lint, prettier, testovi (core 287, connectors 22, jobs 12, db 9,
web 15). **Nije isprobano u pregledniku ni na pravim servisima** (Monday upis statusa, slanje
emaila). Migracija `0032_start_info_outbound_emails` je primijenjena samo lokalno: produkcija je
treba **prije** deploya (kolona `requests.start_info` se čita u svakom upitu nad zahtjevima).

- **Složenost i legal (odgovori 5 i 6), `TAILORED_PLAN`.** Složen = kampanja, video ili
  prezentacija s više od 30 slajdova (prag za prezentacije je naša pretpostavka). Retailer,
  vendor i budžet više ne čine zahtjev složenim; određuju koje zadatke složen dobija. Svaki
  packaging dobija „Legal review“ s imenom packaging kontakta. Ljudi se unose na stranici
  Approvers („Finance, legal and email approval“, red `workflow_people` u `settings`): ime ide u
  naziv zadatka, osoba se dodaje u Slack kanal, dobija obavijest i email „potreban si“.
  Nije urađeno: dodatni sloj odobrenja prije slanja (ostaje zadatak „Stakeholder approval“) i
  dodjela osobe na podstavku na Mondayu.
- **Faza C, pošalji sad, počni kasnije (odgovori 7 i 9), `START_LATER`.** Za slanje treba:
  datumi i ljudi, naslov, brend, jezik, cilj, publika, poruka. Za početak: proizvodi, pitanja
  tipa, budžet, fajlovi i obavezna pitanja PM agenta. Zahtjev poslan bez toga nosi listu u
  `requests.start_info`; Monday stavka kreće sa statusom „Missing Info/materials“ i komentarom s
  listom, Slack kanal dobija istu listu. Requester dopunjava na stranici zahtjeva (svaka dopuna
  je nova verzija briefa); stiglo se upisuje kao komentar na Monday. Kad sve stigne: status se
  vraća na „Planning“ (samo ako je još „Missing Info“), a vlasnik projekta, approveri i admini
  dobijaju prijedlog novih datuma. Datumi se mijenjaju tek kad neko od njih potvrdi, i na Mondayu
  samo ako kolona još pokazuje datum koji smo mi upisali. Samo za prijavljene requestere: javni
  link i dalje traži sve odgovore, a `/track` listu samo prikazuje.
- **Faza D, prva polovina (odgovori 1 i 2), `AGENT_EMAILS`.** Nakon slanja s otvorenim
  stavkama agent piše nacrt emaila svakom vanjskom kontaktu s adresom (bez njih osobi u
  kontekstu). Nacrt čeka na Approvals („Emails to send“): odobrava vlasnik projekta, bez
  vlasnika rezervne adrese sa stranice Approvers, a admin uvijek može. Odobren email ide s
  postojeće adrese pošiljaoca, Reply-To je onaj ko je odobrio, i upisuje se kao komentar na
  Monday stavku. Nacrt koji traži samo ono što je u međuvremenu stiglo se povlači.
  Nije urađeno: slanje s `creative@vilore.com` (čeka DNS), prijem odgovora (čeka poddomenu),
  podsjetnik bez odgovora.
