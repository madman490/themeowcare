import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import type { Lang } from "../lib/types";

// DRAFT legal texts, written to match what the site actually does. They must be reviewed by a lawyer
// before launch. Text in [square brackets] is a placeholder the business has to fill in.

type Block = string | string[]; // a paragraph, or a bulleted list
interface Doc { title: string; updated: string; intro: string; sections: { h: string; body: Block[] }[] }

const CONTACT_EMAIL = "info@themeowtel.al";
const CONTACT_PHONE = "+355 68 990 0950";

const privacy: Record<Lang, Doc> = {
  sq: {
    title: "Politika e Privatësisë",
    updated: "Përditësuar më 1 dhjetor 2026",
    intro: "Kjo politikë shpjegon cilat të dhëna personale mbledh The Meowcare, pse i mbledh, kush i sheh dhe cilat janë të drejtat tuaja.",
    sections: [
      { h: "1. Kush jemi", body: [
        `The Meowcare është platformë që lidh pronarët e maceve me kujdestarë maceje në Shqipëri dhe është pjesë e familjes The Meowtel. Kontrollues i të dhënave është [Emri ligjor i shoqërisë], NIPT [NIPT], me adresë [Adresa]. Na kontaktoni në ${CONTACT_EMAIL} ose ${CONTACT_PHONE}.`,
      ] },
      { h: "2. Cilat të dhëna mbledhim", body: [
        [
          "Llogaria: emri, email-i, fjalëkalimi (ruhet i koduar; ne nuk e shohim), gjuha, preferenca për email-e dhe, nëse e jepni, numri i telefonit.",
          "Profili i kujdestarit (publik): emri që shfaqet, fotoja, qyteti dhe lagjet, përshkrimi, përvoja, gjuhët, aftësitë, çmimet, ditët e punës dhe statusi i verifikimit. Numri i WhatsApp nuk është publik.",
          "Aplikimi i kujdestarit ose groomer-it (privat): data e lindjes, foto e kartës së identitetit ose pasaportës, një selfie me dokumentin, dëshmia e penalitetit, certifikatat, përgjigjet për përvojën, oraret e propozuara për intervistë dhe pranimi i rregullave. Këto i shohin vetëm aplikanti dhe administratorët tanë, përdoren vetëm për verifikim dhe fshihen bashkë me llogarinë.",
          "Rezervimet: shërbimi, datat, numri i maceve, nëse macja merr ilaçe, shënimet për macen, emri dhe telefoni juaj, kostoja e përafërt dhe statusi.",
          "Mesazhet: teksti, fotot dhe videot që dërgoni në një bisedë, me orën dhe nëse janë lexuar. Ruhen për sa kohë ekzistojnë të dy llogaritë.",
          "Vlerësimet: yjet, teksti dhe emri juaj i parë.",
          "Njoftimet: njoftimet brenda faqes dhe nëse u dërgua email.",
          "Të dhëna teknike: adresa IP dhe të dhënat e shfletuesit përpunohen nga ofruesit tanë të shërbimit për siguri dhe funksionim. Nuk përdorim mjete analitike ose reklamuese.",
        ],
      ] },
      { h: "3. Pse i përdorim dhe mbi çfarë baze ligjore", body: [
        [
          "Për të krijuar dhe mbajtur llogarinë tuaj, për të shfaqur profilet, për të dërguar dhe menaxhuar rezervimet dhe për t'ju njoftuar me email (zbatimi i kontratës me ju).",
          "Për të verifikuar kujdestarët, për sigurinë e platformës, për parandalimin e mashtrimeve dhe për përmirësimin e shërbimit (interes i ligjshëm).",
          "Për t'u dërguar kujdestarëve njoftime për shërbimin nga ekipi ynë (interes i ligjshëm; mund ta kundërshtoni në çdo kohë).",
          "Për të përmbushur detyrimet ligjore, kur ligji na e kërkon (detyrim ligjor).",
        ],
        "Nuk i shesim të dhënat tuaja dhe nuk i përdorim për reklama.",
      ] },
      { h: "4. Kush i sheh të dhënat tuaja", body: [
        [
          "Publiku: profili i kujdestarit (pa numrin e WhatsApp) dhe vlerësimet me emrin e parë të autorit.",
          "Kujdestarët dhe groomer-at (të kyçur): profili i klientit, nëse e plotëson: emri i parë, fotoja, qyteti dhe zona, teksti për veten dhe macet, dhe gjuhët. Kurrë mbiemri, telefoni apo email-i.",
          "Kur një rezervim pranohet: klienti sheh numrin e WhatsApp të kujdestarit dhe kujdestari sheh telefonin e klientit. Para kësaj, asnjëra palë nuk i sheh.",
          "Kujdestari që zgjidhni: të dhënat e rezervimit dhe emri juaj; telefonin tuaj vetëm pasi ta pranojë rezervimin. Kujdestarët e tjerë nuk i shohin.",
          "Mesazhet: klienti dhe kujdestari në bisedë, si dhe administratorët e The Meowcare (për siguri dhe për të shqyrtuar raportimet). Numrat e telefonit, lidhjet e WhatsApp dhe email-et në mesazhe fshihen derisa të pranohet një rezervim.",
          "Ekipi ynë i administrimit, vetëm sa duhet për të drejtuar platformën.",
          "Ofruesit tanë të shërbimit, që përpunojnë të dhënat në emrin tonë: Supabase (baza e të dhënave, hyrja dhe fotot; serverë në Irlandë, BE), Vercel (publikimi i faqes), Zoho ZeptoMail (dërgimi i email-eve) dhe Google Fonts (shkronjat e faqes; shfletuesi juaj lidhet me Google).",
          "WhatsApp: vetëm kur klikoni një lidhje WhatsApp; atëherë zbatohen kushtet e Meta-s.",
        ],
      ] },
      { h: "5. Transferimi jashtë Shqipërisë", body: [
        "Disa nga ofruesit tanë mund t'i përpunojnë të dhënat jashtë Shqipërisë, në BE ose në SHBA. Në këto raste mbështetemi te garancitë që ofrojnë ata, si klauzolat standarde kontraktuale. [Të konfirmohet nga juristi.]",
      ] },
      { h: "6. Sa kohë i ruajmë", body: [
        [
          "Të dhënat e llogarisë dhe të profilit: për sa kohë që llogaria është aktive.",
          "Rezervimet dhe vlerësimet: [3 vjet] pas rezervimit, për mosmarrëveshje dhe detyrime ligjore.",
          "Kur fshini llogarinë, i fshijmë ose i anonimizojmë të dhënat brenda 30 ditëve, përveç atyre që ligji na detyron t'i mbajmë.",
        ],
      ] },
      { h: "7. Të drejtat tuaja", body: [
        "Keni të drejtë të kërkoni qasje në të dhënat tuaja, korrigjimin, fshirjen, kufizimin e përpunimit, transferimin e tyre dhe të kundërshtoni përpunimin e bazuar në interes të ligjshëm. Shumë të dhëna mund t'i ndryshoni vetë te \"Llogaria ime\" dhe \"Paneli im\".",
        `Për çdo kërkesë, na shkruani në ${CONTACT_EMAIL}. Përgjigjemi brenda 30 ditëve.`,
        "Keni gjithashtu të drejtë të ankoheni te Komisioneri për të Drejtën e Informimit dhe Mbrojtjen e të Dhënave Personale (idp.al).",
      ] },
      { h: "8. Siguria", body: [
        "Faqja përdor lidhje të koduara (HTTPS). Fjalëkalimet ruhen të koduara. Rregullat e bazës së të dhënave lejojnë secilin të shohë vetëm atë që i takon, dhe qasja e administratorëve është e kufizuar.",
      ] },
      { h: "9. Cookies dhe ruajtja në shfletues", body: [
        "Përdorim vetëm ruajtjen e domosdoshme në shfletues: për t'ju mbajtur të identifikuar dhe për të kujtuar gjuhën. Nuk përdorim cookies gjurmimi ose reklamimi.",
      ] },
      { h: "10. Fëmijët", body: [
        "The Meowcare është për persona mbi 18 vjeç.",
      ] },
      { h: "11. Ndryshimet", body: [
        "Nëse e ndryshojmë këtë politikë në mënyrë të rëndësishme, ju njoftojmë në faqe ose me email.",
      ] },
    ],
  },
  en: {
    title: "Privacy Policy",
    updated: "Last updated 1 December 2026",
    intro: "This policy explains what personal data The Meowcare collects, why, who sees it and what your rights are.",
    sections: [
      { h: "1. Who we are", body: [
        `The Meowcare is a platform that connects cat owners with cat sitters in Albania and is part of The Meowtel family. The data controller is [Company legal name], NIPT [NIPT], [Address]. Contact us at ${CONTACT_EMAIL} or ${CONTACT_PHONE}.`,
      ] },
      { h: "2. What data we collect", body: [
        [
          "Account: name, email, password (stored encrypted; we never see it), language, email preference and, if you give it, your phone number.",
          "Sitter profile (public): display name, photo, city and neighbourhoods, description, experience, languages, skills, prices, working days and verification status. The WhatsApp number is not public.",
          "Sitter or groomer application (private): date of birth, a photo of the ID card or passport, a selfie holding the document, the criminal record certificate, certificates, answers about experience, proposed interview times and agreement to our rules. Only the applicant and our admins see these; they are used only for verification and are deleted with the account.",
          "Bookings: service, dates, number of cats, whether the cat takes medication, notes about your cat, your name and phone, estimated cost and status.",
          "Messages: the text, photos and videos you send in a conversation, with the time and whether they have been read. They are kept while both accounts exist.",
          "Reviews: stars, text and your first name.",
          "Notifications: in-app notifications and whether an email was sent.",
          "Technical data: IP address and browser details are processed by our service providers for security and operation. We use no analytics or advertising tools.",
        ],
      ] },
      { h: "3. Why we use it and on what legal basis", body: [
        [
          "To create and run your account, show profiles, send and manage bookings and email you about them (performance of our contract with you).",
          "To verify sitters, keep the platform safe, prevent fraud and improve the service (legitimate interest).",
          "To send sitters service updates from our team (legitimate interest; you can object at any time).",
          "To meet legal obligations where the law requires it (legal obligation).",
        ],
        "We do not sell your data and do not use it for advertising.",
      ] },
      { h: "4. Who sees your data", body: [
        [
          "The public: sitter profiles (without the WhatsApp number) and reviews with the author's first name.",
          "Sitters and groomers (signed in): a client's profile, if they fill it in: first name, photo, city and area, the text about themselves and their cats, and languages. Never the surname, phone or email.",
          "When a booking is accepted: the client sees the sitter's WhatsApp number and the sitter sees the client's phone. Before that, neither side sees them.",
          "The sitter you choose: your booking details and your name; your phone only once they accept the booking. Other sitters cannot see them.",
          "Messages: the client and the sitter in a conversation, and The Meowcare admins (to keep the platform safe and to handle reports). Phone numbers, WhatsApp links and emails in messages are hidden until a booking is accepted.",
          "Our admin team, only as needed to run the platform.",
          "Our service providers, who process data on our behalf: Supabase (database, login and photos; servers in Ireland, EU), Vercel (website hosting), Zoho ZeptoMail (email delivery) and Google Fonts (the site's fonts; your browser connects to Google).",
          "WhatsApp: only when you click a WhatsApp link; Meta's terms then apply.",
        ],
      ] },
      { h: "5. Transfers outside Albania", body: [
        "Some providers may process data outside Albania, in the EU or the USA. In those cases we rely on the safeguards they provide, such as standard contractual clauses. [To be confirmed by a lawyer.]",
      ] },
      { h: "6. How long we keep it", body: [
        [
          "Account and profile data: as long as the account is active.",
          "Bookings and reviews: [3 years] after the booking, for disputes and legal obligations.",
          "When you delete your account, we delete or anonymise your data within 30 days, except what the law requires us to keep.",
        ],
      ] },
      { h: "7. Your rights", body: [
        "You can ask for access to your data, correction, deletion, restriction of processing and a copy to take elsewhere, and you can object to processing based on legitimate interest. You can change much of your data yourself under \"My account\" and \"My dashboard\".",
        `For any request, write to ${CONTACT_EMAIL}. We reply within 30 days.`,
        "You can also complain to the Commissioner for the Right to Information and Personal Data Protection (idp.al).",
      ] },
      { h: "8. Security", body: [
        "The site uses encrypted connections (HTTPS). Passwords are stored encrypted. Database rules let each person see only what concerns them, and admin access is limited.",
      ] },
      { h: "9. Cookies and browser storage", body: [
        "We only use essential browser storage: to keep you logged in and remember your language. We use no tracking or advertising cookies.",
      ] },
      { h: "10. Children", body: [
        "The Meowcare is for people aged 18 and over.",
      ] },
      { h: "11. Changes", body: [
        "If we change this policy in an important way, we will tell you on the site or by email.",
      ] },
    ],
  },
};

const terms: Record<Lang, Doc> = {
  sq: {
    title: "Kushtet e Përdorimit",
    updated: "Përditësuar më 26 nëntor 2026",
    intro: "Këto kushte rregullojnë përdorimin e The Meowcare. Duke krijuar një llogari, ju i pranoni ato.",
    sections: [
      { h: "1. Rreth The Meowcare", body: [
        "The Meowcare, e drejtuar nga [Emri ligjor i shoqërisë], NIPT [NIPT], është platformë që lidh pronarët e maceve (\"Klientët\") me kujdestarë maceje të pavarur (\"Kujdestarët\") në Shqipëri.",
      ] },
      { h: "2. Roli ynë", body: [
        "Ne ofrojmë platformën ku Klientët dhe Kujdestarët gjejnë njëri-tjetrin. Marrëveshja për kujdesin lidhet drejtpërdrejt mes Klientit dhe Kujdestarit. Ne nuk e ofrojmë vetë kujdesin dhe nuk jemi punëdhënës i Kujdestarëve. Kujdestarët janë të pavarur dhe përgjegjës për detyrimet e tyre ligjore dhe tatimore.",
      ] },
      { h: "3. Llogaria", body: [
        [
          "Duhet të jeni mbi 18 vjeç.",
          "Jepni të dhëna të sakta dhe mbajini të përditësuara.",
          "Mbajeni fjalëkalimin të sigurt. Jeni përgjegjës për veprimet në llogarinë tuaj.",
        ],
      ] },
      { h: "4. Verifikimi", body: [
        "Shenja \"I verifikuar nga The Meowtel\" do të thotë që ekipi ynë e ka takuar Kujdestarin dhe ka shqyrtuar profilin e tij. Nuk është garanci për cilësinë e kujdesit dhe nuk përfshin kontroll të precedentëve penalë [nëse nuk shtohet më vonë]. U rekomandojmë Klientëve të bëjnë gjithmonë takimin e njohjes para rezervimit të parë.",
      ] },
      { h: "5. Rezervimet dhe pagesat", body: [
        [
          "Klienti dërgon një kërkesë; rezervimi konfirmohet vetëm kur Kujdestari e pranon.",
          "Kostoja e shfaqur është e përafërt dhe bazohet në çmimet e Kujdestarit. Çmimi përfundimtar bihet dakord mes Klientit dhe Kujdestarit.",
          "Pagesa bëhet drejtpërdrejt mes Klientit dhe Kujdestarit, jo përmes platformës. Aktualisht The Meowcare nuk merr tarifë. Nëse kjo ndryshon, ju njoftojmë paraprakisht.",
        ],
      ] },
      { h: "6. Anulimet", body: [
        "Klienti mund ta anulojë rezervimin në faqe. Ju lutemi njoftoni sa më herët, mundësisht të paktën 48 orë përpara. Çdo tarifë anulimi bihet dakord drejtpërdrejt mes Klientit dhe Kujdestarit.",
      ] },
      { h: "7. Detyrimet e Klientit", body: [
        [
          "Macja duhet të jetë e shëndetshme dhe e vaksinuar (tërbimi dhe trivalentja FVRCP).",
          "Jepni informacion të saktë për shëndetin, sjelljen, ushqimin dhe ilaçet e maces.",
          "Siguroni ushqimin, rërën dhe gjithçka që i duhet maces, si dhe kontaktin e veterinerit dhe një kontakt emergjence.",
          "Siguroni qasje të sigurt në shtëpi (çelësat) për Kujdestarin.",
        ],
      ] },
      { h: "8. Detyrimet e Kujdestarit", body: [
        [
          "Ofroni shërbimin siç është përshkruar dhe ndiqni udhëzimet e Klientit.",
          "Mbajeni Klientin të informuar, p.sh. me foto pas vizitave.",
          "Ruajini çelësat dhe shtëpinë e Klientit me kujdes dhe konfidencialitet.",
          "Në emergjencë, kontaktoni menjëherë Klientin dhe veterinerin.",
          "Mbajini çmimet dhe ditët e punës të sakta dhe pranoni vetëm rezervime që mund t'i kryeni.",
          "Përdorini të dhënat e Klientëve vetëm për rezervimin, jo për qëllime të tjera.",
        ],
      ] },
      { h: "9. Emergjencat dhe shpenzimet e veterinerit", body: [
        "Nëse macja sëmuret ose lëndohet, Kujdestari njofton menjëherë Klientin. Shpenzimet e veterinerit i mbulon Klienti, përveç rasteve kur dëmi është shkaktuar nga pakujdesia e Kujdestarit, ose kur palët kanë rënë dakord ndryshe.",
      ] },
      { h: "10. Vlerësimet dhe përmbajtja", body: [
        [
          "Vlerësimet duhet të jenë të sinqerta dhe për rezervime të përfunduara.",
          "Nuk lejohet përmbajtje fyese, e rreme ose që shkel të drejtat e të tjerëve. Mund ta heqim një përmbajtje të tillë.",
          "Duke ngarkuar foto dhe tekst, na lejoni t'i shfaqim në platformë.",
        ],
      ] },
      { h: "11. Përgjegjësia", body: [
        "Platforma ofrohet \"siç është\". Për aq sa lejon ligji shqiptar, The Meowcare nuk mban përgjegjësi për veprimet e Klientëve ose Kujdestarëve, apo për dëme, humbje ose lëndime të kafshëve apo të pronës që lidhen me kujdesin, përveç kur shkaktohen nga pakujdesia jonë e rëndë. Kjo nuk kufizon të drejtat që keni si konsumator sipas ligjit.",
        "Të dhënat e kontaktit ndahen vetëm pasi një rezervim pranohet. Çdo kontakt, marrëveshje apo pagesë që Klientët dhe Kujdestarët bëjnë jashtë The Meowcare (p.sh. me telefon ose WhatsApp) është përgjegjësia e tyre: The Meowcare nuk është palë në të, nuk mban përgjegjësi për të dhe nuk mund të ndihmojë me mosmarrëveshje, dëme apo humbje që vijnë prej saj.",
      ] },
      { h: "12. Pezullimi dhe mbyllja e llogarisë", body: [
        `Mund ta fshini llogarinë në çdo kohë te "Llogaria ime", ose duke na shkruar në ${CONTACT_EMAIL}. Mund ta pezullojmë ose mbyllim një llogari që shkel këto kushte; ju njoftojmë me email, me arsyen dhe si të na kontaktoni.`,
      ] },
      { h: "13. Ndryshimet", body: [
        "Mund t'i përditësojmë këto kushte. Për ndryshime të rëndësishme ju njoftojmë në faqe ose me email.",
      ] },
      { h: "14. Ligji dhe mosmarrëveshjet", body: [
        "Këto kushte rregullohen nga ligji shqiptar. Përpiqemi t'i zgjidhim mosmarrëveshjet me mirëkuptim; përndryshe kompetente janë gjykatat e [Tiranës].",
      ] },
      { h: "15. Kontakti", body: [
        `${CONTACT_EMAIL} · ${CONTACT_PHONE}`,
      ] },
    ],
  },
  en: {
    title: "Terms of Use",
    updated: "Last updated 26 November 2026",
    intro: "These terms govern the use of The Meowcare. By creating an account, you accept them.",
    sections: [
      { h: "1. About The Meowcare", body: [
        "The Meowcare, run by [Company legal name], NIPT [NIPT], is a platform that connects cat owners (\"Clients\") with independent cat sitters (\"Sitters\") in Albania.",
      ] },
      { h: "2. Our role", body: [
        "We provide the platform where Clients and Sitters find each other. The care agreement is made directly between the Client and the Sitter. We do not provide the care ourselves and we are not the Sitters' employer. Sitters are independent and responsible for their own legal and tax obligations.",
      ] },
      { h: "3. Your account", body: [
        [
          "You must be 18 or over.",
          "Give accurate details and keep them up to date.",
          "Keep your password safe. You are responsible for what happens in your account.",
        ],
      ] },
      { h: "4. Verification", body: [
        "The \"Verified by The Meowtel\" badge means our team has met the Sitter and reviewed their profile. It is not a guarantee of the quality of care and does not include a criminal record check [unless added later]. We recommend Clients always do the meet & greet before the first booking.",
      ] },
      { h: "5. Bookings and payment", body: [
        [
          "The Client sends a request; a booking is confirmed only when the Sitter accepts it.",
          "The cost shown is an estimate based on the Sitter's prices. The final price is agreed between the Client and the Sitter.",
          "Payment is made directly between the Client and the Sitter, not through the platform. The Meowcare currently charges no fee. If that changes, we will tell you in advance.",
        ],
      ] },
      { h: "6. Cancellations", body: [
        "The Client can cancel a booking on the site. Please give as much notice as possible, ideally at least 48 hours. Any cancellation fee is agreed directly between the Client and the Sitter.",
      ] },
      { h: "7. Client responsibilities", body: [
        [
          "The cat must be healthy and vaccinated (rabies and the FVRCP trivalent).",
          "Give accurate information about the cat's health, behaviour, food and medication.",
          "Provide food, litter and everything the cat needs, plus the vet's contact and an emergency contact.",
          "Give the Sitter safe access to the home (keys).",
        ],
      ] },
      { h: "8. Sitter responsibilities", body: [
        [
          "Provide the service as described and follow the Client's instructions.",
          "Keep the Client informed, for example with photos after visits.",
          "Look after the Client's keys and home with care and confidentiality.",
          "In an emergency, contact the Client and the vet immediately.",
          "Keep your prices and working days accurate and only accept bookings you can fulfil.",
          "Use Clients' details only for the booking, never for anything else.",
        ],
      ] },
      { h: "9. Emergencies and vet costs", body: [
        "If the cat becomes ill or injured, the Sitter tells the Client immediately. Vet costs are paid by the Client, except where the harm was caused by the Sitter's negligence, or where the parties agreed otherwise.",
      ] },
      { h: "10. Reviews and content", body: [
        [
          "Reviews must be honest and about completed bookings.",
          "Offensive or false content, or content that infringes others' rights, is not allowed. We may remove it.",
          "By uploading photos and text, you allow us to show them on the platform.",
        ],
      ] },
      { h: "11. Liability", body: [
        "The platform is provided \"as is\". To the extent Albanian law allows, The Meowcare is not liable for the actions of Clients or Sitters, or for damage, loss or injury to animals or property connected with the care, except where caused by our gross negligence. This does not limit your rights as a consumer under the law.",
        "Contact details are shared only once a booking is accepted. Any contact, arrangement or payment that Clients and Sitters make outside The Meowcare (for example by phone or WhatsApp) is their own responsibility: The Meowcare is not a party to it, is not responsible for it, and cannot help with disputes, damage or loss that come from it.",
      ] },
      { h: "12. Suspension and closing your account", body: [
        `You can delete your account at any time under "My account", or by writing to ${CONTACT_EMAIL}. We may suspend or close an account that breaks these terms; we tell you by email, with the reason and how to contact us.`,
      ] },
      { h: "13. Changes", body: [
        "We may update these terms. For important changes, we will tell you on the site or by email.",
      ] },
      { h: "14. Law and disputes", body: [
        "These terms are governed by Albanian law. We try to resolve disputes amicably; otherwise the courts of [Tirana] have jurisdiction.",
      ] },
      { h: "15. Contact", body: [
        `${CONTACT_EMAIL} · ${CONTACT_PHONE}`,
      ] },
    ],
  },
};

/** Highlights [placeholders] so they are easy to spot and fill in. */
function withPlaceholders(text: string): ReactNode {
  return text.split(/(\[[^\]]+\])/g).map((part, i) =>
    part.startsWith("[") && part.endsWith("]") ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>,
  );
}

function LegalPage({ doc, other }: { doc: Doc; other: { to: string; label: string } }) {
  return (
    <div className="wrap join legal">
      <h1 className="page-title">{doc.title}</h1>
      <p className="muted">{doc.updated}</p>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.body.map((b, i) =>
            Array.isArray(b)
              ? <ul key={i}>{b.map((li) => <li key={li}>{withPlaceholders(li)}</li>)}</ul>
              : <p key={i}>{withPlaceholders(b)}</p>,
          )}
        </section>
      ))}
      <p className="muted"><Link to={other.to}>{other.label}</Link></p>
    </div>
  );
}

export function Privacy() {
  const { lang } = useI18n();
  return <LegalPage doc={privacy[lang]} other={{ to: "/terms", label: terms[lang].title + " →" }} />;
}

export function Terms() {
  const { lang } = useI18n();
  return <LegalPage doc={terms[lang]} other={{ to: "/privacy", label: privacy[lang].title + " →" }} />;
}
