import { ClosingCta } from "./components/closing-cta";
import { ConceptFlow } from "./components/concept-flow";
import { FeatureBento } from "./components/feature-bento";
import { Hero } from "./components/hero";
import { Mascot } from "./components/mascot";
import { RecordSplit } from "./components/record-split";
import { SiteFooter } from "./components/site-footer";
import { SiteNav } from "./components/site-nav";

export default function Home() {
  return (
    <>
      <SiteNav />
      <main>
        <Hero />
        <FeatureBento />
        <ConceptFlow />
        <RecordSplit />
        <Mascot />
        <ClosingCta />
      </main>
      <SiteFooter />
    </>
  );
}
