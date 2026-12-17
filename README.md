# UKC Tuzla – Evidencija kontrolnih pregleda (v1)

Odvojena React/Vite aplikacija za administrativno vođenje kontrolnih pregleda. Sadrži simulirane pacijente i osoblje. Nema stvarnih medicinskih podataka.

## Pokretanje demo aplikacije

```bash
npm install
npm run dev
```

Otvoriti lokalnu Vite adresu koju terminal prikaže (obično `http://localhost:5173`).

## Šta radi demo interfejs

- izbor simulirane korisničke uloge radi testiranja različitih pogleda
- pregled aktivnih zahtjeva i osnovnih statistika
- pretraga i filtriranje liste
- unos simuliranog pacijenta i kontrolnog zahtjeva
- evidencija ishoda poziva i automatska promjena statusa
- demo zakazivanje i provjera konflikta doktora/vremena
- evidencija dolaska i završetka pregleda
- arhiviranje zahtjeva uz zadržavanje profila i historije
- izvoz trenutno filtrirane liste u CSV
- izvještaji i prikaz simuliranih korisnika

Demo podaci su u memoriji browsera i vraćaju se na početne vrijednosti nakon osvježavanja stranice.

## Baza podataka

U korijenu projekta nalazi se `database/ukc_tuzla_database_v1.sql`. Skripta kreira PostgreSQL šemu `ukc`, tabele, indekse, procedure i simulirane zapise. Pokrenuti je u praznoj Neon PostgreSQL bazi kroz Neon SQL Editor.

## Važna razlika: demo i produkcija

Trenutni interfejs je funkcionalni prototip koji simulira tokove u browseru. Nije povezan s bazom i ne predstavlja autentifikovanu bolničku aplikaciju. Ne koristiti stvarne podatke pacijenata.

Prije produkcije potrebno je:
1. Implementirati autentifikaciju (npr. Auth0 ili drugi odobreni Identity Provider).
2. Serverski provjeravati ulogu i pripadnost odjelu na svakom API pozivu. Izbor uloge u demo UI nije sigurnosna kontrola.
3. Povezati UI sa Vercel serverless API rutama i Neon bazom.
4. Dodati RLS/ograničenja pristupa gdje su primjenjiva i testove koji dokazuju izolaciju podataka po ulozi.
5. Enkriptovati osjetljive identifikatore; ne prikupljati JMBG bez odobrenog pravnog i operativnog osnova.
6. Auditovati i pristup podacima, ne samo izmjene; definisati čuvanje, backup, oporavak i procedure incidenta.
7. Provesti sigurnosnu procjenu, testiranje i provjeru usklađenosti s važećim propisima BiH o zaštiti ličnih podataka.

## Tehnologije

- React + TypeScript + Vite
- PostgreSQL / Neon SQL schema
- Planirano ciljno okruženje: Vercel

## Napomena o organizacionim jedinicama

Seed sadrži 29 jedinica iz korisnički dostavljene liste. Administracija treba potvrditi koje jedinice stvarno vode kontrolne preglede i podesiti ambulante, odjele, specijalnosti, doktore i radna vremena.
