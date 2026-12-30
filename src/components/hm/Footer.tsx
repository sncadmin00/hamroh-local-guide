import { Skyline, useWords } from "./base";
import { CabLink } from "./cab";
import "./hm.css";
import "./hm-site.css";

const CC = "https://creativecommons.org/licenses/";
const Lic = ({ to, children }: { to: string; children: string }) => <a href={CC + to} target="_blank" rel="noopener noreferrer">{children}</a>;

/** `credits`: licences of the city photos, shown where those photos are. */
export function Footer({ credits }: { credits?: boolean }) {
  const { w } = useWords();
  return (
    <footer className="nF">
      <Skyline />
      <nav aria-label={w("aboutService")}>
        <CabLink to={{ page: "about" }}>{w("about")}</CabLink><CabLink to={{ page: "be" }}>{w("becomeGuide")}</CabLink><CabLink to={{ page: "terms" }}>{w("terms")}</CabLink><CabLink to={{ page: "ask" }}>{w("support")}</CabLink>
      </nav>
      <nav className="hm-legal" aria-label={w("terms")}>
        <CabLink to={{ page: "faq" }}>{w("faq")}</CabLink><CabLink to={{ page: "privacy" }}>{w("privacy")}</CabLink><CabLink to={{ page: "refund" }}>{w("refunds")}</CabLink><CabLink to={{ page: "offer" }}>{w("offer")}</CabLink><CabLink to={{ page: "erase" }}>{w("deleteAccount")}</CabLink>
        <a href="mailto:hello@hamrohim.com">hello@hamrohim.com</a>
      </nav>
      {credits ? (
        <details className="hm-credits">
          <summary>{w("photos")}</summary>
          <p>Wikimedia Commons, cropped: Adam Harangozó, NatalieChunina (<Lic to="by-sa/4.0/">CC BY-SA 4.0</Lic>); Tim Adams (<Lic to="by/4.0/">CC BY 4.0</Lic>).</p>
        </details>
      ) : null}
    </footer>
  );
}
