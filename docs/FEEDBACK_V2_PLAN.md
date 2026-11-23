# Feedback V2 — plan implementacije

Izvor: „Feedback - V2: full flow, screen by screen“ (Google Doc, markdown export od 19. 11. 2026.).
Stanje koda: commit `ad0fccb`. Ovo je razrada taska **W.8** iz `docs/TASKS.md`.
Procjene su u radnim danima jednog developera i nisu obećanje klijentu.

## Ukratko

- Feedback ima 8 ekrana s komentarima (1–8). Ekrani 9–14 još nemaju feedback.
- Otprilike polovina je čisti UI i može odmah, bez ikakvog pristupa: oko **5 dana**.
- Druga polovina traži podatke iz Mondaya (historija, statusi, opterećenje tima): oko **7–8 dana**, i oslanja se na W.5 i W.6.
- Dio vezan za Slack („Nabor ti je pisao na Slacku“, agent pita Nabora) ne može dok bot nije odobren, i realno ide **poslije 11. 12.**
- Sve zajedno ne staje do 11. 12. uz uloge, hitno odobrenje, migraciju i pilot koji su još otvoreni. Treba odluka šta ima prednost (vidi „Sukob s rokom“).

## Šta je moguće, po ekranu

Oznake: **A** = odmah, samo UI · **B** = treba Monday kontekst (čitanje) · **C** = blokirano ili poslije prelaska.

### Ekran 1 — Sign in

| Stavka                                         | Ocjena | Kako                                                                                                                          | Dana |
| ---------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------- | ---- |
| Opcija „nemam nalog, a trebam poslati zahtjev“ | A      | Link ispod forme za prijavu vodi na jedan stalni javni link (`/l/<token>`). Token u env postavci, pravi ga admin na `/links`. | 0,5  |

Otvoreno: reviewer nije potvrdio da to vodi na Public links flow. Pretpostavljamo da vodi.

### Ekran 2 — Home

| Stavka                                                            | Ocjena       | Kako                                                                                                                                                                                     | Dana       |
| ----------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Ukloniti karticu „Describe it in a chat“                          | A            | Ostaju dva ulaza: „New request“ (forma) i „Not sure where to start“ (chat).                                                                                                              | 0,25       |
| Svi otvoreni zahtjevi s tagovima i statusima prije novog zahtjeva | A            | Lista otvorenih zahtjeva ide iznad ulaza. Podaci već postoje (`listOwnRequests`).                                                                                                        | 0,5        |
| Grupe Blocked / Pending / For review                              | A dio, B dio | Iz naših statusa odmah: Blocked = `failed`, `rejected`; Pending = `pending_approval`, `submitted`, `creating`. „For review“ i pravi „Blocked“ dolaze iz statusa na Mondayu (sync ispod). | 0,5 + sync |
| „Ko čeka šta“, vezano za osobu                                    | B            | Zadnji update na Monday itemu i ko ga je napisao, prikazan na kartici.                                                                                                                   | 1          |
| „Nabor ti je pisao na Slacku“                                     | C            | Treba Slack bot s pravom čitanja poruka. Bot još nije odobren, a čitanje DM-ova je i pitanje privatnosti.                                                                                | poslije    |

### Ekran 3 — My requests

| Stavka                                                  | Ocjena | Kako                                                                                  | Dana |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------- | ---- |
| Male kartice grupisane po statusu umjesto liste         | A      | Kolone ili sekcije po statusu.                                                        | 1    |
| Zatvoreni skriveni, vraća ih samo „Archived“            | A      | Zatvoreno = `cancelled`, `rejected` i završeni projekti (završeno dolazi iz Mondaya). | 0,25 |
| „In progress“ prvi tab, Draft manje istaknut, bez „All“ | A      | Izmjena `request-filters.tsx`.                                                        | 0,25 |
| Najvažniji taskovi uvijek vidljivi                      | A      | Na vrhu: blokirano, hitno, najbliži rok.                                              | 0,25 |

### Ekran 4 — What do you need? (korak 1)

| Stavka                                                  | Ocjena | Kako                                                                                                                               | Dana           |
| ------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Glasovni unos                                           | A      | Web Speech API u pregledniku (Chrome, Edge, Safari). Ako kvalitet na španskom ne valja, snimak ide na OpenAI transkripciju (+0,5). | 0,5            |
| Kratke upute za dobar brief                             | A      | Statičan tekst po vrsti posla, uz polje.                                                                                           | 0,25           |
| Dopuna kratkih pojmova („sell sheet“ → vrsta, brend)    | A      | Već imamo AI prijedlog vrste (`suggest.ts`) i prepoznavanje brenda. Prikaz kao čipovi ispod polja, s debounceom.                   | 1              |
| Kartice s prijedlozima: raniji radovi iste vrste        | B      | Pretraga po našim `projects` + Master Boardu (pg_trgm, task 3.4).                                                                  | 1,5            |
| Preporuka templatea                                     | B/C    | Treba lista templatea i gdje stoje (Drive). Čeka W.4 i odgovor klijenta.                                                           | 0,5 kad stignu |
| Agent piše Naboru na Slack i sam nađe zadnji sell sheet | C      | Treba Slack bot i pravila ko smije biti pitan. Poslije prelaska.                                                                   | poslije        |

### Ekran 5 — Chat

Reviewer ne vidi svrhu jer ponavlja početnu stranicu. Prijedlog: tab „Chat“ ostaje, ali otvara listu razgovora i zadnji razgovor, a novi razgovor počinje samo iz polja „Not sure where to start“ na Home. Ocjena A, 0,5 dana.

### Ekran 6 — Details (korak 2)

| Stavka                                                                      | Ocjena                  | Kako                                                                                                                                                                                                     | Dana |
| --------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| „Dates and approval“ prva u formi                                           | A                       | Promjena redoslijeda u `buildSections`. Čeka potvrdu: prva, ili odmah iza Basics.                                                                                                                        | 0,25 |
| Co-brands van ovog ekrana                                                   | A                       | Izbaciti iz `basics()`; ostaje u briefu ako ga chat prepozna.                                                                                                                                            | 0,1  |
| Key message obavezno                                                        | A                       | `required: true`.                                                                                                                                                                                        | 0,1  |
| Naslov, brend, cilj, publika, requester iz chata, uz mogućnost izmjene      | gotovo                  | Radi od W.1 („From your notes“). Provjeriti da pokriva svih pet polja.                                                                                                                                   | 0,25 |
| Forma se prilagođava vrsti, bez fiksnog bloka „Social media details“        | gotovo, treba pojasniti | Forma se već gradi po vrsti posla; blok na screenshotu je sekcija vrste „Social media“. Popravka: jasniji naslov sekcije i pregled svake vrste da nema nepotrebnih polja. Skraćivanje pitanja čeka W.10. | 0,5  |
| Fajlovi i referentni linkovi                                                | gotovo                  | Upload i polje za linkove postoje. Linkove pretvoriti u listu (više linkova).                                                                                                                            | 0,25 |
| Agent predlaže datume iz stvarnog trajanja sličnih poslova, s obrazloženjem | B                       | Trajanje po vrsti posla iz Master Boarda (kreirano → završeno), medijan, u radnim danima po Texasu. Dok historije nema: tabela uobičajenog trajanja po vrsti od Ane. Ovo je task W.6.                    | 2    |
| Priority i Creative freedom kao prijedlozi + napomena kad korisnik odstupi  | B                       | Priority slijedi iz roka (pravilo za hitno već postoji). Napomena „promijenjeno u odnosu na preporuku“ je UI.                                                                                            | 0,5  |

### Ekran 7 — Check and send (korak 3)

| Stavka                                                      | Ocjena | Kako                                                                                          | Dana |
| ----------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------- | ---- |
| Agent prvi kaže šta zahtjev zapravo jeste                   | A      | Jedan AI poziv nad briefom, sažetak na vrhu. Pravilo 4 ostaje: ne izmišlja.                   | 0,5  |
| Šta se dešava dalje (Monday, Drive, Slack)                  | A      | Statičan tekst prema uključenim integracijama.                                                | 0,1  |
| Blokada slanja kad nešto fali + gdje je agent sam popunio   | A      | `missingRequired` i oznaka izvora polja postoje. Dodati listu „ovo sam popunio ja, provjeri“. | 0,5  |
| Preporučeni brief napisan iz unosa                          | A      | AI prepiše brief; korisnik prihvati ili ostavi svoj. Obje verzije u `brief_versions`.         | 1    |
| Obavijesti na timelineu: moguće / nije moguće, s preporukom | B      | Ista logika kao prijedlog datuma (W.6).                                                       | 0,5  |
| „Ovo je već rađeno“ s linkom                                | B      | Ista pretraga kao kartice na ekranu 4 (task 3.4).                                             | 0,5  |
| Opterećenje tima                                            | B      | Broj otvorenih itema po osobi i brendu s Master Boarda.                                       | 1    |

### Ekran 8 — Request sent

| Stavka                                   | Ocjena | Kako                                         | Dana           |
| ---------------------------------------- | ------ | -------------------------------------------- | -------------- |
| Monday link                              | A      | ID itema već pišemo u `operations`.          | 0,25           |
| Drive link                               | C      | Čeka W.13 (org politika za service account). | 0,1 kad stigne |
| Slack link                               | C      | Čeka odobrenje bota (task 3.7).              | 0,1 kad stigne |
| Dvije akcije: svi zahtjevi, novi zahtjev | A      |                                              | 0,1            |

## Zajednički temelj za sve „B“ stavke

Većina B stavki čita iste podatke, pa ih treba napraviti jednom (ovo je W.5):

1. **Monday čitanje u našu bazu** — periodičan posao koji povuče iteme s Master Boarda: status, vrsta, brend, datumi, osoba, zadnji update. Samo čitanje; na Mondayu se ništa ne mijenja i ne briše. 1,5 dana.
2. **Mapiranje statusa** — Monday status → naše grupe (Pending, In progress, For review, Blocked, Closed). Treba tačna lista statusa s boarda. 0,5 dana.
3. **Pretraga ranijih radova** — pg_trgm nad naslovom, vrstom i brendom. 1 dan (dio je već računat gore).

Rizik: sandbox ima samo uzorak boarda (W.12), pa historija za trajanje i ranije radove neće biti stvarna dok ne dobijemo čitanje pravog Master Boarda ili export.

## Redoslijed

**Faza 1 — UI bez zavisnosti (oko 5 dana, 20.–26. 11.)**
Ekrani 1, 2 (bez Slacka i Monday statusa), 3, 5, 6 (redoslijed, co-brands, key message, linkovi), 8 (Monday link, akcije), glasovni unos, upute za brief.
Gotovo kad: reviewer na stagingu vidi novi Home, My requests i formu.

**Faza 2 — Agent na ekranu 4 i 7 bez historije (oko 3 dana, 27. 11.–1. 12.)**
Dopuna kratkih pojmova, sažetak agenta, preporučeni brief, lista „popunio sam ja“, blokada slanja.

**Faza 3 — Monday kontekst (oko 5 dana)**
Temelj (čitanje, statusi, pretraga), zatim: prave grupe statusa, „ko čeka šta“, kartice ranijih radova, „već rađeno“, prijedlog datuma i priority, opterećenje tima.

**Poslije 11. 12.**
Slack poruke na karticama, agent koji piše ljudima na Slack, preporuka templatea, Drive i Slack linkovi čim stignu pristupi.

## Sukob s rokom

Do 11. 12. ostaje oko 16 radnih dana, s Thanksgivingom 26. 11. Iz originalnog plana su još otvoreni: hitno odobrenje (3.5), u ime drugoga (3.6), Slack (3.7), email (3.8), uloge i vidljivost (4.2–4.4), admin stranice (4.5), migracija (4.7), pilot (sedmica 5). Feedback faze 1–3 su oko 13 dana, pa oboje ne staje.

Prijedlog: Faza 1 i 2 odmah (reviewer ih najviše vidi), a iz Faze 3 samo temelj, statusi i prijedlog datuma. Ostatak Faze 3 poslije prelaska, ili se pomjera nešto iz originalnog plana. To je odluka za Anu i Nabora.

## Pitanja za klijenta

1. Vodi li opcija „bez naloga“ na Public links flow? (pretpostavka: da)
2. Šta radi akcija „send a request“ na pending tasku na Home?
3. „Dates and approval“: prva u formi, ili odmah iza Basics?
4. Gdje sve trebaju opcije na klik umjesto kucanja?
5. Tačna lista statusa na Master Boardu i šta od toga znači Blocked, For review i Closed.
6. Možemo li dobiti čitanje pravog Master Boarda (ili export) za stvarna trajanja po vrsti posla? Ako ne, Ana daje tabelu uobičajenog trajanja.
7. Smije li alat čitati Slack poruke i u kojim kanalima? DM-ove ne preporučujemo.
8. Gdje su templatei (prezentacije, raniji radovi) koje treba preporučivati?
9. Feedback za ekrane 9–14 i screenshot ekrana 14.
10. Šta ima prednost do 11. 12.: ostatak feedbacka ili uloge, migracija i pilot?
