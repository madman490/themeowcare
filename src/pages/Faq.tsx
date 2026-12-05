import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import type { Lang } from "../lib/types";

// Frequently asked questions, written to match the Terms of use (src/pages/Legal.tsx) and how the site works.
// Edit the answers here; keep them in step with the Terms.

export interface FaqItem { q: string; a: string }
interface FaqGroup { title: string; items: FaqItem[] }

const CONTACT_PHONE = "+355 68 990 0950";

export const FAQ: Record<Lang, FaqGroup[]> = {
  sq: [
    { title: "Për pronarët e maceve", items: [
      { q: "Çfarë është Meowork?", a: "Meowork është platforma e kujdesit për macet në Shqipëri, krijuar nga The Meowtel. Këtu gjeni kujdestarë dhe groomer-a që punojnë vetëm me mace: krahasoni profilet, çmimet, vlerësimet dhe fotot e punëve të tyre, pastaj rezervoni." },
      { q: "Si rezervoj një kujdestar ose groomer?", a: "Zgjidhni qytetin dhe shërbimin, hapni një profil dhe dërgoni kërkesën me datat, numrin e maceve dhe shënimet për macen tuaj. Rezervimi konfirmohet kur kujdestari e pranon. Mund të postoni edhe një kërkesë, ku kujdestarët aplikojnë me çmimin e tyre dhe ju zgjidhni." },
      { q: "Si e di që kujdestari është i besueshëm?", a: "Çdo kujdestar i miratuar ka kaluar kontrollin e identitetit, të dëshmisë së penalitetit dhe një intervistë me ekipin tonë. Shenja \"I verifikuar nga The Meowtel\" do të thotë që ekipi ynë e ka takuar edhe personalisht. Lexoni vlerësimet e klientëve të tjerë dhe bëni gjithmonë takimin falas të njohjes para rezervimit të parë." },
      { q: "Çfarë është takimi i njohjes?", a: "Një takim falas me kujdestarin para se të fillojë kujdesi, që ai të njohë macen tuaj, shtëpinë dhe rutinën e saj, dhe ju të ndiheni të qetë. E rekomandojmë para çdo rezervimi të parë." },
      { q: "Sa kushton dhe si paguhet?", a: "Çdo profil tregon çmimet në Lek dhe faqja ju tregon koston e përafërt kur rezervoni. Pagesa bëhet drejtpërdrejt me kujdestarin, jo përmes platformës. Aktualisht Meowork nuk merr asnjë tarifë." },
      { q: "A mund ta anuloj një rezervim?", a: "Po, mund ta anuloni në faqe. Ju lutemi njoftoni sa më herët, mundësisht të paktën 48 orë përpara. Çdo tarifë anulimi bihet dakord drejtpërdrejt me kujdestarin." },
      { q: "Si e di si është macja ime gjatë kujdesit?", a: "Bisedoni me kujdestarin në platformë dhe merrni foto pas vizitave. Kur kujdesi përfundon, e konfirmoni në faqe dhe lini një vlerësim." },
      { q: "Po nëse dua që macja të qëndrojë në hotel?", a: "The Meowtel është hoteli i parë dhe i vetëm për mace në Tiranë, me suita private me xham dhe kujdes 24/7. Rezervoni te themeowtel.al." },
    ] },
    { title: "Për kujdestarët dhe groomer-at", items: [
      { q: "Si bëhem kujdestar ose groomer në Meowork?", a: "Krijoni një llogari, zgjidhni që doni të ofroni shërbime dhe plotësoni aplikimin: dokumenti i identitetit, një selfie me të, dëshmia e penalitetit, përvoja juaj dhe disa orare për intervistë. Duhet të jeni mbi 18 vjeç." },
      { q: "Sa zgjat shqyrtimi i aplikimit?", a: "Ekipi ynë e shqyrton aplikimin, ju fton në një intervistë (në takim ose me video) dhe ju njofton me email për vendimin. Nëse aplikimi refuzohet, ju tregojmë arsyen dhe mund ta përmirësoni dhe ta dërgoni sërish." },
      { q: "A paguaj diçka për të qenë në platformë?", a: "Jo. Aktualisht Meowork nuk merr tarifë. Ju vendosni çmimet tuaja dhe klientët ju paguajnë drejtpërdrejt. Nëse kjo ndryshon, ju njoftojmë paraprakisht." },
      { q: "Si gjej punë?", a: "Përveç rezervimeve që vijnë nga profili juaj, te \"Gjej punë\" shihni kërkesat e postuara nga pronarët në qytetin tuaj dhe aplikoni me çmimin tuaj." },
    ] },
    { title: "Llogaria dhe privatësia", items: [
      { q: "Kush e sheh numrin tim të telefonit?", a: "Të dhënat e kontaktit ndahen vetëm pasi një rezervim pranohet. Deri atëherë bisedoni brenda platformës." },
      { q: "Si e fshij llogarinë?", a: "Te Llogaria mund ta fshini llogarinë në çdo kohë. Bashkë me të fshihen edhe të dhënat dhe dokumentet tuaja, siç shpjegohet te Politika e Privatësisë." },
      { q: "Si ju kontaktoj?", a: `Na shkruani në WhatsApp ${CONTACT_PHONE} ose në Instagram @themeowtel.al.` },
    ] },
  ],
  en: [
    { title: "For cat owners", items: [
      { q: "What is Meowork?", a: "Meowork is the cat care marketplace in Albania, created by The Meowtel. You find sitters and groomers who work with cats only: compare their profiles, prices, reviews and photos of past work, then book." },
      { q: "How do I book a sitter or groomer?", a: "Choose your city and service, open a profile and send a request with your dates, number of cats and notes about your cat. The booking is confirmed when the sitter accepts. You can also post a request: sitters apply with their price and you choose." },
      { q: "How do I know a sitter can be trusted?", a: "Every approved sitter has passed an identity check, a criminal record check and an interview with our team. The \"Verified by The Meowtel\" badge means our team has also met them in person. Read other clients' reviews, and always do the free meet & greet before a first booking." },
      { q: "What is the meet & greet?", a: "A free meeting with the sitter before the care starts, so they get to know your cat, your home and its routine, and you feel at ease. We recommend it before every first booking." },
      { q: "How much does it cost and how do I pay?", a: "Every profile shows prices in Lek, and the site shows you an estimated cost when you book. You pay the sitter directly, not through the platform. Meowork currently charges no fee." },
      { q: "Can I cancel a booking?", a: "Yes, you can cancel it on the site. Please give as much notice as possible, ideally at least 48 hours. Any cancellation fee is agreed directly with the sitter." },
      { q: "How do I know how my cat is doing?", a: "Chat with the sitter on the platform and get photos after visits. When the care is done, you confirm it on the site and leave a review." },
      { q: "What if I'd rather my cat stayed in a hotel?", a: "The Meowtel is Tirana's first and only cat hotel, with private glass-front suites and 24/7 care. Book at themeowtel.al." },
    ] },
    { title: "For sitters and groomers", items: [
      { q: "How do I become a sitter or groomer on Meowork?", a: "Create an account, choose that you want to offer services and fill in the application: your ID, a selfie with it, a criminal record certificate, your experience and a few times for an interview. You must be over 18." },
      { q: "How long does the review take?", a: "Our team reviews your application, invites you to an interview (in person or by video) and emails you the decision. If it's rejected, we tell you why and you can improve it and send it again." },
      { q: "Do I pay anything to be on the platform?", a: "No. Meowork currently charges no fee. You set your own prices and clients pay you directly. If that changes, we will tell you in advance." },
      { q: "How do I find work?", a: "Besides bookings from your profile, \"Find Jobs\" shows requests posted by cat owners in your city, and you can apply with your price." },
    ] },
    { title: "Account and privacy", items: [
      { q: "Who sees my phone number?", a: "Contact details are shared only once a booking is accepted. Until then, you chat on the platform." },
      { q: "How do I delete my account?", a: "You can delete your account at any time under Account. Your data and documents are deleted with it, as the Privacy Policy explains." },
      { q: "How do I contact you?", a: `Message us on WhatsApp at ${CONTACT_PHONE} or on Instagram @themeowtel.al.` },
    ] },
  ],
};

export function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <div className="faq-list">
      {items.map((it) => (
        <details className="faq-item" key={it.q}>
          <summary>{it.q}</summary>
          <p>{it.a}</p>
        </details>
      ))}
    </div>
  );
}

export default function Faq() {
  const { t, lang } = useI18n();
  return (
    <div className="wrap faq-page">
      <span className="eyebrow-plain">{t("faq.eyebrow")}</span>
      <h1 className="page-title">{t("faq.title")}</h1>
      <p className="muted">{t("faq.lead")}</p>
      {FAQ[lang].map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <FaqList items={g.items} />
        </section>
      ))}
      <div className="faq-more">
        <div>
          <strong>{t("faq.moreT")}</strong>
          <p className="muted">{t("faq.moreP")}</p>
        </div>
        <a className="btn" href="https://wa.me/355689900950" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <p className="muted" style={{ fontSize: ".88rem" }}><Link to="/terms">{t("legal.terms")}</Link> · <Link to="/privacy">{t("legal.privacy")}</Link></p>
    </div>
  );
}
