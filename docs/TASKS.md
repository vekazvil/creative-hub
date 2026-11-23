# Creative Hub — taskovi po redu

Izvor: Claude Doc https://claude.ai/artifact/6vnyuTAJpEiroQYc2SCkCR (Nov 2, 2026), sadržaj zalijepio korisnik 5. 11. 2026.

Ovo su 54 zadatka do prelaska 11. 12., redom kojim ih radiš. U svakoj sedmici prvo ide ono što drugi čekaju od tebe, a na kraju je provjera kapije. Kad zadatak čeka pristup, nastavi na fake verziji i vrati se čim pristup stigne.
Kalendar i arhitektura: `docs/PLAN.md`. Forme i UI: `docs/WIREFRAME.md`.

## Sa sastanka „Workflow Product Sync“

Prototip je pregledan. Prije nego briefovi idu creative timu, flow treba doraditi po feedbacku. Redoslijed je dogovoren: ove sedmice integracije (Monday i Drive), dok se feedback skuplja, a zatim implementacija feedbacka. Alexov projekat je prioritet.

**Naše (Vekaz):**

- [x] W.1 Deploy sljedećeg koraka intakea: polja popunjena iz početnog opisa, a requester ih pregleda i potvrdi prije slanja. Na stagingu (Vercel) od 16. 11.: polja iz opisa imaju oznaku „From your notes“, a „Check and send“ traži da se pregledaju.
- [x] W.2 Uklanjanje nepotrebnih AI pitanja na formi koju napravi AI. Svako pitanje ima „×“, uklonjena se mogu vratiti, a bar jedno ostaje. Server prima samo uklanjanje, ne nova ni izmijenjena pitanja. Na stagingu od 16. 11.
- [ ] W.3 Monday: projekat s taskovima, ne samo jedan item. Uz to lista potrebnih asseta koja se može pratiti, s količinom i dimenzijama (npr. 16 e-commerce bannera). Treba pokriti i assete koji fale u početnom briefu. **Urađeno (16. 11.):** worker pravi item na Master Boardu (sandbox kopija u VH_Sandbox, board `18440211929`) u grupi 📥 Brief & Planning, s kolonama iz briefa i subitemima Copy/Design/Review/Deployment. Na stagingu od 16. 11.: posao kreće odmah nakon Send, a `/api/jobs/run` radi ponovne pokušaje (Vercel Cron dnevno, GitHub Actions svakih 5 min kad se postave secreti). **Ostaje:** lista asseta (opcija A: subitemi s količinom i dimenzijama; kampanje: poseban asset board, čeka potvrdu pravila), prelazak na pravi Master Board. Na Mondayu se nikad ništa ne briše.
- [ ] W.4 Google Drive integracija: folder projekta u folderu branda, brief PDF i uploadi u `Briefing and Assets`. Kod je spreman, a Shared Drive `Creative Hub (test)` je napravljen na vilorefoods.com. **Blokirano:** org politika zabranjuje ključ za service account `creative-hub-drive@creative-hub-514814.iam.gserviceaccount.com`. Čekamo da njihov admin isključi politiku za projekat `creative-hub-514814`, ili prelazimo na pristup bez ključa. Detalji su u `docs/GOOGLE_DRIVE_TEST.md`.
- [ ] W.5 Povezati alat s kontekstom iz Mondaya, Drivea i Slacka.
- [ ] W.6 Agent za timeline: iz konteksta projekta predlaže korake (razvoj koncepta, legal review…) i realan rok, koji se requesteru kaže prije nego projekat stigne timu. Agent koristi kontekst koji raste, znanje i prava po ulogama, a ne novi LLM.
- [x] W.7 Exportovati ekrane flowa u Figmu i poslati ih Florence. Gotovo, sve je na Figmi.
- [ ] W.8 Implementirati feedback iz zajedničkog dokumenta kad stigne, poslije integracija. Ovo uključuje skraćivanje forme ako reviewer predloži da se izbace pitanja.

**Čekamo od drugih:**

- [ ] W.9 Florence: brand guidelines za izmjene stila. Figma design system ne postoji, pa do tada koristimo javne stilove.
- [ ] W.10 Reviewer (shared device): screenshotovi i komentari po stranicama, prijedlog pitanja za izbacivanje, objedinjeno s Naborom. Link na feedback dokument šalje Vekazu na Slack.
- [ ] W.11 Nabor: prolazi kroz flow i dodaje feedback u dokument.
- [ ] W.12 Nabor: kopira dio glavnog Monday boarda u postojeći sandbox kao uzorak (ne cijeli board). Treba nam za W.3.
- [ ] W.13 Admin vilorefoods.com: override `iam.disableServiceAccountKeyCreation` za projekat `creative-hub-514814` i dozvola da se service account doda u Shared Drive. Treba nam za W.4.

## Novi zahtjevi od Vekaza (22. 11.)

Izvor: Vekazove bilješke, 22. 11. 2026. Mijenjaju dio originalnog plana (3.7: requester sad ne ide u kanal, ali Ana i Nabor idu).

- [ ] N.1 **Slack, poslije Drivea:** kad se zahtjev pošalje, bot napravi kanal projekta i doda Anu i Nabora. Agent kasnije odlučuje ko još ide u kanal (po vrsti posla, brendu, timu). Konektor i korak u workeru rade se odmah na fake verziji; pravi kanali čekaju odobren bot i `SLACK_BOT_TOKEN` (Ana, 3.7). **Kod urađen 23. 11.:** konektor (`packages/connectors/src/slack.ts`, odbija brisanje/arhiviranje), tri koraka u workeru (`slack.channel`, `slack.invite`, `slack.post`), naziv kanala kao Monday item (`lc-01-07-…`), link kanala na „Request sent“. Uključuje se s `SLACK_BOT_TOKEN`; `SLACK_CHANNEL_PRIVATE`, `SLACK_DEFAULT_MEMBERS`. Manifest i upute: `docs/slack/`. **Čeka:** instalaciju appa u njihov workspace i token.
- [x] N.2 **Email obavezan** za svakoga ko šalje formu, i preko javnog linka. Ime i email se upisuju prije slanja i postaju requester zahtjeva (umjesto „Guest“). Urađeno lokalno 22. 11.: polja u traci za slanje, provjera i na serveru, ime i email idu u brief verziju (`contact`).
- [x] N.3 **Project manager agent:** kad requester s Detailsa pređe na pregled (Check and send), agent pročita brief i postavi dodatna pitanja koja PM inače pita. Glavni kriterij je **budžet**. Jill je approver. Ostale kriterije klijent tek šalje. Urađeno lokalno 22. 11.: pravila su „vještine“ u `packages/core/src/forms/pm-skills.ts` (budžet, isporuke i specifikacije, rokovi, odobrenja, claims i legal, publika i kanal, jezik, asseti, produkcija i dostava, uspjeh); klijentov kriterij je novi unos u toj listi. Agent pita najviše 4 pitanja, budžet prvi i obavezan („Not sure yet“ je odgovor), ne pita ono što forma već pita i ne ponavlja odgovoreno. Odgovori idu u brief (sekcija E, „PM · …“). **Otvoreno:** šta Jill odobrava (pitati Vekaza).
- [x] N.4 **Status za requestera s javnog linka:** poslije slanja requester može ući i pitati AI dokle je njegov projekat. Pristup bez lozinke: email + jednokratni kod. Vidi samo svoje zahtjeve i svoj chat, ništa drugo u aplikaciji. Urađeno lokalno 23. 11.: `/track` (email → 6-cifreni kod, 10 min, 5 pokušaja, 3 koda / 15 min; prijava traje 7 dana i važi samo za `/track`), kartice zahtjeva i status chat (`status_reply`, 30 pitanja dnevno). Migracija `0010_guest_access` (tabele `guest_codes`, `status_messages`). **Čeka 3.8:** dok email nije spojen, kod se lokalno i na stagingu pokazuje na ekranu („Demo“), a u produkciji prijava kodom ne radi. AI zna samo naše podatke (poslan, broj projekta, na Mondayu, rokovi); pravi napredak tima dolazi s čitanjem Mondaya (F3.1).

## Feedback V2 · taskovi (W.8)

Izvor: „Feedback - V2: full flow, screen by screen“ od 19. 11. Plan, procjene i pitanja za klijenta: `docs/FEEDBACK_V2_PLAN.md`.
Oznaka u zagradi je ekran iz feedbacka. Faza 1 i 2 ne traže migraciju baze; Faza 3 traži.

**Faza 1 · UI bez zavisnosti** (urađeno lokalno 19. 11., još nije commitano ni na stagingu)

- [x] F1.1 (E1) Sign in: link „nemam nalog“ koji vodi na stalni javni link. Token u `GUEST_LINK_TOKEN`.
- [x] F1.2 (E2) Home: ukloniti karticu „Describe it in a chat“. Ostaju „New request“ i „Not sure where to start“.
- [x] F1.3 (E2) Home: otvoreni zahtjevi s tagovima i statusima iznad ulaza, grupisani Blocked / Pending / In progress iz naših statusa.
- [x] F1.4 (E3) My requests: male kartice grupisane po statusu umjesto liste.
- [x] F1.5 (E3) My requests: „In progress“ prvi tab, Drafts manje istaknut, bez „All“, zatvoreni samo pod „Archived“.
- [x] F1.6 (E3) My requests: najvažnije na vrhu (blokirano, pa najbliži rok).
- [x] F1.7 (E4) Glasovni unos u polju za opis (Web Speech API: Chrome, Edge, Safari).
- [x] F1.8 (E4) Kratke upute za dobar brief uz polje za opis.
- [x] F1.9 (E5) Chat tab otvara zadnji razgovor umjesto praznog ekrana koji ponavlja Home; „New“ počinje novi.
- [x] F1.10 (E6) Forma: „Dates and approval“ prva sekcija.
- [x] F1.11 (E6) Forma: Co-brands van forme.
- [x] F1.12 (E6) Forma: Key message obavezno. Već je bilo obavezno.
- [x] F1.13 (E6) Forma: više referentnih linkova, jedan po redu.
- [ ] F1.14 (E6) Pregled svih vrsta posla: jasniji naslov sekcije vrste i izbacivanje nepotrebnih polja. Čeka prijedlog pitanja za izbacivanje (W.10).
- [x] F1.15 (E8) Request sent: Monday i Drive link kad postoje, i dvije akcije (svi zahtjevi, novi zahtjev). Slack link čeka 3.7. Monday link traži `MONDAY_ACCOUNT_URL`.

**Faza 2 · Agent bez historije** (urađeno lokalno 22. 11., testirano preko javnog linka; još nije commitano ni na stagingu)

- [x] F2.1 (E4) Dopuna kratkih pojmova dok korisnik piše: čipovi s vrstom posla i brendom na „What do you need?“ (`describeHints`, bez AI poziva). Klik na vrstu otvara formu s bilješkama.
- [x] F2.2 (E7) Agent prvi kaže šta zahtjev jeste: sažetak na vrhu „Check and send“ (`review_assist`, keširan u draftu dok se odgovori ne promijene).
- [x] F2.3 (E7) Lista „ovo sam popunio ja, provjeri“ s dugmetom „They’re right“; slanje čeka potvrdu (i na serveru, `submitDraft`).
- [x] F2.4 (E7) Preporučeni brief: jasnija formulacija za naslov, cilj, publiku, poruku i izmjene; „Use this“ / „Keep mine“. Original ostaje u `meta.original`, pa ide i u brief verziju.
- [x] F2.5 (E7) „What happens next“ prema uključenim integracijama (`integrationsOn()`), s listom onoga što još nije spojeno.

**Faza 3 · Monday kontekst (traži migraciju; veže se na W.5 i W.6)**

- [ ] F3.1 Čitanje Master Boarda u našu bazu: status, vrsta, brend, datumi, osoba, zadnji update. Samo čitanje.
- [ ] F3.2 Mapiranje Monday statusa na Pending / In progress / For review / Blocked / Closed. Čeka listu statusa od Nabora.
- [x] F3.3 (E2, E3) Prave grupe statusa i „For review“ na Home i My requests; završeni projekti u „Archived“. Urađeno lokalno 23. 11. (`lib/requests/groups.ts` i isto pravilo u SQL-u u `data.ts`): Blocked = `failed` ili Monday Stuck / Missing Info; Pending = čeka odobrenje; For review = tim čeka requestera (For Feedback, Requester Review, grupa Revisions by Requester); ostalo In progress. Delivered / Cancelled na Mondayu ide u Archived.
- [x] F3.4 (E2) „Ko čeka šta“: zadnji update i osoba na kartici. Urađeno lokalno 23. 11.: Monday se čita kad requester otvori Home, My requests ili `/track`, ili pita status chat (samo čitanje, jednim pozivom za sve njegove zahtjeve), ako je spremljeno stanje starije od 5 min; stranica čeka najviše 1,5 s, a sažetak novog komentara ide poslije odgovora. Stanje se čuva u `team_statuses` (migracija `0011`). Nema pozadinskog čitanja; za buduće obavijesti („tim čeka tebe“) trebaće rjeđe pozadinsko čitanje ili Monday webhook. Faza iz grupe i statusa, ljudi iz „🙋 Responsible“, zadnji komentar čovjeka (bez „Short Details“, „Project Meeting Sync“ i automatizacija) sažet AI-jem u jednu rečenicu. Prikaz na karticama (Home, My requests) i na `/track`, a status chat ga koristi. Subitemi se ne koriste: na pravom boardu skoro svi stoje na „On Review“. **Pitati Nabora:** da li grupa „Revisions / Adjustments by Requester“ uvijek znači „čeka requestera“.
- [x] F3.5 (E4) Kartice ranijih radova iste vrste. Urađeno lokalno 23. 11.: kopija pravog Master Boarda (`MONDAY_HISTORY_BOARD_ID`, samo čitanje) u `past_work` (migracija `0012`), osvježava se poslije odgovora kad je starija od 6 h i neko otvori „What do you need?“. Vrsta posla iz kategorije i naziva (ključne riječi, cijele riječi), brend iz broja projekta ili kolone Brand; 444/556 itema svrstano. Kartice „Done before“ (do 6, njihov brend prvi, najnovije prvo) s linkom na fajlove, Drive ili Monday. Samo za prijavljene, ne na javnom linku.
- [ ] F3.6 (E7) „Ovo je već rađeno“ s linkom.
- [x] F3.7 (E6) Prijedlog datuma iz stvarnog trajanja, s obrazloženjem. Urađeno lokalno 23. 11.: medijana radnih dana (Texas) od kreiranja itema do Draft Due i Final Deadline po vrsti posla, iz kopije pravog boarda (`past_work`, migracija `0013` dodaje `draft_due`); najmanje 5 projekata, inače bez prijedloga. Prazni datumi se sami popune kao „AI suggestion“ (requester ih potvrđuje na pregledu); ako requester da svoj rok, prvi draft se predloži prema njemu, a kraći rok od uobičajenog se označi. Napomena: to su planirani rokovi s boarda, ne datumi stvarnog završetka.
- [ ] F3.8 (E6) Priority i Creative freedom kao prijedlozi, s napomenom kad korisnik odstupi.
- [ ] F3.9 (E7) Obavijest na timelineu: moguće ili nije moguće, s preporukom.
- [ ] F3.10 (E7) Opterećenje tima.

**Poslije prelaska ili blokirano**

- [ ] F4.1 (E2) „Nabor ti je pisao na Slacku“ na kartici. Čeka Slack bot i odluku o čitanju poruka.
- [ ] F4.2 (E4) Agent pita ljude na Slacku i sam nađe zadnji rad. Čeka Slack bot.
- [ ] F4.3 (E4) Preporuka templatea. Čeka listu templatea od klijenta i Drive (W.4).
- [ ] F4.4 (E8) Slack link na „Request sent“. Čeka 3.7.
- [ ] F4.5 (E9–E14) Feedback za ove ekrane još nije stigao.

## Integracije · gdje smo (19. 11.)

**Monday (W.3)**

- Radi: worker pravi item na Master Boardu (sandbox `18440211929` u VH_Sandbox), grupa 📥 Brief & Planning, kolone iz briefa, subitemi Copy / Design / Review / Deployment. Posao kreće odmah nakon Send; `/api/jobs/run` radi ponovne pokušaje.
- Fali: lista asseta s količinom i dimenzijama (opcija A: subitemi; kampanje: poseban asset board, čeka potvrdu pravila).
- Fali: prelazak na pravi Master Board.
- Fali: čitanje s Mondaya (statusi, historija) — F3.1.
- Fali: GitHub Actions secreti za pokušaje svakih 5 min (sada Vercel Cron dnevno).
- Čekamo: W.12 (Nabor kopira uzorak boarda), lista 23 automatizacije (2.10).
- Pravilo: na Mondayu se nikad ništa ne briše.

**Google Drive (W.4)**

- Radi (kod): folder projekta u folderu branda, brief PDF i uploadi u `Briefing and Assets`. Shared Drive `Creative Hub (test)` postoji.
- Blokirano: org politika zabranjuje ključ za service account. Čekamo W.13, ili prelazimo na pristup bez ključa. Detalji: `docs/GOOGLE_DRIVE_TEST.md`.
- Fali: provjera od kraja do kraja na stagingu kad pristup stigne; brief iz Google Docs templatea (2.8).

**Slack i email:** nisu počeli (3.7, 3.8). Slack čeka odobrenje bota.

## Sedmica 1 · 2.–6. 11. · Setup

Kostur i jezgro na stagingu, svi pristupi se traže prvog dana. Kapija 1 je 6. 11.: test workspace, developer pristup i OpenAI ključ.

**Ponedjeljak 2. 11.**

- [ ] 1.1 Prompt za Anin GPT: pregled prošlih projekata u jedan PDF s vrstama zahtjeva i formi, pitanjima koja se ponavljaju i problemima. PDF tražimo do 11. 11.
- [ ] 1.2 Recap sastanka za tim: odluke, zadaci, rok 11. 12. i šta tražimo od koga.
- [ ] 1.3 Zahtjevi za pristupe, jedna poruka po osobi, s datumom:
  - Nabor, do 6. 11.: Monday test workspace s 3–4 kopirana boarda, developer pristup i servisni korisnik, i novi OpenAI ključ upisan pravo u secret store.
  - Nabor, u istoj poruci: potvrda da GPT i Zap pod njegovim nalogom rade kao rezerva do prelaska.
  - Ana ili njihov IT, do 9. 11.: Microsoft ili Google za prijavu, i ime IT admina.
  - Google admin, do 9. 11.: servisni nalog na shared driveu i pristup Sheetu brojača.
  - Ana, do 13. 11.: odobrenje Slack bota, lista 23 automatizacije na boardu i lista brendova i podbrendova s vlasnikom liste.
- [ ] 1.4 Naši nalozi: GitHub repo, hosting za staging, managed Postgres, Sentry projekat i secret store.

**Utorak i srijeda**

- [x] 1.5 pnpm monorepo s apps/web, apps/worker, packages/core, packages/db i packages/connectors; TypeScript strict, ESLint, Prettier.
- [x] 1.6 GitHub Actions: lint, typecheck, test i build na svaki push.
- [x] 1.7 Drizzle šema v1 i migracije za jezgro: requests, brief_versions, approvals, projects, counters, operations, outbox, events. Ostale tabele dolaze s dijelom kojem trebaju.
- [ ] 1.8 Jedan Docker image za web i worker, Postgres na stagingu i deploy na staging iz CI-ja.
- [ ] 1.9 Sentry i pino u webu i workeru.

**Četvrtak 5. 11.**

- [ ] 1.10 Atomična numeracija: lock na redu brojača i test s dva istovremena zahtjeva.
- [ ] 1.11 Outbox, pg-boss i operations: ključ (request_id, operacija) i retry s pauzom.
- [ ] 1.12 Stanja zahtjeva kao typed mapa prelaza; svaki prelaz se upisuje u events.

**Petak 6. 11.**

- [ ] 1.13 Interfejsi za Monday, Drive, Docs, Slack i email, s fake verzijama u memoriji.
- [x] 1.14 Format šeme za vrstu posla (Zod i JSON) i tri privremene vrste: video, social post, retail i POS print.
  - 5. 11.: umjesto tri privremene vrste ubačeno svih 15 vrsta i kampanja iz wireframea (`packages/core/src/forms`). Na kapiji 2 se usklađuju s Aninim PDF-om.
- [x] 1.15 Radni dani po Texasu (US praznici) i pravilo za hitno ispod 5 radnih dana, s testovima.
- [ ] 1.16 Provjera kapije 1. Ako nešto fali, podsjeti Nabora isti dan, a rad ide dalje na fake verzijama.

**Gotovo kad:**

- push na main prođe lint, typecheck, test i build i završi na stagingu;
- dva zahtjeva u istoj sekundi dobiju različite brojeve;
- fake Monday i Drive prime poslove iz outboxa bez duplikata.

## Sedmica 2 · 9.–13. 11. · Forma i kreiranje

Zahtjev prvi put prolazi od forme do Mondaya i Drivea na stagingu. Kapija 2 je 11. 11.: Anin PDF s vrstama posla i pitanjima.

- [ ] 2.1 Auth.js s dev prijavom i listom dozvoljenih emailova za pilot. Pravi provider, Entra ID ili Google, dodaješ čim stigne odgovor.
  - 5. 11.: umjesto Auth.js urađen Better Auth s emailom i lozinkom (registracija, potvrda emaila, zaboravljena lozinka, reset). Lista dozvoljenih domena je `AUTH_ALLOWED_EMAIL_DOMAINS`. SSO dolazi kasnije.
- [ ] 2.2 OpenAI omotač: structured output po JSON šemi i trošak svakog poziva u events. Bez ključa radi na fake verziji.
  - 5. 11.: urađeno (`packages/connectors/src/ai`, model `OPENAI_MODEL`, default gpt-5.4-mini). Tokeni se pišu u events; cijena u USD čeka cjenovnik.
- [ ] 2.3 Monday konektor na test workspaceu: ID-jevi boarda, grupe i kolona u env_settings, item sa subitemima i smoke test.
- [ ] 2.4 Forma iz šeme vrste posla: obavezna pitanja, oba datuma obavezna i čuvanje drafta.
  - 5. 11.: urađeno (forma iz šeme, automatsko čuvanje drafta, pregled briefa A–E, slanje upisuje brief_versions, events i outbox).
- [ ] 2.5 Brendovi u brands i brand_aliases, s uvozom iz Sheet brojača (kolone B, C, D). Nepoznato ime ide pod srodni brend ili čeka admina.
  - Dok nema pristupa Sheetu, La Costeñu unesi ručno.
  - 5. 11.: tabele `brands` i `brand_aliases` sa seedom iz wireframea (19 brendova i par drugih naziva). Prepoznavanje ide bez akcenata i velikih slova, preko kratkog koda i drugih naziva. U chatu se nepoznato ime upisuje kao `pending` alias za admina, a polje ostaje prazno. Ostaje uvoz iz Sheeta (kolone B, C, D) i admin ekran za potvrdu.
- [ ] 2.6 Kapija 2: zamijeni privremene vrste posla pravim formama iz Aninog PDF-a. Forme su podaci, pa deploy ne treba.
- [ ] 2.7 Drive konektor: folder projekta na shared driveu, preko servisnog naloga.
- [ ] 2.8 Brief iz templatea u Google Docsu, s odgovorima iz forme.
- [ ] 2.9 Kreiranje od kraja do kraja na stagingu: forma, broj, Monday item, Drive folder i brief.
- [ ] 2.10 Kad stigne lista 23 automatizacije, provjeri na kopiji boarda da ih naš upis ne pokreće pogrešno.

**Gotovo kad:**

- zahtjev poslan kroz formu na stagingu napravi broj, Monday item sa subitemima, folder i brief;
- ponovljeno slanje istog zahtjeva ništa ne napravi dvaput.

## Sedmica 3 · 16.–20. 11. · Agent i pravila

Forma dobija AI pomoć i pravila za hitno, slične projekte, Slack i email. Kapija 3 je 20. 11.: odluka o numeraciji za migraciju.

- [ ] 3.1 Popuna iz zalijepljenog teksta: OpenAI vraća samo polja koja u tekstu postoje, a ostalo ostaje prazno i označeno.
  - 5. 11.: urađeno kao chat (`/chat`): AI postavlja pitanja i popunjava formu, svako polje pamti izvor (chat ili AI prijedlog). Ekran "Check every field" s potvrdom polje po polje još nije urađen.
  - 6. 11.: chatovi se čuvaju (`chats`, `chat_messages`): lista s lijeve strane, nastavak na `/chat/<id>`, brisanje, "Open the form" otvara uvijek isti draft.
- [ ] 3.2 Testovi za popunu: tekst bez datuma ostavlja datum prazan, i AI ne dodaje ništa što requester nije napisao.
- [ ] 3.3 Lista „šta fali“ uz formu, s linkom na svako prazno obavezno polje.
- [ ] 3.4 Slični projekti preko pg_trgm i full-texta nad projects, uz izbor „ažuriraj postojeći“ ili „ovo je novo“. Ažuriranje ne pravi novi broj.
- [x] 3.5 Hitno: rok kraći od 5 radnih dana čeka odobrenje Ane ili Nabora u approvals, a oni dobiju obavijest. Urađeno lokalno 23. 11. (za demo): stranica „To approve“ (`/approvals`) s brojačem u meniju, brief na klik, Approve (ide u outbox → Monday) ili Don’t approve s obaveznim komentarom; odluka u `approvals` i `events`; requester vidi ishod i komentar (stranica zahtjeva, `/track`, status chat). Ko odobrava: `URGENT_APPROVERS` (prazno = svako prijavljen, demo). **Fali:** obavijest emailom/Slackom (čeka 3.8/3.7); odluka ko odobrava (Ana, Nabor, Jill?).
- [ ] 3.6 Slanje u ime drugoga: PM bira requestera, a zahtjev pamti ko ga je poslao.
- [ ] 3.7 Slack konektor: kanal po projektu za creative tim, bez requestera. Treba odobren bot.
- [ ] 3.8 Email requesteru s linkovima, preko Graph sendMail ili Gmaila, po odgovoru o prijavi.
- [ ] 3.9 Kapija 3: zapiši pravila migracije po odluci o duplikatu 275 i prefiksu „01-.“.

**Gotovo kad:**

- AI ne popuni ništa što nije u tekstu;
- hitan zahtjev čeka odobrenje prije kreiranja;
- sličan projekat se ponudi prije novog foldera;
- Slack kanal i email stignu za novi projekat.

## Sedmica 4 · 23.–27. 11. · Uloge i migracija

Svako počinje vidjeti samo ono što smije, a migracija se proba na kopiji. Četvrtak 26. 11. je Thanksgiving: Ana i Nabor manje dostupni.

- [ ] 4.1 U ponedjeljak dogovori termine za pilot (30. 11.–4. 12.) s Anom i Naborom.
- [ ] 4.2 Uparivanje ljudi po emailu iz prijave: people s Monday i Slack ID-jem, a razlike idu adminu na potvrdu.
- [ ] 4.3 Uloge u roles i person_roles: requester, creative tim, PM i creative manager, admin.
- [ ] 4.4 Vidljivost na serveru preko project_members: svaki upit se filtrira, a AI ne dobije projekat koji osoba ne smije vidjeti.
  - Testovi za svaku ulogu.
- [ ] 4.5 Admin stranice: integracije, vrste posla i forme s verzijama, brendovi i numeracija, ljudi i uloge.
- [ ] 4.6 Status iz event loga: šta je u toku, šta je zaglavljeno i zadnji update.
- [ ] 4.7 Skripta za migraciju trenutnih La Costeña projekata po pravilima s kapije 3, i probni prolaz na kopiji.
- [ ] 4.8 Produkcija pripremljena, ali ne uključena: hosting po odgovoru o prijavi, tajne u secret storeu i env_settings za živi board.

**Gotovo kad:**

- requester vidi samo svoje zahtjeve, član tima samo svoje projekte, a PM i creative manager sve;
- probna migracija prođe bez duplih brojeva.

## Sedmica 5 · 30. 11.–4. 12. · Pilot na testu

Ana i Nabor rade prave zahtjeve na kopiji boarda, a ti popravljaš ono što nađu. Kapija 4 je 4. 12.: svi testovi prihvatanja prolaze.

- [ ] 5.1 Pilot: Ana i Nabor šalju prave zahtjeve na kopiji boarda, a ti svaki dan pratiš events i Sentry.
- [ ] 5.2 Popravke iz pilota ovim redom: blokeri, greške u podacima, pa sitnice u formi.
- [ ] 5.3 Uputstvo za obuku: kako se šalje zahtjev, šta je hitno i gdje se prati status.
- [ ] 5.4 Produkcijski deploy spreman i probno pokrenut, bez prebacivanja na živi board.
- [ ] 5.5 Kapija 4: testovi prihvatanja s Anom i Naborom, po listi iz plana izrade.

**Gotovo kad:** testovi prihvatanja prođu na test workspaceu, a probna migracija nema duplih brojeva. Gašenje Zapa se provjerava u sedmici 6.

## Sedmica 6 · 7.–11. 12. · Prelazak

La Costeña prelazi na novi sistem, a stari put se gasi. Prelazak je 11. 12.

- [ ] 6.1 Migracija trenutnih La Costeña projekata na produkciju.
- [ ] 6.2 Prebacivanje na živi board i prvi pravi zahtjev pod tvojim nadzorom.
- [ ] 6.3 Zap ugašen za La Costeñu, zajedno s Naborom.
- [ ] 6.4 Obavijest ljudima: gdje se od sada šalju zahtjevi i gdje je uputstvo.
- [ ] 6.5 Custom GPT penzionisan.
- [ ] 6.6 Dežurstvo prvih dana: svaki dan provjeri events, Sentry i zaglavljene zahtjeve.

**Gotovo kad:**

- svi trenutni La Costeña projekti su u novom sistemu, bez duplih brojeva;
- niko ne šalje zahtjeve starim putem.
