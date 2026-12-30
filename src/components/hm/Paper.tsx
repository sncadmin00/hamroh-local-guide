import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Icon, useWords } from "./base";
import { Footer } from "./Footer";
import { Header } from "./Header";

/** A page to read: an article or a piece of news, in the look of the site. */
export function Paper({ back, children }: { back: { to: "/" | "/explore"; text: string }; children: ReactNode }) {
  return (
    <div className="hm hm-page">
      <Header />
      <main id="g" className="g fA"><article><Link className="fAb" to={back.to}><Icon n="go" />{back.text}</Link>{children}</article></main>
      <Footer />
    </div>
  );
}
export function PaperLost({ text, back, retry }: { text: string; back: { to: "/" | "/explore"; text: string }; retry?: () => void }) {
  const { w } = useWords();
  return <Paper back={back}><h1>{text}</h1>{retry ? <button type="button" className="nB" onClick={retry}>{w("retry")}</button> : null}</Paper>;
}
