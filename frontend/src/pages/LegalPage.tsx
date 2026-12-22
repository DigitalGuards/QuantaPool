import type { ReactNode } from "react";
import { PageHead } from "@/components/PageHead";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-12 gap-y-3 border-t border-border py-8 lg:grid-cols-[18rem_1fr]">
      <h2 className="text-lg font-semibold leading-snug">{title}</h2>
      <div className="max-w-[44rem] space-y-4 leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

export function LegalPage() {
  return (
    <div className="pb-20">
      <PageHead title="Project status and legal notice" />
      <div className="shell pt-4">
        <Section title="Native QRL redesign in development">
          <p>
            This interface is being qualified against a fresh local QRL network.
            A configured contract address and successful local tests do not
            establish readiness for public funds. The app requires explicit
            deployment settings and makes no connection to an older deployment
            by default.
          </p>
          <p>
            The current design records non-transferable native QRL positions
            inside contracts. It creates no transferable staking receipt. Users
            interact directly from their wallets, and native payouts return to
            the position owner. The operator earns a contract-enforced 10% fee
            on eligible net consensus gains realized for payout.
          </p>
        </Section>
        <Section title="Operator control and contract immutability">
          <p>
            The active native contract graph has no owner, upgrader, proxy
            admin, pauser, arbitrary fund rescue, balance setter or mutable fee
            role. Critical contract references and the fee recipient are fixed
            at deployment. The operator cannot replace deployed pool logic,
            change the fee percentage or redirect validator withdrawals to a
            different recipient.
          </p>
          <p>
            The validator operator still controls validator signing and can
            affect validator performance, penalties and execution-tip routing.
            Those operational powers do not provide an administrative path to
            withdraw user principal from the pool. A future protocol version
            requires a separate deployment. Existing pool code stays fixed in
            place.
          </p>
        </Section>
        <Section title="Risks and limitations">
          <p>
            Rewards and principal are not guaranteed. Validator penalties,
            losses, protocol failures, unavailable relayers, incorrect bootstrap
            assumptions and software defects can delay withdrawals or reduce
            assets. Execution-tip routing remains controlled by validator
            signing infrastructure.
          </p>
          <p>
            Descriptions of custody controls and deterministic accounting are
            technical statements. They are not legal clearance, a licensing
            determination, investment advice or a claim that any particular
            financial regulation is inapplicable. Public operation requires its
            own legal assessment and applicable disclosures.
          </p>
        </Section>
        <Section title="Project and source">
          <p>
            QuantaPool is developed by DigitalGuards. Project contact:{" "}
            <a
              href="mailto:info@digitalguards.nl"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              info@digitalguards.nl
            </a>
            .
          </p>
          <p>
            The source is available under GPL-3.0 at{" "}
            <a
              href="https://github.com/DigitalGuards/QuantaPool"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              DigitalGuards/QuantaPool
            </a>
            . The license includes warranty limitations. This development notice
            does not replace deployment-specific operator information or terms.
          </p>
        </Section>
      </div>
    </div>
  );
}
