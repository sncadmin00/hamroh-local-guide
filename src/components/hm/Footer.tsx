import { Link } from "@tanstack/react-router";
import { Skyline, useWords } from "./base";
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
        <Link to="/about">{w("about")}</Link><Link to="/terms">{w("terms")}</Link><Link to="/support">{w("support")}</Link>
      </nav>
      <nav className="hm-legal" aria-label={w("terms")}>
        <Link to="/faq">{w("faq")}</Link><Link to="/privacy">{w("privacy")}</Link><Link to="/refund-policy">{w("refunds")}</Link><Link to="/offer">{w("offer")}</Link><Link to="/delete-account">{w("deleteAccount")}</Link>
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
