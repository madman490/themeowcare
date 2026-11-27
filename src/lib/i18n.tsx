import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "./types";

const sq = {
  "nav.find": "Gjej shërbime", "nav.bookings": "Rezervimet e mia", "nav.sitters": "Gjej punë", "nav.admin": "Admin",
  "nav.login": "Hyr", "nav.signup": "Regjistrohu", "nav.account": "Llogaria", "nav.logout": "Dil", "nav.notifications": "Njoftimet",

  "hero.eyebrow": "🐾 Nga ekipi i The Meowtel, hoteli i maceve në Tiranë",
  "hero.t1": "Kujdes i qetë për macen, ", "hero.t2": "në shtëpinë e saj.",
  "hero.lead": "Kujdestarë që duan vetëm macet, në gjithë Shqipërinë. Krahasoni profilet, çmimet dhe vlerësimet, takohuni falas, pastaj rezervoni.",
  "trust.1": "Vetëm mace", "trust.2": "Kujdestarë të verifikuar nga The Meowtel", "trust.3": "Foto pas çdo vizite", "trust.4": "Takim njohjeje falas",
  "search.title": "Ku dhe çfarë ju duhet?", "search.cta": "Shiko kujdestarët", "results.title": "Kujdestarët",
  "f.city": "Qyteti", "f.service": "Shërbimi", "f.maxPrice": "Çmimi maksimal (L)", "f.sort": "Rendit sipas", "f.verified": "Vetëm të verifikuar",
  "all.cities": "Të gjitha qytetet", "all.services": "Çdo shërbim",
  "sort.rating": "Vlerësimit", "sort.price": "Çmimit më të ulët", "sort.new": "Më të rinjve",
  "count.one": "1 kujdestar", "count.many": "{n} kujdestarë", "loading": "Duke ngarkuar…",
  "empty.none.t": "Ende nuk ka kujdestarë", "empty.none.p": "Jini i pari që krijon profilin në The Meowcare.", "empty.cta": "Bëhu kujdestar",
  "empty.filter.t": "Asnjë kujdestar me këto filtra", "empty.filter.p": "Provoni një qytet tjetër ose rrisni çmimin maksimal.", "empty.reset": "Hiq filtrat",
  "how.title": "Si funksionon",
  "how.1t": "Zgjidhni kujdestarin", "how.1p": "Filtroni sipas qytetit dhe shërbimit, lexoni profilet dhe vlerësimet e klientëve të tjerë.",
  "how.2t": "Dërgoni kërkesën", "how.2p": "Zgjidhni datat dhe shihni koston. Kujdestari ju përgjigjet dhe ju njofton me email.",
  "how.3t": "Takim njohjeje falas", "how.3p": "Kujdestari vjen në shtëpinë tuaj për të njohur macen, rutinën e saj dhe për të marrë çelësat.",
  "how.4t": "Udhëtoni të qetë", "how.4p": "Merrni foto dhe video pas çdo vizite. Pagesa bëhet direkt me kujdestarin.",
  "values.title": "Ndërtuar rreth një specieje, bërë si duhet.",
  "values.lead": "The Meowcare vjen nga e njëjta familje si The Meowtel. Të njëjtat parime, tani në shtëpinë tuaj.",
  "values.1t": "Vetëm mace", "values.1p": "Kujdestarët tanë janë specializuar për mace: rutina e qetë, lojë sipas karakterit dhe respekt për ritmin e çdo maceje.",
  "values.2t": "Kujdestarë të verifikuar", "values.2p": "Ekipi i The Meowtel takon çdo kujdestar para se t'i japë shenjën e verifikimit.",
  "values.3t": "Çmime të ndershme", "values.3p": "Çdo kujdestar vendos çmimet e veta në Lek, të dukshme që në fillim. Asnjë pagesë online, asnjë tarifë e fshehur.",
  "hotel.title": "Preferoni një hotel për macen?",
  "hotel.p": "The Meowtel është hoteli i parë dhe i vetëm për mace në Tiranë: suita private me xham, kujdes 24/7 dhe foto 3 herë në ditë.",
  "hotel.cta": "Vizitoni The Meowtel →",
  "footer": "Pjesë e familjes The Meowtel · Kujdes me dashuri për macet e Shqipërisë",

  "svc.short": "Vizitë e shkurtër (30 min)", "svc.long": "Vizitë e gjatë (60 min)", "svc.night": "Qëndrim nate", "svc.meds": "Dhënie ilaçesh",
  "svcShort.short": "Vizitë 30 min", "svcShort.long": "Vizitë 60 min", "svcShort.night": "Natë", "svcShort.meds": "Ilaçe",
  "unit.short": "/ vizitë", "unit.long": "/ vizitë", "unit.night": "/ natë", "unit.meds": "/ herë",
  "from": "nga", "perVisit": "për vizitë",
  "verified": "I verifikuar", "verified.long": "I verifikuar nga The Meowtel",
  "noReviews": "Pa vlerësime ende", "review1": "vlerësim", "reviewN": "vlerësime",
  "years": "{n} vite përvojë", "year1": "1 vit përvojë", "maxCats": "Deri në {n} mace", "ownCats": "Ka mace vetë", "holidays": "Punon gjatë festave",
  "skills": "Ilaçe që di të japë", "skill.pills": "Pilula", "skill.drops": "Pika sysh/veshi", "skill.injections": "Injeksione / insulinë", "skill.fluids": "Serum nën lëkurë",
  "lang.sq": "Shqip", "lang.en": "Anglisht", "lang.it": "Italisht", "lang.el": "Greqisht", "lang.de": "Gjermanisht",
  "about": "Rreth meje", "prices": "Çmimet", "extraCat": "Çdo mace shtesë", "back": "← Të gjithë kujdestarët", "notFound": "Ky kujdestar nuk u gjet.",
  "avail.summary": "Ditët e punës", "avail.nextBlocked": "Ditë të zëna",
  "health.t": "Para rezervimit", "health.1": "Macja duhet të jetë e vaksinuar (tërbimi dhe trivalentja FVRCP).",
  "health.2": "Bëni takimin falas të njohjes para datës së parë.", "health.3": "Pagesa bëhet direkt me kujdestarin, kurrë online.",
  "reviews.title": "Vlerësimet",

  "book.title": "Kërko rezervim", "book.service": "Shërbimi", "book.from": "Nga data", "book.to": "Deri më", "book.cats": "Numri i maceve",
  "book.visits": "Vizita në ditë", "book.meds": "Macja merr ilaçe", "book.name": "Emri juaj", "book.phone": "Telefoni juaj",
  "book.phoneHint": "Kujdestari e sheh numrin tuaj vetëm pasi ta pranojë rezervimin.", "book.contactAfter": "Numri i kujdestarit ju shfaqet te Paneli, pasi ai ta pranojë rezervimin tuaj.", "req.phoneAfter": "Shfaqet pasi ta pranoni", "book.notes": "Rreth maces (emri, ushqimi, karakteri)",
  "book.est": "Kosto e përafërt", "book.days": "ditë", "book.nights": "net", "book.pick": "Zgjidhni datat për të parë koston.",
  "book.badDates": "Data e mbarimit duhet të jetë pas datës së fillimit.", "book.unavail": "Kujdestari nuk punon në këto data:",
  "book.note": "Çmimi përfundimtar konfirmohet me kujdestarin.", "book.request": "Dërgo kërkesën për rezervim",
  "book.sent": "Kërkesa u dërgua! Kujdestari do t'ju përgjigjet. Ndiqeni te \"Rezervimet e mia\".",
  "book.signin": "Hyni ose regjistrohuni për të dërguar kërkesë.", "book.own": "Ky është profili juaj si kujdestar.",
  "book.needContact": "Shkruani emrin dhe një numër telefoni të vlefshëm.", "book.wa": "Shkruaji në WhatsApp",

  "auth.loginTitle": "Hyni në llogari", "auth.signupTitle": "Krijoni llogari", "auth.email": "Email", "auth.password": "Fjalëkalimi",
  "auth.name": "Emri dhe mbiemri", "auth.asSitter": "Dua të ofroj kujdes për mace (kujdestar)", "auth.login": "Hyr", "auth.signup": "Krijo llogarinë",
  "auth.toSignup": "Nuk keni llogari? Regjistrohuni", "auth.toLogin": "Keni llogari? Hyni", "auth.forgot": "Keni harruar fjalëkalimin?",
  "auth.resetSent": "Nëse ky email ka llogari, ju dërguam një lidhje për të ndryshuar fjalëkalimin.",
  "auth.checkEmail": "Ju dërguam një email konfirmimi. Hapni lidhjen në email dhe pastaj hyni.",
  "auth.passwordHint": "Të paktën 8 karaktere.", "auth.needEmail": "Shkruani email-in tuaj më lart.",
  "auth.newPassword": "Fjalëkalimi i ri", "auth.setPassword": "Ruaj fjalëkalimin e ri", "auth.passwordSaved": "Fjalëkalimi u ndryshua.",
  "auth.consentA": "Duke krijuar llogarinë, pranoni ", "auth.consentTerms": "Kushtet e Përdorimit", "auth.consentAnd": " dhe ",
  "auth.consentPrivacy": "Politikën e Privatësisë", "auth.consentEnd": ".",
  "legal.privacy": "Privatësia", "legal.terms": "Kushtet e përdorimit",

  "st.pending": "Në pritje", "st.accepted": "E pranuar", "st.declined": "E refuzuar", "st.cancelled": "E anuluar", "st.completed": "E përfunduar",
  "trips.title": "Rezervimet e mia", "trips.lead": "Rezervimet tuaja me kujdestarët dhe statusi i secilës.",
  "trips.none.t": "Ende asnjë rezervim", "trips.none.p": "Zgjidhni një kujdestar dhe dërgoni kërkesën e parë.",
  "trips.dates": "Datat", "trips.wa": "Shkruaji kujdestarit", "trips.cancel": "Anulo", "trips.cancelConfirm": "Kliko sërish për ta anuluar",
  "rev.add": "Lini një vlerësim", "rev.text": "Si ishte përvoja juaj?", "rev.save": "Publiko vlerësimin", "rev.saved": "Faleminderit! Vlerësimi u publikua.",
  "rev.yours": "Vlerësimi juaj", "rev.pick": "Zgjidhni nga 1 deri në 5 yje.",

  "dash.title": "Profili im si kujdestar", "dash.lead": "Menaxhoni profilin, çmimet, ditët kur jeni të lirë dhe njoftimet nga ne.",
  "dash.bookings": "Rezervimet", "dash.avail": "Disponueshmëria", "dash.profile": "Profili & çmimet", "dash.news": "Njoftimet nga ne",
  "join.title": "Bëhu kujdestar maceje", "join.lead": "Krijoni profilin tuaj falas, vendosni çmimet tuaja dhe merrni kërkesa nga pronarë macesh në qytetin tuaj.",
  "join.signin": "Për t'u bërë kujdestar, fillimisht krijoni një llogari ose hyni.",
  "join.verifyT": "Si merret shenja \"I verifikuar\"",
  "join.verifyP": "Pasi ruani profilin, ekipi i The Meowtel ju kontakton në WhatsApp për një takim të shkurtër njohjeje. Pas takimit, profili juaj merr shenjën e verifikimit dhe shfaqet më lart te klientët.",
  "j.photo": "Foto e profilit", "j.photoHint": "JPG, PNG ose WebP, deri në 5 MB.", "j.photoUpload": "Ngarko foto", "j.photoUploading": "Duke ngarkuar…",
  "j.name": "Emri që shfaqet", "j.wa": "Numri i WhatsApp", "j.waHint": "Klientët e shohin vetëm pasi t'ua pranoni rezervimin.",
  "j.areas": "Lagjet ku punoni", "j.areasPh": "p.sh. Blloku, Komuna e Parisit",
  "j.tagline": "Një fjali që ju përshkruan", "j.taglinePh": "p.sh. Kujdes i qetë për mace të turpshme",
  "j.bio": "Rreth jush", "j.bioPh": "Përvoja juaj me macet, pse ju pëlqen kjo punë, çfarë ofroni…",
  "j.years": "Vite përvojë me mace", "j.maxCats": "Maksimumi i maceve për shtëpi",
  "j.services": "Shërbimet dhe çmimet (Lek)", "j.extraCat": "Shtesë për çdo mace tjetër", "j.skills": "Çfarë dini të jepni", "j.langs": "Gjuhët që flisni",
  "j.ownCats": "Kam mace të miat", "j.holidays": "Punoj edhe gjatë festave", "j.listed": "Profili im është i dukshëm dhe pranoj rezervime",
  "j.save": "Ruaj profilin", "j.saved": "Profili u ruajt.",
  "j.errName": "Shkruani emrin tuaj.", "j.errWa": "Shkruani një numër WhatsApp të vlefshëm, p.sh. +355 69 123 4567.",
  "j.errSvc": "Zgjidhni të paktën një shërbim (vizitë ose natë) dhe vendosni çmimin.",
  "inbox.none.t": "Ende asnjë kërkesë", "inbox.none.p": "Kur një klient ju dërgon kërkesë, ajo shfaqet këtu dhe ju vjen me email.",
  "req.phone": "Telefoni", "req.notes": "Shënime", "req.meds": "Ilaçe", "req.received": "Marrë më", "yes": "Po",
  "act.accept": "Prano", "act.decline": "Refuzo", "act.done": "Shëno si të përfunduar", "act.waClient": "Shkruaji klientit në WhatsApp",
  "avail.weekdays": "Ditët që punoni", "avail.weekdaysP": "Klientët nuk mund të kërkojnë rezervim në ditët që nuk punoni.",
  "avail.dates": "Ditë të zëna", "avail.datesP": "Klikoni një datë për ta shënuar si të zënë (p.sh. pushime). Klikoni sërish për ta liruar.",
  "avail.save": "Ruaj disponueshmërinë", "avail.saved": "Disponueshmëria u ruajt.", "avail.unsaved": "Ndryshime të paruajtura",
  "avail.free": "E lirë", "avail.blocked": "E zënë", "avail.off": "Nuk punoj", "avail.booked": "Rezervim i pranuar",
  "avail.prev": "Muaji i kaluar", "avail.next": "Muaji tjetër",
  "dow.1": "Hën", "dow.2": "Mar", "dow.3": "Mër", "dow.4": "Enj", "dow.5": "Pre", "dow.6": "Sht", "dow.0": "Die",
  "news.none": "Ende asnjë njoftim nga ekipi.",

  "acc.title": "Llogaria ime", "acc.lead": "Të dhënat tuaja dhe si doni të njoftoheni.", "acc.name": "Emri dhe mbiemri", "acc.phone": "Telefoni",
  "acc.language": "Gjuha e email-eve", "acc.emailNotif": "Më dërgo email për rezervimet dhe njoftimet", "acc.save": "Ruaj", "acc.saved": "U ruajt.",
  "acc.email": "Email-i i llogarisë", "acc.changePassword": "Ndrysho fjalëkalimin",
  "del.title": "Fshi llogarinë", "del.button": "Fshi llogarinë përgjithmonë",
  "del.lead": "Fshihen llogaria, rezervimet, vlerësimet dhe kërkesat tuaja. Kjo nuk kthehet mbrapsht.",
  "del.leadSitter": "Fshihen llogaria, profili juaj si kujdestar me foton, rezervimet (edhe ato të klientëve tuaj), vlerësimet dhe kërkesat. Kjo nuk kthehet mbrapsht.",
  "del.type": "Për ta konfirmuar, shkruani email-in tuaj: {email}",

  "n.title": "Njoftimet", "n.empty": "Asnjë njoftim ende.", "n.markAll": "Shëno të gjitha si të lexuara",
  "n.booking_new": "Kërkesë e re nga {client}: {service}, {dates}",
  "n.booking_accepted": "{sitter} pranoi rezervimin tuaj për {dates}",
  "n.booking_declined": "{sitter} nuk mund ta pranojë rezervimin për {dates}",
  "n.booking_completed": "Rezervimi me {sitter} përfundoi. Lini një vlerësim!",
  "n.booking_cancelled": "{client} anuloi rezervimin për {dates}",
  "n.announcement": "Njoftim nga The Meowcare: {title}",
  "n.sitter_verified": "Urime! Profili juaj u verifikua nga The Meowtel.",
  "n.job_application": "{sitter} aplikoi për kërkesën tuaj ({dates})",
  "n.job_hired": "{client} ju zgjodhi për {service}, {dates}",
  "n.job_declined": "Kërkesa e {client} për {dates} nuk është më e hapur",

  "nav.requests": "Kërkesat e mia", "nav.myJobs": "Punët e mia", "my.sitterLead": "Rezervimet që klientët kanë bërë me ju. Pranojini, refuzojini ose shënojini si të përfunduara.", "my.asClient": "Rezervimet që keni bërë si klient", "myjobs.find": "Gjej punë", "myjobs.lead": "Punët ku keni aplikuar dhe ato ku jeni zgjedhur.", "myjobs.none.t": "Ende asnjë aplikim", "myjobs.none.p": "Gjeni një kërkesë të hapur dhe aplikoni me çmimin tuaj.", "nav.dashboard": "Paneli", "my.title": "Paneli im", "nav.sitterProfile": "Profili im si kujdestar", "nav.becomeSitter": "Bëhu kujdestar",
  "jst.open": "E hapur", "jst.filled": "U gjet kujdestar", "jst.closed": "E mbyllur",
  "ast.pending": "Në pritje", "ast.accepted": "U zgjodhët", "ast.declined": "Nuk u zgjodh", "ast.chosen": "I zgjedhur",

  "post.cta": "Ose postoni një kërkesë dhe lërini kujdestarët t'ju gjejnë →",
  "post.bandT": "Nuk keni kohë të zgjidhni?",
  "post.bandP": "Postoni një kërkesë me datat dhe macet tuaja. Kujdestarët aplikojnë me çmimin e tyre dhe ju zgjidhni.",
  "post.btn": "Posto një kërkesë", "post.title": "Postoni një kërkesë",
  "post.lead": "Kujdestarët e The Meowcare e shohin kërkesën dhe aplikojnë me çmimin e tyre. Ju zgjidhni.",
  "post.area": "Zona (p.sh. Blloku, Kombinat)", "post.budget": "Buxheti total (L, opsional)",
  "post.budgetHint": "Kujdestarët propozojnë çmimin e tyre, por e shohin buxhetin tuaj.",
  "post.notes": "Rreth maces dhe çfarë ju duhet",
  "post.notesHint": "Kujdestarët e shohin këtë. Mos shkruani adresën e saktë apo telefonin.",
  "post.submit": "Posto kërkesën", "post.signin": "Hyni ose regjistrohuni për të postuar një kërkesë.", "post.needCity": "Zgjidhni qytetin.", "post.needDates": "Zgjidhni datat.",

  "reqs.title": "Kërkesat e mia", "reqs.lead": "Kërkesat që keni postuar dhe kujdestarët që kanë aplikuar.",
  "reqs.none.t": "Ende asnjë kërkesë", "reqs.none.p": "Postoni një kërkesë dhe kujdestarët do të aplikojnë.",
  "reqs.apps": "Aplikimet", "reqs.noApps": "Ende asnjë aplikim. Do t'ju njoftojmë kur të aplikojë dikush.",
  "reqs.price": "Çmimi i propozuar", "reqs.choose": "Zgjidh këtë kujdestar", "reqs.confirm": "Konfirmo zgjedhjen",
  "reqs.confirmP": "Pasi ta zgjidhni, kujdestari sheh emrin dhe telefonin tuaj. Aplikimet e tjera refuzohen.",
  "reqs.hired": "U rezervua! Detajet janë te \"Rezervimet e mia\".",
  "reqs.close": "Mbyll kërkesën", "reqs.closeConfirm": "Kliko sërish për ta mbyllur",
  "reqs.budget": "Buxheti", "reqs.area": "Zona", "reqs.posted": "Postuar më", "reqs.viewBooking": "Shiko rezervimin",
  "reqs.back": "Mbrapa",

  "jobs.title": "Gjej punë", "jobs.lead": "Kërkesat e hapura nga pronarët e maceve. Aplikoni me çmimin tuaj dhe një mesazh të shkurtër.",
  "jobs.signin": "Hyni si kujdestar për të parë kërkesat për punë.",
  "jobs.needSitter.t": "Krijoni profilin tuaj si kujdestar",
  "jobs.needSitter.p": "Kërkesat për punë i shohin vetëm kujdestarët. Plotësoni profilin dhe filloni të aplikoni.",
  "jobs.hidden": "Profili juaj është i fshehur. Bëjeni të dukshëm te profili për të aplikuar.",
  "jobs.none.t": "Asnjë kërkesë e hapur", "jobs.none.p": "Provoni një qytet tjetër ose kthehuni më vonë.",
  "jobs.mine": "Aplikimet e mia", "jobs.open": "Kërkesat e hapura", "jobs.client": "Klienti",
  "jobs.apply": "Apliko", "jobs.yourPrice": "Çmimi juaj total (L)", "jobs.message": "Mesazh për klientin",
  "jobs.messagePh": "P.sh. përvoja juaj dhe kur jeni e lirë për takimin e njohjes",
  "jobs.send": "Dërgo aplikimin", "jobs.sent": "Aplikimi u dërgua! Do t'ju njoftojmë kur klienti të zgjedhë.",
  "jobs.needPrice": "Shkruani çmimin tuaj (të paktën 100 L).",
  "jobs.withdraw": "Tërhiq aplikimin", "jobs.withdrawConfirm": "Kliko sërish për ta tërhequr",
  "jobs.applied": "Keni aplikuar me {price}",
  "dash.isVerified": "Profili juaj është i verifikuar nga The Meowtel. Klientët e shohin shenjën dhe ju shfaqeni më lart në kërkim.",

  "adm.title": "Paneli i administratorit", "adm.lead": "Dërgoni njoftime te kujdestarët, menaxhoni verifikimet dhe shikoni rezervimet.",
  "adm.sitters": "Kujdestarë", "adm.verified": "Të verifikuar", "adm.bookings": "Rezervime", "adm.anns": "Njoftime",
  "adm.sendT": "Dërgo një njoftim kujdestarëve", "adm.annTitle": "Titulli", "adm.annBody": "Mesazhi", "adm.send": "Dërgo njoftimin",
  "adm.sent": "Njoftimi u dërgua te të gjithë kujdestarët.", "adm.needTitle": "Shkruani një titull.",
  "adm.annsT": "Njoftimet e dërguara", "adm.sittersT": "Kujdestarët", "adm.bookingsT": "Rezervimet e fundit",
  "adm.verify": "Jepi shenjën e verifikimit", "adm.unverify": "Hiq verifikimin", "adm.delete": "Fshi", "adm.confirm": "Kliko sërish", "adm.open": "Shiko profilin",
  "adm.hidden": "I fshehur",

  "saving": "Duke ruajtur…", "error": "Diçka nuk shkoi. Provoni përsëri.", "needLogin": "Duhet të hyni në llogari për këtë faqe.",
  "page404": "Kjo faqe nuk ekziston.", "home": "Kthehu në faqen kryesore",
};

type Key = keyof typeof sq;

const en: Record<Key, string> = {
  "nav.find": "Find Services", "nav.bookings": "My bookings", "nav.sitters": "Find Jobs", "nav.admin": "Admin",
  "nav.login": "Log in", "nav.signup": "Sign up", "nav.account": "Account", "nav.logout": "Log out", "nav.notifications": "Notifications",

  "hero.eyebrow": "🐾 From the team behind The Meowtel, Tirana's cat hotel",
  "hero.t1": "Calm care for your cat, ", "hero.t2": "in their own home.",
  "hero.lead": "Cats-only sitters across Albania. Compare profiles, prices and reviews, meet for free, then book.",
  "trust.1": "Cats only", "trust.2": "Sitters verified by The Meowtel", "trust.3": "Photos after every visit", "trust.4": "Free meet & greet",
  "search.title": "Where and what do you need?", "search.cta": "See sitters", "results.title": "Sitters",
  "f.city": "City", "f.service": "Service", "f.maxPrice": "Max price (L)", "f.sort": "Sort by", "f.verified": "Verified only",
  "all.cities": "All cities", "all.services": "Any service",
  "sort.rating": "Rating", "sort.price": "Lowest price", "sort.new": "Newest",
  "count.one": "1 sitter", "count.many": "{n} sitters", "loading": "Loading…",
  "empty.none.t": "No sitters yet", "empty.none.p": "Be the first to create a profile on The Meowcare.", "empty.cta": "Become a sitter",
  "empty.filter.t": "No sitters match these filters", "empty.filter.p": "Try another city or raise the maximum price.", "empty.reset": "Clear filters",
  "how.title": "How it works",
  "how.1t": "Choose a sitter", "how.1p": "Filter by city and service, read profiles and other clients' reviews.",
  "how.2t": "Send your request", "how.2p": "Pick your dates and see the cost. The sitter replies and you get an email.",
  "how.3t": "Free meet & greet", "how.3p": "The sitter visits your home to meet your cat, learn their routine and pick up the keys.",
  "how.4t": "Travel worry-free", "how.4p": "Get photos and videos after every visit. You pay the sitter directly.",
  "values.title": "Built around one species, done right.",
  "values.lead": "The Meowcare comes from the same family as The Meowtel. The same principles, now in your home.",
  "values.1t": "Cats only", "values.1p": "Our sitters specialise in cats: calm routines, play matched to personality and respect for every cat's own pace.",
  "values.2t": "Verified sitters", "values.2p": "The Meowtel team meets every sitter before giving them the verified badge.",
  "values.3t": "Honest pricing", "values.3p": "Every sitter sets their own prices in Lek, visible up front. No online payments, no hidden fees.",
  "hotel.title": "Prefer a hotel stay?",
  "hotel.p": "The Meowtel is Tirana's first and only cat hotel: private glass-front suites, 24/7 care and photos 3 times a day.",
  "hotel.cta": "Visit The Meowtel →",
  "footer": "Part of The Meowtel family · Loving care for Albania's cats",

  "svc.short": "Short visit (30 min)", "svc.long": "Long visit (60 min)", "svc.night": "Overnight stay", "svc.meds": "Giving medication",
  "svcShort.short": "30-min visit", "svcShort.long": "60-min visit", "svcShort.night": "Overnight", "svcShort.meds": "Medication",
  "unit.short": "/ visit", "unit.long": "/ visit", "unit.night": "/ night", "unit.meds": "/ time",
  "from": "from", "perVisit": "per visit",
  "verified": "Verified", "verified.long": "Verified by The Meowtel",
  "noReviews": "No reviews yet", "review1": "review", "reviewN": "reviews",
  "years": "{n} years of experience", "year1": "1 year of experience", "maxCats": "Up to {n} cats", "ownCats": "Has cats", "holidays": "Works on holidays",
  "skills": "Medication skills", "skill.pills": "Pills", "skill.drops": "Eye/ear drops", "skill.injections": "Injections / insulin", "skill.fluids": "Subcutaneous fluids",
  "lang.sq": "Albanian", "lang.en": "English", "lang.it": "Italian", "lang.el": "Greek", "lang.de": "German",
  "about": "About me", "prices": "Prices", "extraCat": "Each extra cat", "back": "← All sitters", "notFound": "This sitter was not found.",
  "avail.summary": "Working days", "avail.nextBlocked": "Unavailable dates",
  "health.t": "Before you book", "health.1": "Your cat must be vaccinated (rabies and the FVRCP trivalent).",
  "health.2": "Do the free meet & greet before the first date.", "health.3": "You pay the sitter directly, never online.",
  "reviews.title": "Reviews",

  "book.title": "Request a booking", "book.service": "Service", "book.from": "From", "book.to": "Until", "book.cats": "Number of cats",
  "book.visits": "Visits per day", "book.meds": "My cat takes medication", "book.name": "Your name", "book.phone": "Your phone",
  "book.phoneHint": "The sitter sees your number only after accepting your booking.", "book.contactAfter": "You'll see the sitter's number in your Dashboard once they accept your booking.", "req.phoneAfter": "Shown once you accept", "book.notes": "About your cat (name, food, personality)",
  "book.est": "Estimated cost", "book.days": "days", "book.nights": "nights", "book.pick": "Choose dates to see the cost.",
  "book.badDates": "The end date must be after the start date.", "book.unavail": "The sitter doesn't work on these dates:",
  "book.note": "The final price is confirmed with the sitter.", "book.request": "Send booking request",
  "book.sent": "Request sent! The sitter will reply. Follow it under \"My bookings\".",
  "book.signin": "Log in or sign up to send a request.", "book.own": "This is your own sitter profile.",
  "book.needContact": "Enter your name and a valid phone number.", "book.wa": "Message on WhatsApp",

  "auth.loginTitle": "Log in", "auth.signupTitle": "Create an account", "auth.email": "Email", "auth.password": "Password",
  "auth.name": "Full name", "auth.asSitter": "I want to offer cat sitting (sitter)", "auth.login": "Log in", "auth.signup": "Create account",
  "auth.toSignup": "No account? Sign up", "auth.toLogin": "Have an account? Log in", "auth.forgot": "Forgot your password?",
  "auth.resetSent": "If this email has an account, we sent a link to change the password.",
  "auth.checkEmail": "We sent you a confirmation email. Open the link in it, then log in.",
  "auth.passwordHint": "At least 8 characters.", "auth.needEmail": "Enter your email above.",
  "auth.newPassword": "New password", "auth.setPassword": "Save new password", "auth.passwordSaved": "Password changed.",
  "auth.consentA": "By creating an account, you accept the ", "auth.consentTerms": "Terms of Use", "auth.consentAnd": " and the ",
  "auth.consentPrivacy": "Privacy Policy", "auth.consentEnd": ".",
  "legal.privacy": "Privacy", "legal.terms": "Terms of use",

  "st.pending": "Pending", "st.accepted": "Accepted", "st.declined": "Declined", "st.cancelled": "Cancelled", "st.completed": "Completed",
  "trips.title": "My bookings", "trips.lead": "Your bookings with sitters and where each one stands.",
  "trips.none.t": "No bookings yet", "trips.none.p": "Choose a sitter and send your first request.",
  "trips.dates": "Dates", "trips.wa": "Message the sitter", "trips.cancel": "Cancel", "trips.cancelConfirm": "Click again to cancel",
  "rev.add": "Leave a review", "rev.text": "How was your experience?", "rev.save": "Post review", "rev.saved": "Thank you! Your review is live.",
  "rev.yours": "Your review", "rev.pick": "Choose 1 to 5 stars.",

  "dash.title": "My sitter profile", "dash.lead": "Manage your profile, prices, the days you're free and updates from us.",
  "dash.bookings": "Bookings", "dash.avail": "Availability", "dash.profile": "Profile & prices", "dash.news": "Updates from us",
  "join.title": "Become a cat sitter", "join.lead": "Create your free profile, set your own prices and get requests from cat owners in your city.",
  "join.signin": "To become a sitter, first create an account or log in.",
  "join.verifyT": "How to get the \"Verified\" badge",
  "join.verifyP": "After you save your profile, The Meowtel team contacts you on WhatsApp for a short meeting. After it, your profile gets the verified badge and shows higher for clients.",
  "j.photo": "Profile photo", "j.photoHint": "JPG, PNG or WebP, up to 5 MB.", "j.photoUpload": "Upload photo", "j.photoUploading": "Uploading…",
  "j.name": "Display name", "j.wa": "WhatsApp number", "j.waHint": "Clients see it only after you accept their booking.",
  "j.areas": "Neighbourhoods you cover", "j.areasPh": "e.g. Blloku, Komuna e Parisit",
  "j.tagline": "One line that describes you", "j.taglinePh": "e.g. Calm care for shy cats",
  "j.bio": "About you", "j.bioPh": "Your experience with cats, why you enjoy this work, what you offer…",
  "j.years": "Years of experience with cats", "j.maxCats": "Max cats per home",
  "j.services": "Services and prices (Lek)", "j.extraCat": "Extra for each additional cat", "j.skills": "What you can give", "j.langs": "Languages you speak",
  "j.ownCats": "I have cats of my own", "j.holidays": "I also work on holidays", "j.listed": "My profile is visible and I accept bookings",
  "j.save": "Save profile", "j.saved": "Profile saved.",
  "j.errName": "Enter your name.", "j.errWa": "Enter a valid WhatsApp number, e.g. +355 69 123 4567.",
  "j.errSvc": "Choose at least one service (visit or overnight) and set its price.",
  "inbox.none.t": "No requests yet", "inbox.none.p": "When a client sends you a request, it shows up here and you get an email.",
  "req.phone": "Phone", "req.notes": "Notes", "req.meds": "Medication", "req.received": "Received", "yes": "Yes",
  "act.accept": "Accept", "act.decline": "Decline", "act.done": "Mark as completed", "act.waClient": "Message the client on WhatsApp",
  "avail.weekdays": "Days you work", "avail.weekdaysP": "Clients can't request bookings on days you don't work.",
  "avail.dates": "Unavailable dates", "avail.datesP": "Click a date to mark it unavailable (e.g. holidays). Click again to free it.",
  "avail.save": "Save availability", "avail.saved": "Availability saved.", "avail.unsaved": "Unsaved changes",
  "avail.free": "Free", "avail.blocked": "Unavailable", "avail.off": "Not working", "avail.booked": "Accepted booking",
  "avail.prev": "Previous month", "avail.next": "Next month",
  "dow.1": "Mon", "dow.2": "Tue", "dow.3": "Wed", "dow.4": "Thu", "dow.5": "Fri", "dow.6": "Sat", "dow.0": "Sun",
  "news.none": "No updates from the team yet.",

  "acc.title": "My account", "acc.lead": "Your details and how you want to be notified.", "acc.name": "Full name", "acc.phone": "Phone",
  "acc.language": "Email language", "acc.emailNotif": "Email me about bookings and updates", "acc.save": "Save", "acc.saved": "Saved.",
  "acc.email": "Account email", "acc.changePassword": "Change password",
  "del.title": "Delete account", "del.button": "Delete my account forever",
  "del.lead": "This deletes your account, bookings, reviews and requests. It can't be undone.",
  "del.leadSitter": "This deletes your account, your sitter profile and photo, your bookings (including your clients' bookings with you), reviews and requests. It can't be undone.",
  "del.type": "To confirm, type your email: {email}",

  "n.title": "Notifications", "n.empty": "No notifications yet.", "n.markAll": "Mark all as read",
  "n.booking_new": "New request from {client}: {service}, {dates}",
  "n.booking_accepted": "{sitter} accepted your booking for {dates}",
  "n.booking_declined": "{sitter} can't take your booking for {dates}",
  "n.booking_completed": "Your booking with {sitter} is complete. Leave a review!",
  "n.booking_cancelled": "{client} cancelled the booking for {dates}",
  "n.announcement": "Update from The Meowcare: {title}",
  "n.sitter_verified": "Congratulations! Your profile is now verified by The Meowtel.",
  "n.job_application": "{sitter} applied to your request ({dates})",
  "n.job_hired": "{client} chose you for {service}, {dates}",
  "n.job_declined": "{client}'s request for {dates} is no longer open",

  "nav.requests": "My requests", "nav.myJobs": "My jobs", "my.sitterLead": "Bookings clients have made with you. Accept, decline or mark them as done.", "my.asClient": "Bookings you made as a client", "myjobs.find": "Find job", "myjobs.lead": "The jobs you've applied to and the ones you got.", "myjobs.none.t": "No applications yet", "myjobs.none.p": "Find an open request and apply with your price.", "nav.dashboard": "Dashboard", "my.title": "My dashboard", "nav.sitterProfile": "My sitter profile", "nav.becomeSitter": "Become a sitter",
  "jst.open": "Open", "jst.filled": "Sitter found", "jst.closed": "Closed",
  "ast.pending": "Waiting", "ast.accepted": "You were chosen", "ast.declined": "Not chosen", "ast.chosen": "Chosen",

  "post.cta": "Or post a request and let sitters come to you →",
  "post.bandT": "No time to choose?",
  "post.bandP": "Post a request with your dates and cats. Sitters apply with their price, and you pick one.",
  "post.btn": "Post a request", "post.title": "Post a request",
  "post.lead": "Sitters on The Meowcare see your request and apply with their price. You choose.",
  "post.area": "Area (e.g. Blloku, Kombinat)", "post.budget": "Total budget (L, optional)",
  "post.budgetHint": "Sitters propose their own price, but they can see your budget.",
  "post.notes": "About your cat and what you need",
  "post.notesHint": "Sitters can see this. Don't include your exact address or phone number.",
  "post.submit": "Post request", "post.signin": "Log in or sign up to post a request.", "post.needCity": "Choose a city.", "post.needDates": "Choose the dates.",

  "reqs.title": "My requests", "reqs.lead": "The requests you've posted and the sitters who applied.",
  "reqs.none.t": "No requests yet", "reqs.none.p": "Post a request and sitters will apply.",
  "reqs.apps": "Applications", "reqs.noApps": "No applications yet. We'll let you know when someone applies.",
  "reqs.price": "Proposed price", "reqs.choose": "Choose this sitter", "reqs.confirm": "Confirm choice",
  "reqs.confirmP": "Once you choose, the sitter sees your name and phone number. The other applications are declined.",
  "reqs.hired": "Booked! The details are under \"My bookings\".",
  "reqs.close": "Close request", "reqs.closeConfirm": "Click again to close",
  "reqs.budget": "Budget", "reqs.area": "Area", "reqs.posted": "Posted", "reqs.viewBooking": "View booking",
  "reqs.back": "Back",

  "jobs.title": "Find jobs", "jobs.lead": "Open requests from cat owners. Apply with your price and a short message.",
  "jobs.signin": "Log in as a sitter to see job requests.",
  "jobs.needSitter.t": "Create your sitter profile",
  "jobs.needSitter.p": "Only sitters can see job requests. Fill in your profile and start applying.",
  "jobs.hidden": "Your profile is hidden. Make it visible in your profile to apply.",
  "jobs.none.t": "No open requests", "jobs.none.p": "Try another city or check back later.",
  "jobs.mine": "My applications", "jobs.open": "Open requests", "jobs.client": "Client",
  "jobs.apply": "Apply", "jobs.yourPrice": "Your total price (L)", "jobs.message": "Message to the client",
  "jobs.messagePh": "E.g. your experience and when you can meet",
  "jobs.send": "Send application", "jobs.sent": "Application sent! We'll let you know when the client decides.",
  "jobs.needPrice": "Enter your price (at least 100 L).",
  "jobs.withdraw": "Withdraw", "jobs.withdrawConfirm": "Click again to withdraw",
  "jobs.applied": "You applied with {price}",
  "dash.isVerified": "Your profile is verified by The Meowtel. Clients see the badge and you show up higher in search.",

  "adm.title": "Admin dashboard", "adm.lead": "Send updates to sitters, manage verification and see bookings.",
  "adm.sitters": "Sitters", "adm.verified": "Verified", "adm.bookings": "Bookings", "adm.anns": "Updates",
  "adm.sendT": "Send an update to sitters", "adm.annTitle": "Title", "adm.annBody": "Message", "adm.send": "Send update",
  "adm.sent": "Update sent to all sitters.", "adm.needTitle": "Enter a title.",
  "adm.annsT": "Sent updates", "adm.sittersT": "Sitters", "adm.bookingsT": "Latest bookings",
  "adm.verify": "Give verified badge", "adm.unverify": "Remove verification", "adm.delete": "Delete", "adm.confirm": "Click again", "adm.open": "View profile",
  "adm.hidden": "Hidden",

  "saving": "Saving…", "error": "Something went wrong. Please try again.", "needLogin": "You need to log in to see this page.",
  "page404": "This page doesn't exist.", "home": "Back to the home page",
};

export type TKey = Key;
type T = (key: Key, vars?: Record<string, string | number>) => string;

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: T }>({
  lang: "sq",
  setLang: () => {},
  t: (k) => sq[k],
});

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem("meowcare-lang");
    if (saved === "sq" || saved === "en") return saved;
  } catch {
    /* storage may be blocked */
  }
  return "sq";
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("meowcare-lang", l);
    } catch {
      /* ignore */
    }
  }, []);
  const t = useCallback<T>(
    (key, vars) => {
      let s = (lang === "en" ? en : sq)[key] ?? sq[key] ?? key;
      if (vars) for (const v in vars) s = s.split(`{${v}}`).join(String(vars[v]));
      return s;
    },
    [lang],
  );
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useI18n = () => useContext(LangContext);
