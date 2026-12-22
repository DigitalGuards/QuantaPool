const POINTS = [
  [
    "Rewards vary",
    "Validator penalties and losses are shared by everyone, and they can reduce your deposit as well as your rewards. There is no fixed rate.",
  ],
  [
    "Taking it out can take time",
    "Withdrawals wait in one line. When the pool is short of cash, a validator has to stop first, and the network sets how long that takes.",
  ],
  [
    "Your stake belongs to one wallet",
    "It stays with the wallet you deposit from and cannot be moved to another one. Every payout goes there.",
  ],
  [
    "One operator runs the validators",
    "How well they run, and where transaction tips go, affects what you earn. The contracts are fixed: nobody can change them after launch.",
  ],
] as const;

export function BeforeYouStake() {
  return (
    <section
      id="before-you-stake"
      aria-labelledby="before-title"
      className="shell scroll-mt-28"
    >
      <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[18rem_1fr]">
        <h2
          id="before-title"
          className="text-[1.875rem] font-semibold leading-tight sm:text-[2.25rem]"
        >
          Before you stake
        </h2>
        <dl className="divide-y divide-border border-y border-border">
          {POINTS.map(([title, text]) => (
            <div
              key={title}
              className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[14rem_1fr]"
            >
              <dt className="font-semibold">{title}</dt>
              <dd className="leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
